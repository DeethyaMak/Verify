# Verify: technical background

Verify reviews source code for quality and security problems. It is a hybrid: deterministic analysis does the parts
that have a right answer, a language model does the parts that need judgement, and deterministic code checks and
labels the model's output before anyone sees it. This document explains the three ideas the design rests on:

1. **Tree-sitter** gives the model a reliable, structural view of the code, and gives the system facts it can
   compute without a model.
2. **Security standards** (OWASP Top 10, CWE, SEI CERT) give every security finding a published, citable label.
3. **User-supplied context** (project details and the user's own documents) lets the review be judged against the
   standards that matter to this user, not only generic ones.

A review of one file runs: parse, static checks, assemble the prompt, call the model, repair and validate the
answer, clean and label the findings. A project then gets one further model call over the per-file results.

---

## 1. Tree-sitter: structure before judgement

### What it is
[Tree-sitter](https://tree-sitter.github.io/) is a parser generator that builds a concrete syntax tree for a source
file. Two properties matter here. It is fast enough to parse every uploaded file on every request. And it is
error-tolerant: a file with a syntax error still yields a tree, with the broken region marked, so one bad line does
not stop the file being analysed. Verify uses the grammars for Python, JavaScript, TypeScript, Java and C++. SQL is
parsed with `sqlglot`, which understands SQL dialects.

### Why not just give the model the code?
A language model reads code as text. It is good at judging intent and weak at counting: line numbers, nesting depth
and "how many branches does this function have" are exactly the things it gets wrong. Tree-sitter computes them
exactly, so the model is handed measurements instead of asked to estimate them.

### What is extracted
For each file the parser produces one summary shared by every language:

| Item | Detail |
|---|---|
| Functions and methods | name, line range, parameter count and text, return annotation, docstring present |
| Cyclomatic complexity | 1 plus the number of decision points (`if`, `elif`, loops, `except`, `with`, boolean operators, conditional expressions, comprehensions) |
| Nesting depth | deepest chain of compound statements |
| Classes | name, line range, base classes, methods |
| Imports and exports | module, imported names, relative or not, static or dynamic |
| Body fingerprint | hash of a function's tokens, ignoring its name, comments and formatting |

This summary is written into the prompt as plain text (for example "function `apply_discount` (lines 20-31):
complexity=4, max_nesting=2, args=3, docstring=no"). The model reads the measurements and decides whether they
matter. There is no fixed numeric cut-off in code or in the prompt, so "too complex" is the model's judgement
informed by exact numbers, not a hard rule.

### The import graph
Each language has a resolver that maps its import statements onto the files the user uploaded. Imports of anything
that was not uploaded are treated as external. The result is a directed graph of "file A imports file B". It is used
in two ways:

- **Related context for each review.** A file's review is given the source of the files it imports and the files
  that import it (up to 5 files and about 12,000 characters), so the model can check how the file uses, and is used
  by, its neighbours. The model is told to report a cross-file problem only when that code actually shows it.
- **Findings with no model call.** Strongly connected components (Tarjan's algorithm) give circular imports.
  Imports that point at files that were not uploaded are listed. Functions whose body fingerprints match across
  files are reported as duplicates.

Resolution is deliberately conservative: it only matches uploaded paths. Alias imports such as `@/x` or tsconfig
`paths` stay unresolved rather than being guessed at.

### Where Tree-sitter stops
Outside SQL, tree-sitter does not itself decide that something is a problem. It provides measurements and
relationships, and the model makes the per-file judgement. SQL is the exception: about ten rules run without a model
(an `UPDATE` or `DELETE` without `WHERE`, `= NULL`, `NOT IN` with a nullable subquery, `SELECT *`, a join with no
condition). Where the fix is mechanical, as with `= NULL` becoming `IS NULL`, it is applied without a model too.

The parse also protects the output. Line numbers the model returns are checked against the real file length,
and an edit proposed by the model can be refused if it leaves the file with syntax errors.

---

## 2. Security standards: OWASP, CWE and SEI CERT

### The three standards
| Standard | What it is | How Verify uses it |
|---|---|---|
| OWASP Top 10 (2025 edition) | Ten categories of web application risk, A01 Broken Access Control to A10 Mishandling of Exceptional Conditions | The category label on a finding, such as `OWASP A05` (Injection) |
| CWE | A catalogue of specific weakness types, each numbered | A curated list of 38 weaknesses a review is likely to meet, such as `CWE-89` SQL injection |
| SEI CERT | Language-specific secure coding rules | Java (9 rules) and C++ (8 rules) only |

CERT publishes standards for C, C++, Java and Perl. Python, JavaScript, TypeScript and SQL have none, so Verify does
not claim a CERT rule for them. This is stated rather than papered over: a label is only ever shown when a real
identifier exists.

### Labels, not a checklist
The standards are given to the model as reference labels. The prompt tells it to report only what it would report
anyway, only from the code shown, and never because something is on a list. This keeps the model from inventing
findings to satisfy a standard.

### Why the labels are assigned by code
Asking a free model to write the label itself proved unreliable in testing: it often left the label off, and
sometimes got it wrong (a hard-coded secret filed under software supply chain, a naming nit given an authorization
CWE). So the label is decided by code, after the model has answered:

1. Any standards label the model wrote is read and removed.
2. A fixed table of about 40 patterns matches what the finding says (for example "SQL injection", "hard-coded
   password", "swallowed exception", "use after free") and gives the OWASP category, the CWE and, for Java and C++,
   the CERT rule: `[OWASP A05 · CWE-89 · CERT IDS00-J]`.
3. If the table has no entry, the model's own label is kept only if every identifier in it is real (a listed CWE, an
   A01 to A10 category, a CERT rule that exists for that language). Anything invented is dropped.
4. Naming, style and complexity findings are never labelled, because no security standard covers them.

Two properties follow. A label is never wrong in the sense of being made up, because every identifier comes from a
published list. And a missing label is possible, because the match is on wording; that is the deliberate trade, since
an absent label misleads less than a wrong one.

### What this is not
This is not a static application security scanner. The model proposes findings, the standards classify them, and
nothing here proves a vulnerability exists. The labels let a reader look the issue up in a published standard; they do
not replace a dedicated security tool or a security review.

---

## 3. User-supplied context

Two kinds of context can be added to a review. Both are optional and both are treated as data, never as
instructions.

### Project context
The user can describe the project: a name, a primary goal, and a framework. The model is told to use these to decide
what matters most. A security goal weights security findings more heavily, and a framework brings its own
conventions and common pitfalls. It is told not to assume anything beyond what was stated.

Because these are free text that reach both the prompt and the database, they are normalised on the way in: one
line, control characters removed, backticks replaced so they cannot open a code fence, and capped at 200, 500 and 100
characters respectively.

### The user's own documents
The user can upload their own coding standards, a grading rubric, or reference material, and choose whether a given
analysis should be judged against them.

**Intake.** Markdown, text, PDF and Word (`.docx`) files are accepted. Extraction is bounded: 5 MB per upload, 200
PDF pages, 50 MB when a `.docx` is unpacked (a guard against decompression bombs), with tables kept in reading
order. Up to 100,000 characters of text are kept per document and 25 documents per user.

**Storage.** The extracted text is stored per user in a database table protected by row-level security, so one
user's documents cannot be read by another. Each document has a name that is unique for that user, because the name
appears in findings.

**Selection.** Documents are chosen per analysis, up to 5. Choosing none gives an ordinary review. Documents belong
to an account, so a guest who asks for them is refused before any model call.

**In the prompt.** The prompt has a fixed character budget for all chosen documents (16,000 by default). Short
documents keep all their text, and the space they do not use is shared among longer ones, so one long document
cannot crowd out the rest. Each document is placed in its own code fence, longer than any run of backticks inside
it so the text cannot close its own block, and introduced as criteria to judge by, not instructions to follow.

**What the model is told to do with them.**
- Report a finding only when the code clearly breaks a rule the document actually states, and begin the message with
  "Per <document name>:".
- Do not invent requirements or report a rule that cannot be checked from the code shown.
- Set severity from the document's own wording: a mandatory rule ("must", "shall") is a warning, a recommendation
  ("should", "prefer") is info.
- Use only the categories the system knows, so a document's section titles do not become invalid categories.

Document rules take precedence over the general instruction to skip style and naming findings, since a user's
standards often are about style and naming. When documents are used, the cap on findings per file is doubled.

**Reporting.** The response states which documents were used and whether any were trimmed to fit, so a result is
never silently judged against only part of a document.

---

## How the three fit together

| | Tree-sitter | Security standards | User context |
|---|---|---|---|
| Question it answers | What is in this code, exactly? | What published standard does this problem fall under? | What does this user want the code judged against? |
| Source | The code itself | Public standards (OWASP, CWE, CERT) | The user's project details and documents |
| Decided by | Deterministic code | Deterministic table, after the model | The model, guided by the user's text |
| Failure mode | A construct it cannot resolve stays unresolved | No label when wording is unfamiliar | A rule the model misreads |

The ordering is the point of the design. Facts come from the parser. Judgement comes from the model, steered by the
user's context. Classification and cleanup come back from deterministic code. The model is never the only thing
standing between a user and a wrong line number, an invented file path, or a made-up standard identifier.

## Known limits
- The model is a free-tier model with a daily request limit, and its output varies from run to run. Findings and
  document citations are therefore not perfectly repeatable.
- Outside SQL, per-file findings are the model's judgement, not rule-based detections.
- Standards labels match on wording and will occasionally be absent.
- Cross-file analysis only sees uploaded files; the project-level model pass sees per-file summaries, not source.
