from pathlib import Path
from types import SimpleNamespace

import pytest

import app.pipeline as pipeline
from app.analysis.context import build_related_context
from app.analysis.findings import cycle_findings
from app.analysis.registry import checks_for, detect_language, parse
from app.analysis.relations import ParsedFile, build_graph
from app.analysis.sql_checks import check
from app.analysis.sql_parser import analyze, describe
from app.llm.schemas import Issue, ReviewResult
from app.pipeline import ProjectFile, review_code, review_project

SAMPLES = Path(__file__).resolve().parent.parent / "samples"


def by_name(items):
    return {item.name: item for item in items}


# ---------------------------------------------------------------- reading a file

SCRIPT = """\
-- Users and orders
CREATE TABLE users (id INT PRIMARY KEY, name TEXT);
CREATE TABLE public.Orders (id INT PRIMARY KEY, user_id INT REFERENCES users(id), total NUMERIC);
CREATE VIEW big AS SELECT id FROM public.orders WHERE total > 100;

-- Big spenders
SELECT o.id, u.name FROM orders o JOIN users u ON u.id = o.user_id WHERE o.total > 10 AND o.status = 'x' OR u.name = 'a';
UPDATE users SET active = 0 WHERE id IN (SELECT user_id FROM banned);

CREATE OR REPLACE FUNCTION add_one(i int) RETURNS int AS $$
BEGIN
  IF i > 0 THEN RETURN i + 1; END IF;
  RETURN 0;
END;
$$ LANGUAGE plpgsql;
SELECT add_one(1), my_helper(2) FROM events;
"""


@pytest.fixture(scope="module")
def summary():
    return parse(SCRIPT, "sql")


def test_tables_and_views_are_the_classes_named_without_schema_or_case(summary):
    assert [(c.name, c.kind) for c in summary.classes] == [("users", "table"), ("orders", "table"), ("big", "view")]
    assert summary.classes[1].line_start == 3


def test_routines_and_queries_are_the_functions_in_file_order(summary):
    assert [(f.name, f.kind) for f in summary.functions] == [
        ("SELECT orders", "select"), ("UPDATE users", "update"), ("add_one", "function"), ("SELECT events", "select"),
    ]


def test_a_routine_keeps_its_parameters_and_return_type(summary):
    add_one = by_name(summary.functions)["add_one"]

    assert (add_one.params, add_one.returns, add_one.arg_count) == (["i INT"], "INT", 1)


def test_a_dollar_quoted_body_with_semicolons_stays_one_statement(summary):
    add_one = by_name(summary.functions)["add_one"]

    assert (add_one.line_start, add_one.line_end) == (10, 15)


def test_exports_are_what_the_file_creates(summary):
    assert summary.exports == ["add_one", "big", "orders", "users"]


def test_imports_are_the_tables_and_functions_used_but_not_created_here(summary):
    imported = {ref.module: ref.line for ref in summary.imports}

    assert imported == {"banned": 8, "events": 16, "my_helper": 16}  # not users/orders/big: created in this file


def test_imports_are_never_relative_so_a_missing_table_is_not_reported_as_unresolved(summary):
    assert all(not ref.is_relative and ref.names == [ref.module] for ref in summary.imports)


def test_a_comment_directly_above_marks_a_statement_as_documented(summary):
    assert summary.classes[0].has_docstring is True  # "-- Users and orders"
    assert by_name(summary.functions)["SELECT orders"].has_docstring is True
    assert by_name(summary.functions)["UPDATE users"].has_docstring is False


def test_complexity_counts_joins_subqueries_case_branches_and_boolean_operators(summary):
    # 1 + JOIN + AND + OR
    assert by_name(summary.functions)["SELECT orders"].complexity == 4
    # 1 + the IN (SELECT ...) subquery
    assert by_name(summary.functions)["UPDATE users"].complexity == 2


def test_case_branches_and_union_arms_each_add_a_path():
    summary = parse("SELECT CASE WHEN a THEN 1 WHEN b THEN 2 ELSE 3 END FROM t UNION SELECT 1 FROM u;", "sql")

    assert summary.functions[0].complexity == 4  # 1 + two WHENs + the UNION arm


def test_nesting_counts_subqueries_inside_subqueries_and_a_cte_starts_again_at_the_top():
    nested = parse("SELECT a FROM t WHERE x IN (SELECT x FROM u WHERE y IN (SELECT y FROM v));", "sql")
    cte = parse("WITH c AS (SELECT 1 AS x) SELECT x FROM c;", "sql")

    assert nested.functions[0].max_nesting_depth == 2
    assert cte.functions[0].max_nesting_depth == 0


def test_a_routine_counts_the_branching_in_its_body(summary):
    add_one = by_name(summary.functions)["add_one"]

    assert (add_one.complexity, add_one.max_nesting_depth) == (2, 1)  # one IF


def test_long_identical_queries_share_a_fingerprint_and_short_ones_get_none():
    long_query = "SELECT a, b, c, d, e FROM t WHERE a > 1 AND b < 2 AND c = 3 AND d <> 4 AND e IS NOT NULL ORDER BY a;"
    first = parse(long_query, "sql").functions[0]
    again = parse("\n" + long_query.replace("  ", " "), "sql").functions[0]

    assert first.body_hash and first.body_hash == again.body_hash
    assert parse("SELECT 1;", "sql").functions[0].body_hash is None


# ---------------------------------------------------------------- dialects and splitting


def test_the_dialect_that_reads_every_statement_is_chosen():
    assert analyze("SELECT 1;").dialect is None  # plain SQL needs no dialect
    assert analyze("CREATE FUNCTION f() RETURNS int AS $$ SELECT 1 $$ LANGUAGE sql;").dialect == "postgres"


def test_tsql_batches_split_on_go_and_a_begin_end_body_is_one_statement():
    script = """\
CREATE PROCEDURE p @a INT AS
BEGIN
    SELECT 1;
    SELECT 2;
END
GO
SELECT 3
"""
    statements = analyze(script).statements

    assert [(s.start_line, s.end_line) for s in statements] == [(1, 5), (7, 7)]


def test_a_transaction_begin_is_not_a_block():
    statements = analyze("BEGIN;\nUPDATE a SET x = 1 WHERE id = 1;\nCOMMIT;\n").statements

    assert [s.start_line for s in statements] == [1, 2, 3]


def test_a_statement_nothing_can_read_is_kept_not_fatal():
    sql = analyze("SELECT FROM WHERE;\nSELECT 1;\n")

    assert sql.unparsed >= 1 and len(sql.statements) == 2
    assert [f.name for f in parse("SELECT FROM WHERE;\nSELECT 1;\n", "sql").functions] == ["SELECT"]


def test_empty_and_comment_only_files_give_an_empty_summary():
    for source in ("", "-- nothing here\n", "/* block */"):
        summary = parse(source, "sql")
        assert summary.functions == [] and summary.classes == [] and summary.imports == []


def test_an_unterminated_string_still_gives_a_summary():
    assert parse("SELECT 'oops;\n", "sql").total_lines == 1


def test_the_prompt_summary_describes_sql_in_sql_terms(summary):
    text = describe(summary)

    assert "3 query statement(s), 1 routine(s), 3 table/view/type definition(s)" in text
    assert "- table `users`" in text and "- function `add_one(i INT)`" in text and "statement `SELECT orders`" in text


# ---------------------------------------------------------------- checks


def lines(source, containing):
    return [issue.line for issue in check(source) if containing in issue.message]


def test_update_and_delete_without_where_are_flagged_and_with_where_are_not():
    source = "UPDATE a SET x = 1;\nDELETE FROM b;\nUPDATE a SET x = 1 WHERE id = 2;\nDELETE FROM b WHERE id = 1;\n"

    assert lines(source, "without a WHERE") == [1, 2]


def test_select_star_is_flagged_but_count_star_and_exists_are_not():
    source = "SELECT * FROM a;\nSELECT COUNT(*) FROM a;\nSELECT x FROM a WHERE EXISTS (SELECT * FROM b);\nSELECT a.* FROM a;\n"

    assert lines(source, "SELECT *") == [1, 4]


def test_a_join_with_no_condition_and_no_where_is_a_cartesian_product():
    source = "SELECT a.x FROM a, b;\nSELECT a.x FROM a JOIN b;\n"

    assert lines(source, "Cartesian") == [1, 2]


def test_joins_with_a_condition_a_where_a_cross_keyword_or_lateral_are_fine():
    source = (
        "SELECT a.x FROM a JOIN b ON a.id = b.id;\n"
        "SELECT a.x FROM a JOIN b USING (id);\n"
        "SELECT a.x FROM a, b WHERE a.id = b.id;\n"
        "SELECT a.x FROM a CROSS JOIN b;\n"
    )

    assert lines(source, "Cartesian") == []


def test_comparing_with_null_is_an_error_and_is_null_is_fine():
    found = check("SELECT 1 FROM t WHERE a = NULL AND b <> NULL;\nSELECT 1 FROM t WHERE a IS NULL;\n")

    assert [(i.severity, i.line) for i in found if "NULL" in i.message and "never" in i.message] == [("error", 1), ("error", 1)]


def test_not_in_a_subquery_is_flagged_but_not_in_a_list_is_not():
    source = "SELECT 1 FROM t WHERE x NOT IN (SELECT y FROM u);\nSELECT 1 FROM t WHERE x NOT IN (1, 2);\n"

    assert lines(source, "NOT IN") == [1]


def test_a_leading_wildcard_like_is_flagged_but_a_prefix_is_not():
    source = "SELECT 1 FROM t WHERE n LIKE '%abc';\nSELECT 1 FROM t WHERE n LIKE 'abc%';\n"

    assert lines(source, "wildcard") == [1]


def test_insert_without_a_column_list_is_flagged_but_with_one_is_not():
    source = "INSERT INTO t VALUES (1, 'a');\nINSERT INTO t (id, n) VALUES (1, 'a');\nINSERT INTO t DEFAULT VALUES;\n"

    assert lines(source, "column list") == [1]


def test_limit_without_order_by_is_flagged_but_not_for_a_plain_aggregate_or_with_order():
    source = "SELECT a FROM t LIMIT 5;\nSELECT COUNT(*) FROM t LIMIT 1;\nSELECT a FROM t ORDER BY a LIMIT 5;\n"

    assert lines(source, "LIMIT without ORDER BY") == [1]


def test_a_table_with_no_primary_key_is_flagged_unless_temporary_or_built_from_a_query():
    source = (
        "CREATE TABLE loose (id INT);\n"
        "CREATE TABLE col_pk (id INT PRIMARY KEY);\n"
        "CREATE TABLE tbl_pk (id INT, PRIMARY KEY (id));\n"
        "CREATE TEMPORARY TABLE tmp (id INT);\n"
        "CREATE TABLE copy AS SELECT 1 AS id;\n"
    )

    assert lines(source, "no primary key") == [1]


def test_string_built_sql_that_is_executed_is_an_injection_error_in_several_dialects():
    tsql = "EXEC('SELECT * FROM t WHERE x = ' + @x)\n"
    plpgsql = "CREATE FUNCTION f(s text) RETURNS void AS $$ BEGIN EXECUTE 'SELECT ' || s; END; $$ LANGUAGE plpgsql;"
    safe = "EXEC sp_executesql @sql, N'@x int', @x = 1\n"

    assert lines(tsql, "SQL injection") == [1]
    assert lines(plpgsql, "SQL injection") == [1]
    assert lines(safe, "SQL injection") == []


def test_granting_everything_or_granting_to_public_is_flagged():
    source = "GRANT ALL ON t TO app;\nGRANT SELECT ON t TO PUBLIC;\nGRANT SELECT ON t TO reader;\n"

    assert lines(source, "grants") == [1, 2]


def test_findings_point_at_the_line_inside_a_multi_line_statement_where_they_can():
    source = "SELECT a.x\nFROM a\nJOIN b ON a.id = b.id\nWHERE a.n = NULL;\n"

    assert lines(source, "never") == [4]


def test_checks_never_raise_on_unreadable_input():
    assert check("SELECT FROM WHERE;\n'unterminated") == []
    assert check("SELECT FROM WHERE;\nDELETE FROM t;\n") != []  # a bad statement does not hide the others
    assert check("") == []


def test_the_sample_file_reports_each_seeded_pattern_on_its_line():
    found = {(i.line, i.message.split(" ")[0]) for i in check((SAMPLES / "sample.sql").read_text())}

    assert {(26, "UPDATE"), (29, "`SELECT"), (32, "Comparing"), (35, "NOT"), (38, "INSERT"), (41, "SQL")} <= found


# ---------------------------------------------------------------- linking files by name


def parsed(path, source):
    return ParsedFile(path, "sql", parse(source, "sql"))


def edges(graph):
    return {(e.source, e.target, tuple(e.names)) for e in graph.edges}


def test_a_file_that_uses_a_table_is_related_to_the_file_that_creates_it():
    graph = build_graph([
        parsed("schema.sql", "CREATE TABLE users (id INT PRIMARY KEY);"),
        parsed("report.sql", "SELECT id FROM users;"),
    ])

    assert edges(graph) == {("report.sql", "schema.sql", ("users",))}


def test_matching_ignores_case_and_schema():
    graph = build_graph([
        parsed("schema.sql", "CREATE TABLE Public.Users (id INT PRIMARY KEY);"),
        parsed("report.sql", "SELECT id FROM app.USERS;"),
    ])

    assert edges(graph) == {("report.sql", "schema.sql", ("users",))}


def test_a_function_call_links_to_the_file_that_creates_the_function():
    graph = build_graph([
        parsed("fn.sql", "CREATE FUNCTION slugify(t text) RETURNS text AS $$ SELECT lower(t) $$ LANGUAGE sql;"),
        parsed("use.sql", "SELECT slugify(name) FROM t;"),
    ])

    assert ("use.sql", "fn.sql", ("slugify",)) in edges(graph)


def test_an_alter_in_a_later_migration_links_back_to_the_create():
    graph = build_graph([
        parsed("001.sql", "CREATE TABLE t (id INT PRIMARY KEY);"),
        parsed("002.sql", "ALTER TABLE t ADD COLUMN n TEXT;"),
    ])

    assert edges(graph) == {("002.sql", "001.sql", ("t",))}


def test_what_a_file_creates_itself_or_a_cte_or_a_system_table_is_not_a_relation():
    graph = build_graph([
        parsed("a.sql", "CREATE TABLE t (id INT PRIMARY KEY);\nSELECT id FROM t;\n"),
        parsed("b.sql", "WITH t AS (SELECT 1 AS id) SELECT id FROM t;\nSELECT * FROM information_schema.tables;\nSELECT 1 FROM pg_class;\n"),
    ])

    assert graph.edges == []


def test_with_several_definitions_the_closest_file_wins():
    graph = build_graph([
        parsed("app/migrations/001.sql", "CREATE TABLE t (id INT PRIMARY KEY);"),
        parsed("other/schema.sql", "CREATE TABLE t (id INT PRIMARY KEY);"),
        parsed("app/queries.sql", "SELECT id FROM t;"),
    ])

    assert edges(graph) == {("app/queries.sql", "app/migrations/001.sql", ("t",))}


def test_a_table_nobody_uploaded_adds_no_edge_and_no_unresolved_warning():
    graph = build_graph([parsed("q.sql", "SELECT id FROM somewhere_else;")])

    assert graph.edges == [] and graph.unresolved == {}


def test_files_that_use_each_others_objects_are_reported_as_a_dependency_not_a_circular_import():
    graph = build_graph([
        parsed("a.sql", "CREATE TABLE a (id INT PRIMARY KEY);\nSELECT 1 FROM b;"),
        parsed("b.sql", "CREATE TABLE b (id INT PRIMARY KEY);\nSELECT 1 FROM a;"),
    ])

    (finding,) = cycle_findings(graph)

    assert graph.cycles == [["a.sql", "b.sql"]]
    assert "Circular import" not in finding.message and "each use objects the other creates" in finding.message


def test_the_sample_project_links_queries_and_migrations_to_the_schema():
    root = SAMPLES / "sql_project"
    files = [parsed(str(p.relative_to(root)), p.read_text()) for p in sorted(root.rglob("*.sql"))]

    found = {(source, target): set(names) for source, target, names in edges(build_graph(files))}

    assert found == {
        ("migrations/002_add_status.sql", "schema.sql"): {"orders", "users"},
        ("queries.sql", "schema.sql"): {"big_orders", "orders", "users"},
    }


def test_a_related_file_shows_the_create_statement_so_columns_can_be_checked():
    schema_source = "CREATE TABLE users (\n  id INT PRIMARY KEY,\n  name TEXT\n);\n"
    query_source = "SELECT full_name FROM users;\n"
    files = [parsed("schema.sql", schema_source), parsed("q.sql", query_source)]
    graph = build_graph(files)

    context = build_related_context(
        "q.sql", graph, {f.path: f for f in files}, {"schema.sql": schema_source, "q.sql": query_source},
        max_chars=5000, max_files=5,
    )

    assert "CREATE TABLE users" in context.text
    assert "  name TEXT" in context.text  # the definition's source, not only its name


# ---------------------------------------------------------------- registry


def test_sql_is_registered_by_extension_with_checks():
    assert detect_language("db/schema.SQL") == "sql"
    assert checks_for("sql") is check and checks_for("python") is None


# ---------------------------------------------------------------- in the review pipeline


class FakeClient:
    def __init__(self, issues):
        self.calls = []
        self._issues = issues
        self.chat = SimpleNamespace(completions=SimpleNamespace(create=self._create))

    def _create(self, **kwargs):
        self.calls.append(kwargs)
        return ReviewResult(issues=list(self._issues), summary="ok")


def model_issue(line, category="logic", message="model finding", severity="warning"):
    return Issue(line=line, category=category, severity=severity, message=message, suggestion=None)


@pytest.fixture
def client(monkeypatch):
    def install(issues=()):
        fake = FakeClient(issues)
        monkeypatch.setattr(pipeline, "get_client", lambda: fake)
        return fake

    return install


DELETE_ALL = "SELECT 1;\nDELETE FROM sessions;\nSELECT 2;\n"


def test_static_findings_are_in_the_result_and_the_model_is_told_about_them(client):
    fake = client([model_issue(3, message="something else")])

    result = review_code(DELETE_ALL, "sql")

    assert [(i.line, i.severity.value) for i in result.issues] == [(2, "warning"), (3, "warning")]
    assert "without a WHERE" in result.issues[0].message
    prompt = fake.calls[0]["messages"][1]["content"]
    assert "Already reported by the static checks" in prompt and "line 2: DELETE without a WHERE" in prompt


def test_a_model_finding_on_the_same_line_and_kind_as_a_static_one_is_dropped(client):
    client([model_issue(2, category="logic", message="the DELETE has no WHERE")])

    result = review_code(DELETE_ALL, "sql")

    assert len(result.issues) == 1 and "without a WHERE" in result.issues[0].message


def test_the_model_cap_does_not_cut_static_findings(client, monkeypatch):
    monkeypatch.setattr(pipeline, "MAX_ISSUES_PER_FILE", 1)
    client([model_issue(1, message="a"), model_issue(3, message="b"), model_issue(3, category="style", message="c")])

    result = review_code(DELETE_ALL, "sql")

    assert any("without a WHERE" in i.message for i in result.issues)


def test_a_language_without_static_checks_is_unchanged(client):
    fake = client()

    review_code("x = 1\n", "python")

    assert "Already reported" not in fake.calls[0]["messages"][1]["content"]


def test_a_crashing_check_never_fails_the_review(client, monkeypatch):
    client()
    monkeypatch.setattr(pipeline, "checks_for", lambda language: (lambda source: 1 / 0))

    assert review_code(DELETE_ALL, "sql").issues == []


def test_static_lines_stay_inside_the_file(client, monkeypatch):
    from app.analysis.static_checks import StaticIssue

    client()
    monkeypatch.setattr(pipeline, "checks_for", lambda language: (lambda source: [StaticIssue(99, "logic", "info", "m")]))

    assert [i.line for i in review_code("SELECT 1;\n", "sql").issues] == [1]


def test_when_the_model_fails_the_automatic_findings_are_still_returned_with_a_note(monkeypatch):
    def broken():
        raise RuntimeError("invalid JSON from the model")

    monkeypatch.setattr(pipeline, "get_client", lambda: SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=lambda **k: broken()))))

    (review,) = review_project([ProjectFile("q.sql", DELETE_ALL)]).files

    assert review.status == "ok" and "only the automatic checks" in review.summary
    assert [i.line for i in review.issues] == [2]


def test_when_the_model_fails_and_there_are_no_automatic_findings_the_file_is_an_error(monkeypatch):
    def broken(**kwargs):
        raise RuntimeError("invalid JSON from the model")

    monkeypatch.setattr(pipeline, "get_client", lambda: SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=broken))))

    for path, source in (("q.sql", "SELECT 1;\n"), ("a.py", "x = 1\n")):
        (review,) = review_project([ProjectFile(path, source)]).files
        assert review.status == "error", path


def test_the_prompt_describes_a_sql_file_in_sql_terms(client):
    fake = client()

    review_code("CREATE TABLE t (id INT PRIMARY KEY);\nSELECT id FROM t;\n", "sql")

    prompt = fake.calls[0]["messages"][1]["content"]
    assert "SQL file, 2 total lines" in prompt and "- table `t`" in prompt


def test_a_project_review_relates_the_query_file_to_the_schema_and_flags_both(client):
    fake = client()
    files = [
        ProjectFile("schema.sql", "CREATE TABLE users (id INT PRIMARY KEY, name TEXT);\n"),
        ProjectFile("q.sql", "SELECT full_name FROM users;\nDELETE FROM users;\n"),
    ]

    result = review_project(files)

    q = next(f for f in result.files if f.path == "q.sql")
    assert [(r.path, r.direction) for r in q.related] == [("schema.sql", "imports")]
    assert any("without a WHERE" in i.message for i in q.issues)
    q_prompt = next(c for c in fake.calls if "full_name" in c["messages"][1]["content"])["messages"][1]["content"]
    assert "CREATE TABLE users" in q_prompt
