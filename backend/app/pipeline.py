import logging
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, replace

from app.analysis.ast_parser import AstSummary
from app.analysis.context import RelatedContext, build_related_context
from app.analysis.findings import static_findings
from app.analysis.registry import checks_for, describe_for, detect_language, parse
from app.analysis.relations import IssueCounts, ParsedFile, ProjectGraph, build_graph
from app.config import (
    ENABLE_PROJECT_PASS,
    MAX_CONTEXT_CHARS,
    MAX_INFO_PER_FILE,
    MAX_ISSUES_PER_FILE,
    MAX_PROJECT_ISSUES,
    MAX_RELATED_FILES,
    MODEL_NAME,
    REVIEW_WORKERS,
)
from app.llm.cleanup import clean_issues, clean_project_issues, is_duplicate_project_issue
from app.llm.client import get_client, llm_request_options, raw_output, refusal_reason
from app.llm.project_context import ProjectContext
from app.llm.tagging import tag_issues
from app.llm.prompts import (
    PROJECT_CONTEXT_RULES,
    PROJECT_REFERENCE_RULES,
    PROJECT_SYSTEM_PROMPT,
    build_project_prompt,
    build_review_prompt,
    system_prompt,
)
from app.llm.schemas import (
    FileReview,
    Issue,
    IssueDraft,
    ProjectFindings,
    ProjectIssue,
    ProjectPassResult,
    ProjectReviewResult,
    ProjectStats,
    ReferenceUsed,
    ReviewDraft,
    ReviewResult,
    VerificationStatus,
)
from app.llm.verification import classify_issue, classify_project_issue

logger = logging.getLogger(__name__)

# The steps of a review, in order. A tracked analysis reports each one; "saving" is done by its caller.
PARSING = "parsing"
RELATIONSHIPS = "relationships"
FILE_REVIEW = "file_review"
PROJECT_REVIEW = "project_review"
SAVING = "saving"


class ReviewCancelled(Exception):
    """Raised by a progress tracker to stop a review between steps."""


class ReviewProgress:
    """Told how a review is going. `start_stage` and `before_model_call` may raise ReviewCancelled to stop it.
    This default tracks nothing and never stops a review."""

    def start_stage(self, stage: str) -> None:
        """A step is starting; the one before it has finished."""

    def files_parsed(self, count: int) -> None:
        """How many files could be read and parsed."""

    def before_model_call(self) -> None:
        """A file is about to be sent to the model."""

    def file_finished(self, review: FileReview, lines: int, *, rate_limited: bool = False) -> None:
        """One file is done, successfully or not. Called from several threads at once."""


@dataclass(frozen=True)
class ProjectFile:
    """One uploaded file of a project. `error` is set when it was rejected before review."""

    path: str
    source: str = ""
    error: str | None = None


@dataclass(frozen=True)
class _Prepared:
    """A file after the parse step: either ready for review, or already failed."""

    file: ProjectFile
    parsed: ParsedFile | None = None
    failure: FileReview | None = None
    related: RelatedContext | None = None


def review_code(source: str, language: str, context: ProjectContext | None = None) -> ReviewResult:
    return _review_one(source, language, context=context)


def review_project(
    files: list[ProjectFile], context: ProjectContext | None = None, progress: ReviewProgress | None = None
) -> ProjectReviewResult:
    """Review a set of files, relating them through their imports.

    Every file is parsed once up front. The files that parse form the import graph, and each review
    is given the files its file imports or is imported by. Reviews run in parallel because that
    context comes from parsing, not from other reviews. Afterwards the project as a whole is
    checked. One failing file never fails the project, and the graph and project-level checks
    never fail the per-file reviews.
    """
    progress = progress or ReviewProgress()

    progress.start_stage(PARSING)
    prepared = [_prepare(file) for file in files]
    parsed_files = [item.parsed for item in prepared if item.parsed is not None]
    progress.files_parsed(len(parsed_files))

    progress.start_stage(RELATIONSHIPS)
    graph = _safe_build_graph(parsed_files)
    prepared = _with_related_context(prepared, graph)

    progress.start_stage(FILE_REVIEW)
    with ThreadPoolExecutor(max_workers=REVIEW_WORKERS) as pool:
        reviews = list(pool.map(lambda item: _review_prepared(item, context, progress), prepared))

    progress.start_stage(PROJECT_REVIEW)
    graph = _with_issue_counts(graph, reviews)
    return ProjectReviewResult(
        files=reviews,
        graph=graph,
        project=_project_findings(graph, parsed_files, reviews, context),
        reference=_reference_used(context),
    )


def review_snippet(
    source: str,
    language: str,
    *,
    path: str,
    context: ProjectContext | None = None,
    progress: ReviewProgress | None = None,
) -> ProjectReviewResult:
    """Review one piece of pasted code as a tracked analysis. It has no file name, so the language is given,
    and there are no other files to relate it to."""
    progress = progress or ReviewProgress()

    progress.start_stage(PARSING)
    prepared = _prepare(ProjectFile(path, source), language)
    progress.files_parsed(1 if prepared.parsed is not None else 0)

    progress.start_stage(FILE_REVIEW)
    review = _review_prepared(prepared, context, progress)
    return ProjectReviewResult(files=[review], reference=_reference_used(context))


def _reference_used(context: ProjectContext | None) -> ReferenceUsed | None:
    return context.reference.used() if context is not None and context.reference else None


def _prepare(file: ProjectFile, language: str | None = None) -> _Prepared:
    if file.error:
        return _Prepared(file, failure=FileReview(path=file.path, status="error", error=file.error))

    try:
        language = language or detect_language(file.path)
        return _Prepared(file, parsed=ParsedFile(file.path, language, parse(file.source, language)))
    except ValueError as exc:
        return _Prepared(
            file, failure=FileReview(path=file.path, language=language, status="error", error=str(exc))
        )
    except Exception:
        logger.exception("Parsing failed for %s", file.path)
        return _Prepared(
            file,
            failure=FileReview(
                path=file.path, language=language, status="error", error="The file could not be parsed."
            ),
        )


def _with_related_context(prepared: list[_Prepared], graph: ProjectGraph | None) -> list[_Prepared]:
    if graph is None:
        return prepared

    parsed_by_path = {item.parsed.path: item.parsed for item in prepared if item.parsed is not None}
    sources = {item.file.path: item.file.source for item in prepared if item.parsed is not None}

    result = []
    for item in prepared:
        related = None
        if item.parsed is not None:
            try:
                related = build_related_context(
                    item.parsed.path,
                    graph,
                    parsed_by_path,
                    sources,
                    max_chars=MAX_CONTEXT_CHARS,
                    max_files=MAX_RELATED_FILES,
                )
            except Exception:
                logger.exception("Building related-file context failed for %s", item.parsed.path)
        result.append(replace(item, related=related))
    return result


def _review_prepared(
    item: _Prepared, context: ProjectContext | None = None, progress: ReviewProgress | None = None
) -> FileReview:
    progress = progress or ReviewProgress()
    if item.failure is not None:
        progress.file_finished(item.failure, 0)
        return item.failure

    progress.before_model_call()  # outside the `try` below, so a cancellation is not mistaken for a failed review
    review, rate_limited = _review_parsed(item, context)
    progress.file_finished(review, item.parsed.summary.total_lines, rate_limited=rate_limited)
    return review


def _review_parsed(item: _Prepared, context: ProjectContext | None) -> tuple[FileReview, bool]:
    """The file's review, and whether the model provider refused it for rate-limit reasons."""
    parsed = item.parsed
    related_refs = item.related.refs if item.related is not None else []
    try:
        result = _review_one(
            item.file.source,
            parsed.language,
            path=parsed.path,
            summary=parsed.summary,
            related=item.related,
            context=context,
        )
    except Exception as exc:
        logger.exception("Review failed for %s", parsed.path)
        output = raw_output(exc)
        if output:
            logger.error("The model's answer for %s was:\n%s", parsed.path, output)
        refused = refusal_reason(exc)
        # Findings that need no model are still worth showing when the model call fails.
        automatic = _static_issues(item.file.source, parsed.language, parsed.summary.total_lines)
        if automatic:
            fallback = FileReview(
                path=parsed.path,
                language=parsed.language,
                status="ok",
                summary=(
                    f"{refused} Only the automatic checks are shown."
                    if refused
                    else "The model review did not complete, so only the automatic checks are shown. Try again for the full review."
                ),
                issues=automatic,
                related=related_refs,
            )
            return fallback, refused is not None
        failed = FileReview(
            path=parsed.path,
            language=parsed.language,
            status="error",
            error=refused or "The review failed. Please try again.",
            related=related_refs,
        )
        return failed, refused is not None

    reviewed = FileReview(
        path=parsed.path,
        language=parsed.language,
        status="ok",
        summary=result.summary,
        issues=result.issues,
        related=related_refs,
    )
    return reviewed, False


def _safe_build_graph(parsed_files: list[ParsedFile]) -> ProjectGraph | None:
    if not parsed_files:
        return None
    try:
        return build_graph(parsed_files)
    except Exception:
        logger.exception("Building the import graph failed")
        return None


def _with_issue_counts(graph: ProjectGraph | None, reviews: list[FileReview]) -> ProjectGraph | None:
    if graph is None:
        return None

    by_path = {review.path: review for review in reviews if review.status == "ok"}
    for node in graph.nodes:
        review = by_path.get(node.path)
        if review is not None:
            counts = Counter(issue.severity.value for issue in review.issues)
            node.issue_counts = IssueCounts(
                error=counts["error"], warning=counts["warning"], info=counts["info"]
            )
    return graph


def _review_one(
    source: str,
    language: str,
    path: str | None = None,
    summary: AstSummary | None = None,
    related: RelatedContext | None = None,
    context: ProjectContext | None = None,
) -> ReviewResult:
    ast_summary = summary if summary is not None else parse(source, language)
    related_text = related.text if related is not None else ""
    context_block = _background(context)
    reference = context.reference_block() if context is not None else None
    static_issues = _static_issues(source, language, ast_summary.total_lines)
    prompt = build_review_prompt(
        source,
        _format_ast_summary(ast_summary, language) + _already_reported(static_issues),
        language,
        path,
        related_text or None,
        context_block,
    )

    result = get_client().chat.completions.create(
        model=MODEL_NAME,
        response_model=ReviewDraft,
        messages=[
            {
                "role": "system",
                "content": system_prompt(bool(related_text), bool(context.prompt_block() if context else None), bool(reference)),
            },
            {"role": "user", "content": prompt},
        ],
        **llm_request_options(),
    )
    result = _drop_unknown_locations(result, related.files if related is not None else set(), path)
    # A document's rules can legitimately produce more findings than an open-ended review should.
    room = 2 if reference else 1
    model_issues = clean_issues(result.issues, ast_summary.total_lines, MAX_ISSUES_PER_FILE * room, MAX_INFO_PER_FILE * room)
    # The model was told not to repeat the static findings; drop any it repeated anyway (same line and kind).
    reported = {(issue.line, issue.category) for issue in static_issues}
    # Static findings are already marked verified; each of the model's is classified here.
    source_lines = source.splitlines()
    issues = [
        *static_issues,
        *(_as_issue(i, source_lines, ast_summary) for i in model_issues if (i.line, i.category) not in reported),
    ]
    # The standard each finding falls under is decided here, from what it says, not left to the model.
    return ReviewResult(issues=tag_issues(issues, language), summary=result.summary)


def _as_issue(draft: IssueDraft, source_lines: list[str], summary: AstSummary) -> Issue:
    status = classify_issue(draft, source_lines, summary)
    return Issue(**draft.model_dump(exclude={"verification_status"}), verification_status=status)


def _background(context: ProjectContext | None) -> str | None:
    """What the model is told about the project (name, goal, framework) and the user's documents, if any."""
    if context is None:
        return None
    blocks = [block for block in (context.prompt_block(), context.reference_block()) if block]
    return "\n\n".join(blocks) or None


_MAX_STATIC_ISSUES = 15


def _static_issues(source: str, language: str, total_lines: int) -> list[Issue]:
    """Findings the language's own checks make without the model. A failing check never fails the review."""
    checks = checks_for(language)
    if checks is None:
        return []
    try:
        found = checks(source)
    except Exception:
        logger.exception("Static checks failed for a %s file", language)
        return []
    return [
        Issue(
            line=min(max(issue.line, 1), max(total_lines, 1)),
            category=issue.category,
            severity=issue.severity,
            message=issue.message,
            suggestion=issue.suggestion,
            verification_status=VerificationStatus.verified,  # found by reading the code, not by the model
        )
        for issue in found[:_MAX_STATIC_ISSUES]
    ]


def _already_reported(issues: list[Issue]) -> str:
    if not issues:
        return ""
    lines = "\n".join(f"- line {issue.line}: {issue.message}" for issue in issues)
    return f"\nAlready reported by the static checks (do not report these again):\n{lines}"


def _drop_unknown_locations(result: ReviewDraft, allowed: set[str], own_path: str | None) -> ReviewDraft:
    """Keep only locations in files the model was actually shown, so an invented path never reaches users."""
    for issue in result.issues:
        issue.related_locations = [
            location
            for location in issue.related_locations
            if location.file in allowed and location.file != own_path
        ]
    return result


def _project_findings(
    graph: ProjectGraph | None,
    parsed_files: list[ParsedFile],
    reviews: list[FileReview],
    context: ProjectContext | None = None,
) -> ProjectFindings | None:
    if graph is None:
        return None

    try:
        static = static_findings(graph, parsed_files)
    except Exception:
        logger.exception("Static project checks failed")
        static = []

    summary, model_issues = _project_pass(graph, reviews, static, context) if ENABLE_PROJECT_PASS else (None, [])
    issues = [*static, *model_issues]
    return ProjectFindings(summary=summary, stats=compute_stats(reviews, issues), issues=issues)


def _project_pass(
    graph: ProjectGraph,
    reviews: list[FileReview],
    static: list[ProjectIssue],
    context: ProjectContext | None = None,
) -> tuple[str | None, list[ProjectIssue]]:
    """One extra model call over the per-file results, looking for problems that span files."""
    reviewed = [review for review in reviews if review.status == "ok"]
    if len(reviewed) < 2:
        return None, []

    known = {review.path for review in reviewed}
    context_block = _background(context)
    prompt = build_project_prompt(
        files=[_describe_file(review) for review in reviewed],
        relations=[
            f"- {edge.source} -> {edge.target} ({', '.join(edge.names) or 'whole module'})"
            for edge in graph.edges
            if edge.source in known and edge.target in known
        ],
        static_findings=[f"- [{issue.category.value}] {issue.message}" for issue in static],
        context=context_block,
    )

    try:
        result = get_client().chat.completions.create(
            model=MODEL_NAME,
            response_model=ProjectPassResult,
            messages=[
                {
                    "role": "system",
                    "content": PROJECT_SYSTEM_PROMPT
                    + ("\n" + PROJECT_CONTEXT_RULES if context is not None and context.prompt_block() else "")
                    + ("\n" + PROJECT_REFERENCE_RULES if context is not None and context.reference_block() else ""),
                },
                {"role": "user", "content": prompt},
            ],
            **llm_request_options(),
        )
    except Exception:
        logger.exception("Project-level review failed")
        return None, []

    already_listed = {(issue.category, frozenset(issue.files)) for issue in static}
    issues = []
    for draft in result.issues:
        files = [path for path in dict.fromkeys(draft.files) if path in known]  # drop invented paths
        if len(files) < 2 or (draft.category, frozenset(files)) in already_listed:
            continue
        candidate = ProjectIssue(
            severity=draft.severity,
            category=draft.category,
            message=draft.message,
            suggestion=draft.suggestion,
            files=files,
            origin="llm",
            verification_status=classify_project_issue(files, graph),
        )
        # The model often restates a static finding in its own words and under another category.
        if any(is_duplicate_project_issue(candidate, listed) for listed in static):
            continue
        issues.append(candidate)
    return (result.summary.strip() or None), clean_project_issues(issues, MAX_PROJECT_ISSUES)


def _describe_file(review: FileReview) -> str:
    counts = Counter(issue.severity.value for issue in review.issues)
    return (
        f"- {review.path} ({review.language}); {counts['error']} error, {counts['warning']} warning, "
        f"{counts['info']} info; {review.summary or 'no summary'}"
    )


def compute_stats(reviews: list[FileReview], project_issues: list[ProjectIssue]) -> ProjectStats:
    by_severity: Counter[str] = Counter()
    by_category: Counter[str] = Counter()
    for review in reviews:
        for issue in review.issues:
            by_severity[issue.severity.value] += 1
            by_category[issue.category.value] += 1
    for issue in project_issues:
        by_severity[issue.severity.value] += 1
        by_category[issue.category.value] += 1

    return ProjectStats(
        total_files=len(reviews),
        failed_files=sum(1 for review in reviews if review.status == "error"),
        total_issues=sum(by_severity.values()),
        issues_by_severity=dict(by_severity),
        issues_by_category=dict(by_category),
    )


def _format_ast_summary(summary: AstSummary, language: str | None = None) -> str:
    describe = describe_for(language) if language else None
    if describe is not None:
        return describe(summary)
    lines = [
        f"{len(summary.functions)} top-level function(s), "
        f"{len(summary.classes)} class(es), {summary.total_lines} total lines."
    ]
    for fn in summary.functions:
        lines.append(
            f"- function `{fn.name}` (lines {fn.line_start}-{fn.line_end}): "
            f"complexity={fn.complexity}, max_nesting={fn.max_nesting_depth}, "
            f"args={fn.arg_count}, docstring={'yes' if fn.has_docstring else 'no'}"
        )
    for cls in summary.classes:
        lines.append(
            f"- class `{cls.name}` (lines {cls.line_start}-{cls.line_end}), "
            f"{len(cls.methods)} method(s)"
        )
    return "\n".join(lines)
