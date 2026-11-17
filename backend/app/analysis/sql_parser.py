"""SQL, read with sqlglot. SQL has no functions, classes or imports, so a file is mapped onto the shared
AstSummary like this:

- `classes`   the tables, views and types it creates
- `functions` the functions, procedures and triggers it creates, then each query it runs (SELECT, INSERT,
              UPDATE, DELETE, MERGE), so the usual complexity and duplicate-body measures apply to queries
- `imports`   the tables and functions it uses but does not create (linked to other files by name)
- `exports`   the objects it creates

Names are compared lower-case and without their schema, so `Public.Users` and `users` are one object.

The dialect is guessed: the file is read as generic SQL, then as Postgres, MySQL, T-SQL, SQLite and Oracle,
and the first reading in which every statement parses wins. A statement no dialect can read is kept as
text and left to the model.
"""

from __future__ import annotations

import hashlib
import logging
import re
from dataclasses import dataclass
from functools import lru_cache

import sqlglot
from sqlglot import exp
from sqlglot.dialects.dialect import Dialect
from sqlglot.tokens import Token, TokenType

from app.analysis.ast_parser import AstSummary, ClassInfo, FunctionInfo, ImportRef

# sqlglot logs a warning each time it falls back to a raw "Command"; we count those ourselves.
logging.getLogger("sqlglot").setLevel(logging.ERROR)

_DIALECTS: tuple[str | None, ...] = (None, "postgres", "mysql", "tsql", "sqlite", "oracle")
_QUERY_VERBS = {"SELECT", "INSERT", "UPDATE", "DELETE", "MERGE"}
_SYSTEM_SCHEMAS = {"information_schema", "pg_catalog", "sys", "mysql", "performance_schema", "pg_temp"}
_MIN_HASH_TOKENS = 25  # shorter statements match by coincidence, so they get no fingerprint


@dataclass(frozen=True)
class Statement:
    text: str
    start_line: int
    end_line: int
    verb: str  # SELECT, UPDATE, CREATE TABLE, DROP, ..., or UNPARSED
    expression: exp.Expression | None  # None when no dialect could read it
    token_count: int

    def line_of(self, node: exp.Expression | None) -> int:
        """The line a node is on: that of the first identifier inside it, else the statement's first line."""
        for identifier in (node.find_all(exp.Identifier) if node is not None else ()):
            line = identifier.meta.get("line")
            if line:
                return self.start_line + line - 1
        return self.start_line


@dataclass(frozen=True)
class SqlFile:
    dialect: str | None
    statements: tuple[Statement, ...]
    total_lines: int

    @property
    def unparsed(self) -> int:
        return sum(1 for statement in self.statements if statement.expression is None)


# ---------------------------------------------------------------- reading a file


@lru_cache(maxsize=64)
def analyze(source: str) -> SqlFile:
    best: tuple[int, str | None, tuple[Statement, ...]] | None = None
    for dialect in _DIALECTS:
        try:
            tokens = Dialect.get_or_raise(dialect).tokenize(source)
        except Exception:
            continue  # e.g. an unterminated string in this dialect's reading
        statements = tuple(_read(source, group, dialect) for group in _split(tokens))
        failures = sum(1 for statement in statements if _is_failure(statement))
        if best is None or failures < best[0]:
            best = (failures, dialect, statements)
        if failures == 0:
            break
    if best is None:
        return SqlFile(None, (), len(source.splitlines()))
    return SqlFile(best[1], best[2], len(source.splitlines()))


_NOT_A_BLOCK = {"TRANSACTION", "TRAN", "WORK", "ISOLATION", "DEFERRED", "IMMEDIATE", "EXCLUSIVE"}
_NOT_A_CLOSER = {"IF", "LOOP", "WHILE", "REPEAT", "FOR"}  # `END IF` closes an IF, not a BEGIN or CASE


def _split(tokens: list[Token]) -> list[list[Token]]:
    """Statements are separated by `;` and by a lone `GO` (T-SQL), except inside BEGIN...END and CASE...END,
    where a procedure body holds many statements."""
    groups: list[list[Token]] = []
    current: list[Token] = []
    depth = 0
    for index, token in enumerate(tokens):
        text = token.text.upper()
        following = tokens[index + 1] if index + 1 < len(tokens) else None
        next_text = following.text.upper() if following is not None else ""

        alone_on_line = (index == 0 or tokens[index - 1].line < token.line) and (
            following is None or following.line > token.line
        )
        if text == "GO" and alone_on_line and depth == 0:
            if current:
                groups.append(current)
            current, depth = [], 0
            continue

        if token.token_type == TokenType.SEMICOLON and depth == 0:
            if current:
                groups.append(current)
            current = []
            continue

        if text == "BEGIN" and following is not None and next_text not in _NOT_A_BLOCK and following.token_type != TokenType.SEMICOLON:
            depth += 1
        elif text == "CASE":
            depth += 1
        elif text == "END" and next_text not in _NOT_A_CLOSER:
            depth = max(0, depth - 1)
        current.append(token)
    if current:
        groups.append(current)
    return groups


def _read(source: str, tokens: list[Token], dialect: str | None) -> Statement:
    start, end = tokens[0].start, tokens[-1].end + 1
    text = source[start:end]
    start_line = source.count("\n", 0, start) + 1
    end_line = source.count("\n", 0, end) + 1
    try:
        expression = sqlglot.parse_one(text, dialect=dialect)
    except Exception:
        expression = None
    return Statement(text, start_line, end_line, _verb(expression, tokens), expression, len(tokens))


def _verb(expression: exp.Expression | None, tokens: list[Token]) -> str:
    if expression is None:
        return "UNPARSED"
    if isinstance(expression, (exp.Select, exp.Union, exp.Subquery)):
        return "SELECT"
    if isinstance(expression, exp.Create):
        return f"CREATE {str(expression.args.get('kind') or '').upper()}".strip()
    if isinstance(expression, exp.Command):
        return str(expression.this).upper()
    names = {exp.Insert: "INSERT", exp.Update: "UPDATE", exp.Delete: "DELETE", exp.Merge: "MERGE", exp.Alter: "ALTER", exp.Drop: "DROP", exp.Grant: "GRANT"}
    return names.get(type(expression), type(expression).__name__.upper())


def _is_failure(statement: Statement) -> bool:
    """A statement this reading could not understand. A raw "Command" is a failure only for statements
    that ought to have parsed; SET, USE, PRINT, EXEC and the like are commands in every dialect."""
    if statement.expression is None:
        return True
    return isinstance(statement.expression, exp.Command) and statement.verb in {
        "CREATE", "ALTER", "SELECT", "INSERT", "UPDATE", "DELETE", "WITH", "MERGE", "DROP",
    }


def syntax_errors(source: str) -> int:
    """How many statements no dialect could read."""
    return sum(1 for statement in analyze(source).statements if _is_failure(statement))


# ---------------------------------------------------------------- what a statement defines and uses


@dataclass(frozen=True)
class Definition:
    kind: str  # table | view | type | function | procedure | trigger
    name: str
    node: exp.Expression  # the node that holds the name, so it is not also counted as a use


def definition_of(expression: exp.Expression | None) -> Definition | None:
    if not isinstance(expression, exp.Create):
        return None
    kind = str(expression.args.get("kind") or "").lower()
    this = expression.this
    if kind in ("table", "view", "type"):
        node = this.this if isinstance(this, exp.Schema) else this
        return Definition(kind, node.name.lower(), node) if isinstance(node, exp.Table) and node.name else None
    if kind in ("function", "procedure"):
        node = getattr(this, "this", None)
        return Definition(kind, node.name.lower(), node) if node is not None and node.name else None
    if kind == "trigger" and isinstance(this, exp.Identifier):
        return Definition(kind, this.name.lower(), this)
    return None


def references_of(statement: Statement) -> list[tuple[str, int]]:
    """(name, line) of each table or function the statement uses but does not define or alias."""
    expression = statement.expression
    if expression is None:
        return []
    defined = definition_of(expression)
    ctes = {cte.alias.lower() for cte in expression.find_all(exp.CTE)}

    found: list[tuple[str, int]] = []
    for table in expression.find_all(exp.Table):
        name = table.name.lower()
        if table is (defined.node if defined else None) or not name or (name in ctes and not table.db):
            continue
        if table.db.lower() in _SYSTEM_SCHEMAS or name.startswith(("pg_", "sqlite_")) or name == "dual":
            continue
        found.append((name, statement.line_of(table)))
    for call in expression.find_all(exp.Anonymous):  # functions sqlglot does not know: possibly user-defined
        name = call.name.lower()
        if name and not (defined and name == defined.name):
            found.append((name, statement.line_of(call)))
    return found


# ---------------------------------------------------------------- the summary


def parse(source: str) -> AstSummary:
    sql = analyze(source)
    lines = source.splitlines()

    classes: list[ClassInfo] = []
    functions: list[FunctionInfo] = []
    defined: set[str] = set()

    for statement in sql.statements:
        definition = definition_of(statement.expression)
        if definition is not None:
            defined.add(definition.name)
            if definition.kind in ("table", "view", "type"):
                classes.append(
                    ClassInfo(
                        name=definition.name,
                        line_start=statement.start_line,
                        line_end=statement.end_line,
                        has_docstring=_has_comment_above(lines, statement),
                        methods=[],
                        kind=definition.kind,
                    )
                )
            else:
                functions.append(_routine(statement, definition, lines))
        elif statement.verb in _QUERY_VERBS and statement.expression is not None:
            functions.append(_query(statement, lines))

    used: dict[str, int] = {}
    for statement in sql.statements:
        for name, line in references_of(statement):
            if name not in defined:
                used[name] = min(line, used.get(name, line))

    return AstSummary(
        total_lines=sql.total_lines,
        functions=functions,
        classes=classes,
        imports=[ImportRef(module=name, names=[name], kind="static", line=line) for name, line in sorted(used.items(), key=lambda item: item[1])],
        exports=sorted(defined),
    )


def _has_comment_above(lines: list[str], statement: Statement) -> bool:
    if statement.start_line < 2:
        return False
    above = lines[statement.start_line - 2].strip()
    return above.startswith(("--", "/*", "#")) or above.endswith("*/")


def _query(statement: Statement, lines: list[str]) -> FunctionInfo:
    expression = statement.expression
    table = expression.find(exp.Table)
    return FunctionInfo(
        name=f"{statement.verb} {table.name}" if table is not None and table.name else statement.verb,
        line_start=statement.start_line,
        line_end=statement.end_line,
        arg_count=0,
        has_docstring=_has_comment_above(lines, statement),
        complexity=_query_complexity(expression),
        max_nesting_depth=_query_nesting(expression),
        body_hash=_fingerprint(statement),
        kind=statement.verb.lower(),
    )


def _query_complexity(expression: exp.Expression) -> int:
    """1, plus each join, each extra SELECT (a subquery, CTE or UNION arm), each CASE branch and each AND/OR."""
    selects = len(list(expression.find_all(exp.Select)))
    top_is_select = isinstance(expression, (exp.Select, exp.Union, exp.Subquery))
    return (
        1
        + len(list(expression.find_all(exp.Join)))
        + max(0, selects - (1 if top_is_select else 0))
        + len(list(expression.find_all(exp.If)))
        + len(list(expression.find_all(exp.And, exp.Or)))
    )


def _query_nesting(expression: exp.Expression) -> int:
    """How deeply queries sit inside each other (a subquery in a DELETE counts too). A CTE body starts again at the top."""
    deepest = 0
    for select in expression.find_all(exp.Select):
        depth, node = 0, select.parent
        while node is not None and not isinstance(node, exp.CTE):
            depth += isinstance(node, (exp.Select, exp.Update, exp.Delete, exp.Merge))
            node = node.parent
        deepest = max(deepest, depth)
    return deepest


def _fingerprint(statement: Statement) -> str | None:
    if statement.token_count < _MIN_HASH_TOKENS or statement.expression is None:
        return None
    return hashlib.sha1(statement.expression.sql().encode()).hexdigest()[:16]


_BRANCH = re.compile(r"\b(?:IF|ELSIF|ELSEIF|WHILE|FOR|WHEN)\b", re.IGNORECASE)
_CLOSER = re.compile(r"\bEND\s+(?:IF|LOOP|WHILE|CASE|FOR)\b", re.IGNORECASE)
_OPENER = re.compile(r"\bEND\s+(IF|LOOP|WHILE|CASE|FOR)\b|\b(IF|WHILE|LOOP|FOR|CASE)\b", re.IGNORECASE)


def _routine(statement: Statement, definition: Definition, lines: list[str]) -> FunctionInfo:
    expression = statement.expression
    this = expression.this
    params = [clean(parameter.sql()) for parameter in getattr(this, "expressions", [])] if definition.kind != "trigger" else []
    returns_property = expression.find(exp.ReturnsProperty)
    # A body is often one string, so the branching in it is counted from its text. This is approximate.
    body = statement.text
    return FunctionInfo(
        name=definition.name,
        line_start=statement.start_line,
        line_end=statement.end_line,
        arg_count=len(params),
        has_docstring=_has_comment_above(lines, statement),
        complexity=1 + len(_BRANCH.findall(_CLOSER.sub(" ", body))),
        max_nesting_depth=_routine_nesting(body),
        params=params,
        returns=clean(returns_property.this.sql()) if returns_property is not None and returns_property.this is not None else None,
        body_hash=_fingerprint(statement),
        kind=definition.kind,
    )


def _routine_nesting(body: str) -> int:
    depth = deepest = 0
    for match in _OPENER.finditer(body):
        if match.group(1):  # END IF / END LOOP / ...
            depth = max(0, depth - 1)
        else:
            depth += 1
            deepest = max(deepest, depth)
    return deepest


def clean(text: str) -> str:
    return " ".join(text.split())


# ---------------------------------------------------------------- the prompt's description


def describe(summary: AstSummary) -> str:
    queries = [fn for fn in summary.functions if fn.kind in {verb.lower() for verb in _QUERY_VERBS}]
    routines = [fn for fn in summary.functions if fn not in queries]
    lines = [
        f"SQL file, {summary.total_lines} total lines: {len(queries)} query statement(s), "
        f"{len(routines)} routine(s), {len(summary.classes)} table/view/type definition(s)."
    ]
    for cls in summary.classes:
        lines.append(f"- {cls.kind} `{cls.name}` (lines {cls.line_start}-{cls.line_end})")
    for fn in routines:
        lines.append(
            f"- {fn.kind} `{fn.name}({', '.join(fn.params)})` (lines {fn.line_start}-{fn.line_end}): "
            f"branches={fn.complexity - 1}"
        )
    for fn in queries:
        lines.append(
            f"- statement `{fn.name}` (lines {fn.line_start}-{fn.line_end}): "
            f"complexity={fn.complexity}, subquery_depth={fn.max_nesting_depth}"
        )
    return "\n".join(lines)
