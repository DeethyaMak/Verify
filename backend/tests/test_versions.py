import pytest
from fastapi.testclient import TestClient

import app.auth as auth
from app.db import diffing, store, versions
from app.db.errors import Conflict
from main import app
from tests.fake_supabase import FakeSupabase

ME, OTHER = "11111111-1111-1111-1111-111111111111", "22222222-2222-2222-2222-222222222222"
GOOD = {"Authorization": "Bearer good"}
STRANGER = {"Authorization": "Bearer stranger"}


@pytest.fixture
def db(monkeypatch):
    fake = FakeSupabase()
    monkeypatch.setattr(store, "get_supabase", lambda: fake)
    return fake


@pytest.fixture
def client(db, monkeypatch):
    monkeypatch.setattr(auth, "verify_token", lambda token: {"good": ME, "stranger": OTHER}.get(token))
    return TestClient(app)


def upload(*files):
    return [("files", (name, content, "text/plain")) for name, content in files]


def make_project(client, name="Auth Service"):
    response = client.post("/projects", json={"name": name}, headers=GOOD)
    assert response.status_code == 201, response.text
    return response.json()["id"]


def save(client, project_id, *files):
    response = client.put(f"/projects/{project_id}/files", files=upload(*files), headers=GOOD)
    assert response.status_code == 200, response.text
    return response.json()


def tree(client, project_id, headers=GOOD):
    response = client.get(f"/projects/{project_id}/versions", headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


def paths(client, project_id):
    detail = client.get(f"/projects/{project_id}", headers=GOOD).json()
    return sorted(f["path"] for f in detail["files"])


# ---------------------------------------------------------------- diffing (pure)


def test_changes_between_reports_added_modified_and_deleted_files():
    before = {"keep.py": "a\n", "edit.py": "one\ntwo\n", "gone.py": "x\ny\n"}
    after = {"keep.py": "a\n", "edit.py": "one\nTWO\nthree\n", "new.py": "n\n"}

    assert diffing.changes_between(before, after) == [
        {"path": "edit.py", "status": "modified", "added": 2, "removed": 1},
        {"path": "gone.py", "status": "deleted", "added": 0, "removed": 2},
        {"path": "new.py", "status": "added", "added": 1, "removed": 0},
    ]


def test_a_removed_line_that_looks_like_a_diff_header_is_still_counted():
    # `--- x` is a legal SQL comment; counting must not mistake it for a diff header.
    assert diffing.count_changes("--- x\nselect 1;\n", "select 1;\n") == (0, 1)


def test_no_changes_means_an_empty_list_and_an_empty_diff():
    assert diffing.changes_between({"a.py": "x"}, {"a.py": "x"}) == []
    assert diffing.unified_diff("x\n", "x\n", "a.py") == ""


def test_a_unified_diff_names_the_file_and_marks_the_lines():
    diff = diffing.unified_diff("a\nb\n", "a\nc\n", "src/x.py")

    assert "--- a/src/x.py" in diff and "+++ b/src/x.py" in diff
    assert "-b" in diff.splitlines() and "+c" in diff.splitlines()


def test_a_new_file_diffs_against_nothing():
    diff = diffing.unified_diff(None, "a\n", "x.py")

    assert "--- /dev/null" in diff and "+a" in diff.splitlines()


@pytest.mark.parametrize(
    "changes,expected",
    [
        ([], "No changes"),
        ([{"path": "a.py", "status": "added"}], "Added a.py"),
        ([{"path": "a.py", "status": "modified"}, {"path": "b.py", "status": "modified"}], "Updated a.py, b.py"),
        ([{"path": "a.py", "status": "deleted"}], "Deleted a.py"),
        (
            [{"path": f"{n}.py", "status": "added"} for n in range(4)] + [{"path": "z.py", "status": "modified"}],
            "Added 4 files, updated 1 file",
        ),
    ],
)
def test_a_message_names_small_changes_and_counts_big_ones(changes, expected):
    assert diffing.describe_changes(changes) == expected


# ---------------------------------------------------------------- the tree


def test_the_routes_need_a_signed_in_user(client):
    assert client.get("/projects/x/versions").status_code == 401
    assert client.post("/projects/x/checkout", json={"version_id": "y"}).status_code == 401


def test_a_new_project_has_no_versions(client):
    project_id = make_project(client)

    assert tree(client, project_id) == {"head_id": None, "versions": []}


def test_saving_files_creates_the_first_version_and_makes_it_head(client):
    project_id = make_project(client)
    save(client, project_id, ("a.py", b"x = 1\n"), ("b.py", b"y = 2\n"))

    result = tree(client, project_id)

    assert len(result["versions"]) == 1
    root = result["versions"][0]
    assert result["head_id"] == root["id"] and root["is_head"] is True
    assert (root["parent_id"], root["source"], root["message"]) == (None, "upload", "Added a.py, b.py")
    assert (root["file_count"], root["files_changed"], root["added"], root["removed"]) == (2, 2, 2, 0)
    assert client.get(f"/projects/{project_id}", headers=GOOD).json()["head_version_id"] == root["id"]


def test_each_change_is_a_child_of_the_previous_head(client):
    project_id = make_project(client)
    save(client, project_id, ("a.py", b"x = 1\n"))
    save(client, project_id, ("a.py", b"x = 2\n"), ("b.py", b"y = 1\n"))

    first, second = tree(client, project_id)["versions"]

    assert second["parent_id"] == first["id"]
    assert [first["is_head"], second["is_head"]] == [False, True]
    assert (second["files_changed"], second["added"], second["removed"]) == (2, 2, 1)
    assert second["message"] == "Added 1 file, updated 1 file"


def test_saving_the_same_text_again_creates_no_version(client):
    project_id = make_project(client)
    save(client, project_id, ("a.py", b"x = 1\n"))
    save(client, project_id, ("a.py", b"x = 1\n"))

    assert len(tree(client, project_id)["versions"]) == 1


def test_deleting_a_file_creates_a_version_without_it(client):
    project_id = make_project(client)
    save(client, project_id, ("a.py", b"x = 1\n"), ("b.py", b"y = 2\n"))

    assert client.delete(f"/projects/{project_id}/file", params={"path": "a.py"}, headers=GOOD).status_code == 204

    _, latest = tree(client, project_id)["versions"]
    assert (latest["source"], latest["message"], latest["file_count"]) == ("manual", "Deleted a.py", 1)
    assert paths(client, project_id) == ["b.py"]


def test_unchanged_files_are_not_stored_twice(client, db):
    project_id = make_project(client)
    save(client, project_id, ("a.py", b"x = 1\n"), ("b.py", b"y = 2\n"))
    save(client, project_id, ("a.py", b"x = 2\n"))

    stored = {blob["content"] for blob in db.tables["file_blobs"]}
    assert stored == {"x = 1\n", "y = 2\n", "x = 2\n"}
    # Only the changed file travelled with the second commit.
    second_call = [params for name, params in db.rpc_calls if name == "commit_version"][1]
    assert [blob["content"] for blob in second_call["p_blobs"]] == ["x = 2\n"]


def test_a_project_that_has_files_but_no_version_gets_all_of_them_stored(client, db):
    """Projects created before versions existed: the first save must send every file's blob."""
    project_id = make_project(client)
    db.seed(
        "project_files",
        {"id": "f1", "project_id": project_id, "path": "old.py", "language": "python", "content": "old = 1\n", "content_hash": "h"},
    )

    save(client, project_id, ("new.py", b"new = 1\n"))

    (root,) = tree(client, project_id)["versions"]
    assert root["file_count"] == 2
    assert {blob["content"] for blob in db.tables["file_blobs"]} == {"old = 1\n", "new = 1\n"}


# ---------------------------------------------------------------- reading a version


def test_a_versions_detail_lists_its_files_with_how_they_changed(client):
    project_id = make_project(client)
    save(client, project_id, ("a.py", b"x = 1\n"), ("b.py", b"y = 2\n"))
    save(client, project_id, ("a.py", b"x = 2\n"))
    _, second = tree(client, project_id)["versions"]

    detail = client.get(f"/projects/{project_id}/versions/{second['id']}", headers=GOOD).json()

    assert {f["path"]: (f["status"], f["size"]) for f in detail["files"]} == {
        "a.py": ("modified", 6),
        "b.py": ("unchanged", 6),
    }


def test_a_deleted_file_is_listed_without_a_size(client):
    project_id = make_project(client)
    save(client, project_id, ("a.py", b"x = 1\n"), ("b.py", b"y = 2\n"))
    client.delete(f"/projects/{project_id}/file", params={"path": "a.py"}, headers=GOOD)
    _, latest = tree(client, project_id)["versions"]

    detail = client.get(f"/projects/{project_id}/versions/{latest['id']}", headers=GOOD).json()

    gone = next(f for f in detail["files"] if f["path"] == "a.py")
    assert (gone["status"], gone["size"], gone["removed"]) == ("deleted", None, 1)


def test_a_versions_file_is_its_text_at_that_time(client):
    project_id = make_project(client)
    save(client, project_id, ("a.py", b"x = 1\n"))
    save(client, project_id, ("a.py", b"x = 2\n"))
    first, second = tree(client, project_id)["versions"]

    def text(version):
        response = client.get(f"/projects/{project_id}/versions/{version['id']}/file", params={"path": "a.py"}, headers=GOOD)
        return response.json()

    assert text(first) == {"path": "a.py", "language": "python", "content": "x = 1\n"}
    assert text(second)["content"] == "x = 2\n"


def test_a_versions_diff_is_against_its_parent(client):
    project_id = make_project(client)
    save(client, project_id, ("a.py", b"x = 1\n"))
    save(client, project_id, ("a.py", b"x = 2\n"))
    first, second = tree(client, project_id)["versions"]

    def diff(version):
        return client.get(f"/projects/{project_id}/versions/{version['id']}/diff", params={"path": "a.py"}, headers=GOOD).json()

    assert diff(first)["status"] == "added" and "+x = 1" in diff(first)["diff"].splitlines()
    latest = diff(second)
    assert latest["status"] == "modified"
    assert "-x = 1" in latest["diff"].splitlines() and "+x = 2" in latest["diff"].splitlines()


def test_a_file_the_version_does_not_have_is_not_found(client):
    project_id = make_project(client)
    save(client, project_id, ("a.py", b"x = 1\n"))
    (root,) = tree(client, project_id)["versions"]

    for route in ("file", "diff"):
        response = client.get(f"/projects/{project_id}/versions/{root['id']}/{route}", params={"path": "nope.py"}, headers=GOOD)
        assert response.status_code == 404


# ---------------------------------------------------------------- restoring


def test_restoring_a_version_puts_its_files_back_and_moves_head(client):
    project_id = make_project(client)
    save(client, project_id, ("a.py", b"x = 1\n"))
    save(client, project_id, ("a.py", b"x = 2\n"), ("b.py", b"y = 1\n"))
    first, _ = tree(client, project_id)["versions"]

    response = client.post(f"/projects/{project_id}/checkout", json={"version_id": first["id"]}, headers=GOOD)

    assert response.status_code == 200
    assert response.json()["head_version_id"] == first["id"]
    assert [f["path"] for f in response.json()["files"]] == ["a.py"]
    text = client.get(f"/projects/{project_id}/file", params={"path": "a.py"}, headers=GOOD).json()["content"]
    assert text == "x = 1\n"
    # Nothing is deleted: the later version is still in the tree.
    assert len(tree(client, project_id)["versions"]) == 2


def test_a_change_after_a_restore_starts_a_branch(client):
    project_id = make_project(client)
    save(client, project_id, ("a.py", b"x = 1\n"))
    save(client, project_id, ("a.py", b"x = 2\n"))
    first, second = tree(client, project_id)["versions"]
    client.post(f"/projects/{project_id}/checkout", json={"version_id": first["id"]}, headers=GOOD)

    save(client, project_id, ("a.py", b"x = 3\n"))

    result = tree(client, project_id)["versions"]
    branch = result[-1]
    assert branch["parent_id"] == first["id"] and branch["is_head"] is True
    assert {v["parent_id"] for v in result if v["id"] != first["id"]} == {first["id"]}  # two children of v1
    assert second["id"] in {v["id"] for v in result}


def test_restoring_the_version_that_is_already_head_changes_nothing(client):
    project_id = make_project(client)
    save(client, project_id, ("a.py", b"x = 1\n"))
    (root,) = tree(client, project_id)["versions"]

    response = client.post(f"/projects/{project_id}/checkout", json={"version_id": root["id"]}, headers=GOOD)

    assert response.status_code == 200 and len(tree(client, project_id)["versions"]) == 1


def test_a_restored_files_language_is_detected_again(client):
    project_id = make_project(client)
    save(client, project_id, ("a.py", b"x = 1\n"), ("notes.xyz", b"hello\n"))
    (root,) = tree(client, project_id)["versions"]
    client.delete(f"/projects/{project_id}/file", params={"path": "a.py"}, headers=GOOD)

    detail = client.post(f"/projects/{project_id}/checkout", json={"version_id": root["id"]}, headers=GOOD).json()

    assert {f["path"]: f["language"] for f in detail["files"]} == {"a.py": "python", "notes.xyz": None}


# ---------------------------------------------------------------- ownership and conflicts


def test_another_users_project_and_versions_look_like_they_do_not_exist(client):
    project_id = make_project(client)
    save(client, project_id, ("a.py", b"x = 1\n"))
    (root,) = tree(client, project_id)["versions"]

    for response in (
        client.get(f"/projects/{project_id}/versions", headers=STRANGER),
        client.get(f"/projects/{project_id}/versions/{root['id']}", headers=STRANGER),
        client.get(f"/projects/{project_id}/versions/{root['id']}/file", params={"path": "a.py"}, headers=STRANGER),
        client.post(f"/projects/{project_id}/checkout", json={"version_id": root["id"]}, headers=STRANGER),
    ):
        assert response.status_code == 404


def test_a_version_of_another_project_is_not_found(client):
    one, two = make_project(client, "One"), make_project(client, "Two")
    save(client, one, ("a.py", b"x = 1\n"))
    (root,) = tree(client, one)["versions"]

    assert client.get(f"/projects/{two}/versions/{root['id']}", headers=GOOD).status_code == 404
    assert client.post(f"/projects/{two}/checkout", json={"version_id": root["id"]}, headers=GOOD).status_code == 404


def test_malformed_ids_are_not_found(client):
    project_id = make_project(client)

    assert client.get(f"/projects/{project_id}/versions/not-a-uuid", headers=GOOD).status_code == 404
    assert client.post(f"/projects/{project_id}/checkout", json={"version_id": "nope"}, headers=GOOD).status_code == 404


def test_committing_on_a_stale_head_is_a_conflict_and_changes_nothing(client, db):
    project_id = make_project(client)
    save(client, project_id, ("a.py", b"x = 1\n"))
    (root,) = tree(client, project_id)["versions"]
    save(client, project_id, ("a.py", b"x = 2\n"))  # another tab moves head on

    with pytest.raises(Conflict):
        versions.commit(ME, project_id, root["id"], {"a.py": "x = 2\n"}, {"a.py": "x = 9\n"}, source="upload")

    assert len(tree(client, project_id)["versions"]) == 2
    assert db.tables["project_files"][0]["content"] == "x = 2\n"


def test_deleting_a_project_deletes_its_versions(client, db):
    project_id = make_project(client)
    save(client, project_id, ("a.py", b"x = 1\n"))

    assert client.delete(f"/projects/{project_id}", headers=GOOD).status_code == 204

    assert db.tables["project_versions"] == []


def test_the_project_limits_still_apply_and_a_refused_save_creates_no_version(client, monkeypatch):
    import app.db.projects as projects_store

    monkeypatch.setattr(projects_store, "MAX_PROJECT_FILES", 1)
    project_id = make_project(client)
    save(client, project_id, ("a.py", b"x = 1\n"))

    response = client.put(f"/projects/{project_id}/files", files=upload(("b.py", b"y = 1\n")), headers=GOOD)

    assert response.status_code == 400
    assert len(tree(client, project_id)["versions"]) == 1


# ---------------------------------------------------------------- analyses on versions


def test_the_tree_shows_the_latest_analysis_of_each_version(client, db):
    project_id = make_project(client)
    save(client, project_id, ("a.py", b"x = 1\n"))
    save(client, project_id, ("a.py", b"x = 2\n"))
    first, second = tree(client, project_id)["versions"]
    db.seed(
        "analyses",
        {"id": "an-1", "user_id": ME, "project_id": project_id, "version_id": first["id"], "stats": {"total_issues": 5}, "created_at": "2026-02-01T00:00:00+00:00"},
        {"id": "an-2", "user_id": ME, "project_id": project_id, "version_id": first["id"], "stats": {"total_issues": 4}, "created_at": "2026-02-02T00:00:00+00:00"},
        {"id": "an-3", "user_id": ME, "project_id": project_id, "version_id": None, "stats": {"total_issues": 9}, "created_at": "2026-02-03T00:00:00+00:00"},
    )

    versions_now = tree(client, project_id)["versions"]

    assert (versions_now[0]["analysis"]["id"], versions_now[0]["analysis"]["total_issues"]) == ("an-2", 4)
    assert versions_now[1]["analysis"] is None
    assert second["id"] == versions_now[1]["id"]
