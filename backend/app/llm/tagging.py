"""Labels each finding with the published standard it falls under (OWASP Top 10, CWE, SEI CERT).

The model is asked to label findings itself, but a free model does it unreliably: it often leaves the label off
and sometimes gets it wrong (a secret filed under "supply chain", a naming nit under "incorrect authorization").
So the label is decided here, from what the finding says, by a fixed table. A label the model wrote is kept only
when no table entry applies and every identifier in it is a real one from our lists; otherwise it is removed.

The table is deliberately conservative: an entry is only used when a finding is clearly that problem, and
OWASP is only added where the mapping is well established. Naming, style and complexity findings are never
labelled, because no security standard covers them."""

from __future__ import annotations

import re
from dataclasses import dataclass, field

from app.llm.schemas import Issue
from app.llm.standards import CERT_RULES, CWE_IDS, OWASP_TOP_10

# Only these categories can carry a label. Naming, style and complexity findings are not about a weakness.
# "other" holds findings whose category the model made up, which may well be about a weakness.
TAGGABLE_CATEGORIES = frozenset({"security", "logic", "best_practice", "performance", "other"})

_VALID_OWASP = {code for code, _ in OWASP_TOP_10}
_VALID_CWE = {number for number, _ in CWE_IDS}
_TAG = re.compile(r"\s*\[((?:OWASP|CWE|CERT)\b[^\]]*)\]")
_DASHES = re.compile("[‐-―−]")


@dataclass(frozen=True)
class Rule:
    pattern: re.Pattern[str]
    owasp: str | None = None
    cwe: int | None = None
    cert: dict[str, str] = field(default_factory=dict)  # language -> SEI CERT rule


def _rule(pattern: str, owasp: str | None = None, cwe: int | None = None, **cert: str) -> Rule:
    return Rule(re.compile(pattern, re.IGNORECASE), owasp, cwe, cert)


_SECRET = r"(?:password|passwd|secret|api[\s-]*key|credential|access[\s-]*key|private[\s-]*key|token)s?"

# The first rule that matches a finding is the one used, so the specific ones come first.
RULES: tuple[Rule, ...] = (
    _rule(
        r"sql[\s-]*injection"
        r"|(?:concatenat|string[\s-]*format|f-string|interpolat|unsanitized|unparameteri[sz]ed|not parameteri[sz]ed)"
        r"[^.]{0,60}\b(?:sql|quer(?:y|ies))\b"
        r"|\b(?:sql|quer(?:y|ies))\b[^.]{0,60}"
        r"(?:concatenat|string[\s-]*format|f-string|interpolat|unsanitized|unparameteri[sz]ed)",
        "A05", 89, java="IDS00-J",
    ),
    _rule(r"command[\s-]*injection|shell[\s-]*injection|os\.system|shell\s*=\s*true", "A05", 78),
    _rule(r"code[\s-]*injection|\beval\b|\bexec\s*\(", "A05", 94),
    _rule(r"cross[\s-]*site[\s-]*scripting|\bxss\b|innerhtml", "A05", 79),
    _rule(r"path[\s-]*traversal|directory[\s-]*traversal", "A01", 22),
    _rule(r"server[\s-]*side[\s-]*request[\s-]*forgery|\bssrf\b", "A01", 918),
    _rule(r"cross[\s-]*site[\s-]*request[\s-]*forgery|\bcsrf\b", "A01", 352),
    _rule(r"open[\s-]*redirect", "A01", 601),
    _rule(r"xml[\s-]*external[\s-]*entit|\bxxe\b", "A02", 611),
    _rule(r"unrestricted[\s-]*(?:file[\s-]*)?upload|unvalidated[\s-]*file[\s-]*upload", None, 434),
    _rule(r"deserializ|pickle\.loads?|yaml\.load\b", "A08", 502),
    _rule(
        rf"hard[\s-]*coded[^.]{{0,40}}{_SECRET}|{_SECRET}[^.]{{0,40}}hard[\s-]*coded"
        rf"|{_SECRET}[^.]{{0,40}}(?:in|into) (?:the )?(?:source|code|plaintext|plain text)"
        rf"|(?:embedded|exposed|live|committed)[^.]{{0,20}}{_SECRET}",
        "A07", 798, java="MSC03-J",
    ),
    _rule(r"missing authentication|no authentication|unauthenticated", "A07", 306),
    _rule(
        r"missing authori[sz]ation|no authori[sz]ation|lacks? (?:an? )?(?:authori[sz]ation|access control)"
        r"|broken access control|\bidor\b|insecure direct object",
        "A01", 862,
    ),
    _rule(r"verify\s*=\s*false|certificate (?:validation|verification)|disables? (?:ssl|tls)", None, 295),
    _rule(
        r"\bmd5\b|\bsha-?1\b|weak (?:hash|crypto|cipher|encryption)|broken (?:hash|crypto)|insecure hash|\becb\b",
        "A04", 327,
    ),
    _rule(
        r"insecure(?:ly)? random|insufficiently random|predictable (?:random|token|value|id)"
        r"|math\.random|java\.util\.random|random\.random"
        rf"|\brandom\b[^.]{{0,40}}(?:token|secret|password|session|key)\b",
        "A04", 330, java="MSC02-J",
    ),
    _rule(r"cleartext transmission|over http\b|unencrypted (?:connection|transmission|channel)", "A04", 319),
    _rule(
        rf"(?:log|print)\w*[^.]{{0,40}}{_SECRET}|(?:sensitive|secret)[^.]{{0,30}}(?:in|to) (?:the )?(?:log|print)",
        "A09", 532,
    ),
    _rule(
        r"(?:expos|leak|reveal|disclos)\w*[^.]{0,40}(?:stack ?trace|internal (?:error|detail)|sensitive)",
        None, 200,
    ),
    _rule(r"double[\s-]*free", None, 415, cpp="MEM51-CPP"),
    _rule(r"use[\s-]*after[\s-]*free|dangling pointer|freed memory", None, 416, cpp="MEM50-CPP"),
    _rule(
        r"memory leak|leaks? memory|never (?:freed|deleted)|not (?:freed|deleted)|without (?:delete|free)|missing delete",
        None, 401, cpp="MEM51-CPP",
    ),
    _rule(r"buffer[\s-]*(?:overflow|overrun)|\bstrcpy\b|\bgets\s*\(", None, 119),
    _rule(r"out[\s-]*of[\s-]*bounds|index out of range|invalid iterator", None, 125, cpp="CTR50-CPP"),
    _rule(r"uninitiali[sz]ed", None, 457, cpp="EXP53-CPP"),
    _rule(r"integer overflow|arithmetic overflow", None, 190),
    _rule(r"virtual destructor", cpp="OOP52-CPP"),
    _rule(r"moved-from|use after move", cpp="EXP63-CPP"),
    _rule(r"null[\s-]*pointer|nullpointerexception|null dereference|dereferenc\w* (?:a )?(?:null|nullptr)", None, 476),
    _rule(r"hashcode", java="MET09-J"),
    _rule(r"(?:never|not|isn't|is not|fails? to) (?:be )?(?:closed|released)|resource leak|unclosed", java="FIO04-J"),
    _rule(
        r"(?:ignor|discard)\w* (?:the )?return (?:value|code)|return (?:value|code) (?:is )?(?:ignored|unchecked|not checked)",
        None, 252, java="EXP00-J",
    ),
    _rule(
        r"empty catch|empty except|swallow|silently (?:ignor|catch|pass)|ignores? (?:the |an? )?exception"
        r"|exceptions? (?:is|are) (?:ignored|suppressed)|except\s*:\s*pass",
        "A10", 703, java="ERR00-J",
    ),
    _rule(
        r"bare except|catch(?:es|ing)? (?:all|every|any) exceptions?|catch(?:es|ing)? (?:the )?(?:generic |base )?`?exception`?\b",
        "A10", 703, java="ERR08-J",
    ),
    _rule(r"uncontrolled resource|denial[\s-]of[\s-]service|unbounded (?:loop|recursion|memory|allocation)", None, 400),
    _rule(r"input validation|unvalidated|not validated|unsanitized|without sanitiz|lacks? validation", None, 20),
)


def tag_for(message: str, language: str | None) -> str | None:
    """The label the table gives a finding, such as "OWASP A05 · CWE-89", or None when none clearly applies."""
    text = _DASHES.sub("-", message)
    for rule in RULES:
        if rule.pattern.search(text):
            tag = _format(rule.owasp, rule.cwe, rule.cert.get(language or ""))
            if tag:  # a rule that only names a CERT rule says nothing for a language without one
                return tag
    return None


def _format(owasp: str | None, cwe: int | None, cert: str | None) -> str | None:
    parts = [part for part in (f"OWASP {owasp}" if owasp else None, f"CWE-{cwe}" if cwe else None, f"CERT {cert}" if cert else None) if part]
    return " · ".join(parts) or None


def _written_by_model(groups: list[str], language: str | None) -> str | None:
    """The identifiers in the model's own labels that are real, rebuilt as one label, or None when none are."""
    text = " ".join(groups)
    owasp = next((code for code in re.findall(r"\bA\d{2}\b", text) if code in _VALID_OWASP), None)
    cwe = next((int(number) for number in re.findall(r"CWE-(\d+)", text) if int(number) in _VALID_CWE), None)
    rules = {rule for rule, _ in CERT_RULES.get(language or "", ("", ()))[1]}
    cert = next((rule for rule in re.findall(r"\b[A-Z]{3}\d{2}-(?:J|CPP)\b", text) if rule in rules), None)
    return _format(owasp, cwe, cert)


def tag_issue(issue: Issue, language: str | None) -> Issue:
    """`issue` with the labels the model wrote removed and the right one, if any, added at the end of the message."""
    written = _TAG.findall(issue.message)
    message = _TAG.sub("", issue.message).rstrip()

    tag = None
    if issue.category.value in TAGGABLE_CATEGORIES:
        tag = tag_for(message, language) or _written_by_model(written, language)

    message = f"{message} [{tag}]" if tag else message
    return issue if message == issue.message else issue.model_copy(update={"message": message})


def tag_issues(issues: list[Issue], language: str | None) -> list[Issue]:
    return [tag_issue(issue, language) for issue in issues]
