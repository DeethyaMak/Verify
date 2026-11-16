"""Checks on SQL that need no model: patterns that are wrong or risky whatever the schema is. Each finding
carries the line it is on. The model is told about them so it does not repeat them."""

from __future__ import annotations

import re

from sqlglot import exp

from app.analysis.sql_parser import Statement, analyze
from app.analysis.static_checks import StaticFix, StaticIssue

_DYNAMIC_SQL = re.compile(
    r"""(?isx)
    \b(?:exec|execute)\b \s* (?:immediate\s*)? \(? \s* N?(['"]) .*? \1 \s* (?:\+|\|\|)   # EXEC('...' + @x)
    | \b(?:exec|execute)\b [^;]*? @\w+ \s* \+                                            # EXEC @sql + ...
    """
)
_NULL_COMPARISON = re.compile(r"(?i)(?<![<>!=:])(<>|!=|=)\s*NULL\b")
_GRANT_ALL = re.compile(r"(?is)^\s*grant\s+all\b")
_TO_PUBLIC = re.compile(r"(?is)\bto\s+public\b")


def check(source: str) -> list[StaticIssue]:
    issues: list[StaticIssue] = []
    for statement in analyze(source).statements:
        issues += _text_checks(statement)
        if statement.expression is not None:
            issues += _statement_checks(statement)
    return sorted(issues, key=lambda issue: issue.line)


def null_comparison_fix(statement: Statement, line: int) -> StaticFix | None:
    """`x = NULL` becomes `x IS NULL` (and `<>`/`!=` become `IS NOT NULL`). Offered only when the line holds
    exactly one such comparison with NULL on the right, so the text to replace can be found unambiguously."""
    lines = statement.text.splitlines()
    index = line - statement.start_line
    if not 0 <= index < len(lines):
        return None
    matches = list(_NULL_COMPARISON.finditer(lines[index]))
    if len(matches) != 1:
        return None
    match = matches[0]
    replacement = "IS NOT NULL" if match.group(1) in ("<>", "!=") else "IS NULL"
    if match.group(0)[-4:].islower():  # keep the file's style: `= null` becomes `is null`
        replacement = replacement.lower()
    return StaticFix(original=match.group(0), replacement=replacement)


def _text_checks(statement: Statement) -> list[StaticIssue]:
    """Checks on the raw text, which also covers statements and dialect syntax sqlglot cannot read."""
    found = []
    if _DYNAMIC_SQL.search(statement.text):
        found.append(
            StaticIssue(
                statement.start_line, "security", "error",
                "SQL is built by joining strings and then executed, so a crafted value can change the statement (SQL injection).",
                "Pass values as parameters (for example sp_executesql with parameters, or EXECUTE ... USING) instead of concatenating them.",
            )
        )
    if _GRANT_ALL.search(statement.text) or _TO_PUBLIC.search(statement.text) and statement.verb == "GRANT":
        found.append(
            StaticIssue(
                statement.start_line, "security", "warning",
                "This grants every privilege, or grants access to PUBLIC, which is more access than most users need.",
                "Grant only the privileges each role needs, to named roles.", needs_input=True,
            )
        )
    return found


def _statement_checks(statement: Statement) -> list[StaticIssue]:
    expression = statement.expression
    found: list[StaticIssue] = []

    if isinstance(expression, (exp.Update, exp.Delete)) and expression.args.get("where") is None:
        verb = "UPDATE" if isinstance(expression, exp.Update) else "DELETE"
        table = expression.this.name if isinstance(expression.this, exp.Table) else "the table"
        found.append(
            StaticIssue(
                statement.start_line, "logic", "warning",
                f"{verb} without a WHERE clause affects every row of `{table}`.",
                "Add a WHERE clause, or confirm that every row is meant to change.", needs_input=True,
            )
        )

    if isinstance(expression, exp.Insert) and isinstance(expression.this, exp.Table) and not _default_values(expression):
        found.append(
            StaticIssue(
                statement.start_line, "best_practice", "warning",
                "INSERT without a column list depends on the table's column order, so it breaks when columns are added or reordered.",
                "Name the columns: INSERT INTO t (a, b) VALUES (...).", needs_input=True,
            )
        )

    if isinstance(expression, exp.Create) and str(expression.args.get("kind") or "").upper() == "TABLE":
        found += _table_checks(statement)

    for select in expression.find_all(exp.Select):
        found += _select_checks(statement, select)

    for comparison in expression.find_all(exp.EQ, exp.NEQ):
        if isinstance(comparison.left, exp.Null) or isinstance(comparison.right, exp.Null):
            line = statement.line_of(comparison)
            found.append(
                StaticIssue(
                    line, "logic", "error",
                    "Comparing with = or <> NULL is never true, so this condition never matches.",
                    "Use IS NULL or IS NOT NULL.",
                    fix=null_comparison_fix(statement, line),
                )
            )

    for negation in expression.find_all(exp.Not):
        membership = negation.this
        if isinstance(membership, exp.In) and isinstance(membership.args.get("query"), exp.Subquery):
            found.append(
                StaticIssue(
                    statement.line_of(negation), "logic", "warning",
                    "NOT IN with a subquery returns no rows at all when the subquery can produce a NULL.",
                    "Use NOT EXISTS, or filter NULLs out of the subquery.",
                )
            )

    for like in expression.find_all(exp.Like, exp.ILike):
        pattern = like.expression
        if isinstance(pattern, exp.Literal) and pattern.is_string and pattern.this.startswith(("%", "_")):
            found.append(
                StaticIssue(
                    statement.line_of(like), "performance", "info",
                    "A LIKE pattern that starts with a wildcard cannot use an index, so it scans every row.",
                    "Match on a prefix, or use full-text search or a trigram index.", needs_input=True,
                )
            )
    return found


def _default_values(insert: exp.Insert) -> bool:
    return insert.expression is None  # INSERT INTO t DEFAULT VALUES


def _table_checks(statement: Statement) -> list[StaticIssue]:
    create = statement.expression
    if create.args.get("expression") is not None:  # CREATE TABLE ... AS SELECT
        return []
    if any(isinstance(p, exp.TemporaryProperty) for p in (create.args.get("properties").expressions if create.args.get("properties") else [])):
        return []
    if create.find(exp.PrimaryKey, exp.PrimaryKeyColumnConstraint) is not None:
        return []
    schema = create.this
    table = schema.this if isinstance(schema, exp.Schema) else schema
    name = table.name if isinstance(table, exp.Table) else "the table"
    return [
        StaticIssue(
            statement.line_of(table), "best_practice", "info",
            f"Table `{name}` has no primary key, so rows cannot be told apart reliably and updates or joins can hit duplicates.",
            "Add a PRIMARY KEY.", needs_input=True,
        )
    ]


def _select_checks(statement: Statement, select: exp.Select) -> list[StaticIssue]:
    found: list[StaticIssue] = []
    in_exists = select.find_ancestor(exp.Exists) is not None

    if not in_exists and any(isinstance(e, exp.Star) or (isinstance(e, exp.Column) and isinstance(e.this, exp.Star)) for e in select.expressions):
        found.append(
            StaticIssue(
                statement.line_of(select), "best_practice", "info",
                "`SELECT *` returns every column, so the result changes when the table does and it may read more data than needed.",
                "List the columns you need.", needs_input=True,
            )
        )

    for join in select.args.get("joins") or []:
        if join.args.get("on") is None and join.args.get("using") is None and not join.args.get("kind") and not join.args.get("method"):
            if select.args.get("where") is None and not _is_lateral(join):
                found.append(
                    StaticIssue(
                        statement.line_of(join), "logic", "warning",
                        "This join has no condition and the query has no WHERE to relate the tables, so it pairs every row of one with every row of the other (a Cartesian product).",
                        "Add an ON condition.", needs_input=True,
                    )
                )

    if select.args.get("limit") is not None and select.args.get("order") is None and not _is_plain_aggregate(select):
        found.append(
            StaticIssue(
                statement.line_of(select), "logic", "info",
                "LIMIT without ORDER BY returns an arbitrary set of rows, which can differ between runs.",
                "Add an ORDER BY that makes the choice well defined.", needs_input=True,
            )
        )
    return found


def _is_lateral(join: exp.Join) -> bool:
    return isinstance(join.this, (exp.Lateral, exp.Unnest)) or join.find(exp.Lateral, exp.Unnest) is not None


def _is_plain_aggregate(select: exp.Select) -> bool:
    return select.args.get("group") is None and any(isinstance(e.unalias(), exp.AggFunc) for e in select.expressions)
