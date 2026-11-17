"""The built-in security standards every review is labelled with: OWASP Top 10, CWE and SEI CERT.

They are reference labels, not a checklist. The model is told to report only what it would report anyway and to
add the matching identifier to the message, so a finding says which published standard it falls under. The
frontend's Documentation tab describes the same three standards."""

OWASP_TOP_10 = (
    ("A01", "Broken Access Control"),
    ("A02", "Security Misconfiguration"),
    ("A03", "Software Supply Chain Failures"),
    ("A04", "Cryptographic Failures"),
    ("A05", "Injection"),
    ("A06", "Insecure Design"),
    ("A07", "Authentication Failures"),
    ("A08", "Software or Data Integrity Failures"),
    ("A09", "Security Logging and Alerting Failures"),
    ("A10", "Mishandling of Exceptional Conditions"),
)
OWASP_EDITION = "2025"

# Weaknesses a review is likely to meet. Only these identifiers may be used as tags.
CWE_IDS = (
    (20, "improper input validation"), (22, "path traversal"), (78, "OS command injection"), (79, "cross-site scripting"),
    (89, "SQL injection"), (94, "code injection"), (119, "buffer overflow"), (125, "out-of-bounds read"),
    (190, "integer overflow"), (200, "sensitive information exposure"), (252, "unchecked return value"),
    (287, "improper authentication"), (295, "improper certificate validation"), (306, "missing authentication"),
    (311, "missing encryption of sensitive data"), (319, "cleartext transmission"), (327, "broken or risky cryptography"),
    (330, "insufficiently random values"), (352, "cross-site request forgery"), (367, "check-then-use race condition"),
    (377, "insecure temporary file"), (400, "uncontrolled resource consumption"), (401, "memory leak"),
    (415, "double free"), (416, "use after free"), (434, "unrestricted file upload"), (457, "use of uninitialized variable"),
    (476, "NULL pointer dereference"), (502, "unsafe deserialization"), (532, "sensitive information in a log"),
    (601, "open redirect"), (611, "XML external entity"), (703, "improper handling of exceptional conditions"),
    (787, "out-of-bounds write"), (798, "hard-coded credentials"), (862, "missing authorization"),
    (863, "incorrect authorization"), (918, "server-side request forgery"),
)

# SEI CERT publishes coding standards for C, C++, Java and Perl. Of the languages Verify reviews, Java and C++ have one.
CERT_RULES: dict[str, tuple[str, tuple[tuple[str, str], ...]]] = {
    "java": (
        "SEI CERT Oracle Coding Standard for Java",
        (
            ("IDS00-J", "prevent SQL injection"),
            ("ERR00-J", "do not suppress or ignore checked exceptions"),
            ("ERR08-J", "do not catch NullPointerException or any of its ancestors"),
            ("EXP00-J", "do not ignore values returned by methods"),
            ("EXP02-J", "do not use Object.equals() to compare two arrays"),
            ("FIO04-J", "release resources when they are no longer needed"),
            ("MET09-J", "classes that define equals() must also define hashCode()"),
            ("MSC02-J", "generate strong random numbers"),
            ("MSC03-J", "never hard code sensitive information"),
        ),
    ),
    "cpp": (
        "SEI CERT C++ Coding Standard",
        (
            ("MEM50-CPP", "do not access freed memory"),
            ("MEM51-CPP", "properly deallocate dynamically allocated resources"),
            ("MEM52-CPP", "detect and handle memory allocation errors"),
            ("EXP53-CPP", "do not read uninitialized memory"),
            ("EXP63-CPP", "do not rely on the value of a moved-from object"),
            ("CTR50-CPP", "guarantee that container indices and iterators are within the valid range"),
            ("STR50-CPP", "guarantee that storage for strings has sufficient space for the null terminator"),
            ("OOP52-CPP", "do not delete a polymorphic object without a virtual destructor"),
        ),
    ),
}

STANDARDS_RULES = (
    "Security standards:\n"
    "Label a finding with the published standard it falls under, so the reader can look it up. These are labels, "
    "not a checklist: report only what you would report anyway, only from the code shown, and never because "
    "something is on a list.\n"
    f"- OWASP Top 10:{OWASP_EDITION}: "
    + "; ".join(f"{code} {name}" for code, name in OWASP_TOP_10)
    + ".\n- CWE: "
    + ", ".join(f"CWE-{number} {name}" for number, name in CWE_IDS)
    + ".\n"
    '- When a finding clearly matches, end its message with the tag in square brackets, such as "[OWASP A05 · CWE-89]" '
    'or "[CWE-476]". Write OWASP identifiers as the A-number only. Use only identifiers from these lists, add one only '
    "when the match is clear, and leave the tag off otherwise. Do not add anything else to the message.\n"
    "- Security problems worth reporting when clearly present: injection (SQL, command, code), hard-coded secrets, "
    "weak cryptography or randomness, path traversal, unsafe deserialization, cross-site scripting, missing or "
    "incorrect authorization, server-side request forgery, and errors that are swallowed or leak internals.\n"
)


def cert_grounding(language: str) -> str:
    """The CERT rules for a language that has a CERT standard, or an empty string."""
    entry = CERT_RULES.get(language)
    if entry is None:
        return ""
    title, rules = entry
    listed = "; ".join(f"{rule} {text}" for rule, text in rules)
    return (
        f"{title} rules you may cite (a rule identifier, with the CWE where one applies, as the tag, such as "
        f'"[CERT {rules[0][0]}]"): {listed}.'
    )
