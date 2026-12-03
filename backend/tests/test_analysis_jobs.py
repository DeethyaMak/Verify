"""BE-ANALYSIS-01 (job status and progress) and BE-ANALYSIS-02 (cancellation).

The model is a stand-in that can be paused mid-call, and jobs run only when a test says so, so every state can be
observed without sleeping and hoping.
"""

import threading
import time
from concurrent.futures import Executor, Future
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

import app.auth as auth
import app.db.repository as repository
import app.db.store as db_store
import app.db.usage as usage_db
import app.jobs.runner as runner
from app.jobs.job import Job
from app.jobs.store import JobStore, get_job_store
from app.llm.schemas import Issue, ReviewResult
from fake_supabase import FakeSupabase
from main import app

USER_A = "00000000-0000-0000-0000-00000000000a"
USER_B = "00000000-0000-0000-0000-00000000000b"
TOKENS = {"token-a": USER_A, "token-b": USER_B}
WAIT = 5  # seconds; only reached when something is broken


class ManualExecutor(Executor):
    """Holds submitted jobs until the test runs them."""

    def __init__(self):
        self.waiting: list[tuple[Future, object]] = []
        self.threads: list[threading.Thread] = []

    def submit(self, fn, /, *args, **kwargs):
        future = Future()
        self.waiting.append((future, fn))
        return future

    def start_next(self) -> threading.Thread:
        future, fn = self.waiting.pop(0)

        def work():
            if future.set_running_or_notify_cancel():
                fn()
                future.set_result(None)

        thread = threading.Thread(target=work, daemon=True)
        thread.start()
        self.threads.append(thread)
        return thread

    def run_next(self) -> None:
        finish(self.start_next())


def finish(thread: threading.Thread) -> None:
    thread.join(WAIT)
    assert not thread.is_alive(), "the job did not finish"


class Model:
    """Stands in for one file's review. `pause()` holds calls until `release()`."""

    def __init__(self):
        self.calls: list[str] = []
        self.called = threading.Semaphore(0)
        self._gate = threading.Semaphore(0)
        self._paused = False

    def pause(self):
        self._paused = True

    def release(self, calls: int = 1):
        for _ in range(calls):
            self._gate.release()

    def wait_for_call(self):
        assert self.called.acquire(timeout=WAIT), "the model was never called"

    def __call__(self, source, language, path=None, summary=None, related=None, context=None):
        self.calls.append(path)
        self.called.release()
        if self._paused:
            assert self._gate.acquire(timeout=WAIT), "a paused model call was never released"
        if "BOOM" in source:
            raise RuntimeError("secret internal detail")
        if "RATE" in source:
            raise LimitHit()
        return ReviewResult(
            issues=[Issue(line=1, category="logic", severity="warning", message=f"found in {path}", suggestion=None)],
            summary=f"reviewed {path}",
        )


class LimitHit(Exception):
    pass


@pytest.fixture
def model(monkeypatch):
    stand_in = Model()
    monkeypatch.setattr("app.pipeline._review_one", stand_in)
    monkeypatch.setattr("app.pipeline.ENABLE_PROJECT_PASS", False)
    monkeypatch.setattr("app.pipeline.REVIEW_WORKERS", 1)  # one file at a time, so progress can be stepped through
    monkeypatch.setattr(
        "app.pipeline.refusal_reason",
        lambda exc: "The model's daily limit is used up." if isinstance(exc, LimitHit) else None,
    )
    return stand_in


@pytest.fixture
def database(monkeypatch):
    """Sign-in and saving, both against the in-memory database."""
    db = FakeSupabase()
    db.auth = SimpleNamespace(get_user=lambda token: SimpleNamespace(user=SimpleNamespace(id=TOKENS[token])))
    monkeypatch.setattr(auth, "get_supabase", lambda: db)
    monkeypatch.setattr(repository, "get_supabase", lambda: db)
    monkeypatch.setattr(db_store, "get_supabase", lambda: db)
    monkeypatch.setattr(repository, "SAVE_ANALYSES", True)
    return db


@pytest.fixture
def usage(monkeypatch):
    """Guest review counts by device."""
    counts: dict[str, int] = {}

    def record(device_id, count=None):
        counts[device_id] = counts.get(device_id, 0) + 1

    monkeypatch.setattr(usage_db, "get_usage_count", lambda device_id: counts.get(device_id, 0))
    monkeypatch.setattr(usage_db, "record_usage", record)
    monkeypatch.setattr(auth, "GUEST_REVIEW_LIMIT", 10)
    return counts


@pytest.fixture
def executor():
    return ManualExecutor()


@pytest.fixture
def jobs(executor, model, database, usage):
    store = JobStore(executor, ttl_seconds=3600, max_active_per_owner=5, max_pending=20, max_stored=200)
    app.dependency_overrides[get_job_store] = lambda: store
    yield store
    app.dependency_overrides.pop(get_job_store, None)
    model.release(50)  # let anything still paused end
    for thread in executor.threads:
        thread.join(WAIT)


@pytest.fixture
def client(jobs):
    return TestClient(app)


GUEST = {"X-Device-Id": "device-one"}
OTHER_GUEST = {"X-Device-Id": "device-two"}
AS_A = {"Authorization": "Bearer token-a"}
AS_B = {"Authorization": "Bearer token-b"}


def uploads(*files):
    return [("files", (name, content.encode(), "text/plain")) for name, content in files]


def start(client, headers=GUEST, files=(("a.py", "x = 1\n"),), **data):
    response = client.post("/analysis-jobs", files=uploads(*files), data=data, headers=headers)
    assert response.status_code == 202, response.text
    return response.json()


def status(client, job_id, headers=GUEST):
    response = client.get(f"/analysis-jobs/{job_id}", headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


def cancel(client, job_id, headers=GUEST):
    return client.post(f"/analysis-jobs/{job_id}/cancel", headers=headers)


def result(client, job_id, headers=GUEST):
    return client.get(f"/analysis-jobs/{job_id}/result", headers=headers)


def stages(body):
    return {stage["id"]: stage["status"] for stage in body["stages"]}


def stage(body, stage_id):
    return next(item for item in body["stages"] if item["id"] == stage_id)


STAGE_IDS = ["parsing", "relationships", "file_review", "project_review", "saving"]
THREE_FILES = (("a.py", "x = 1\ny = 2\n"), ("b.py", "z = 3\n"), ("c.py", "a = 1\nb = 2\nc = 3\n"))


# ---------------------------------------------------------------- status and progress (BE-ANALYSIS-01)


def test_each_stage_has_a_description_of_what_it_does(client, executor, model):
    queued = start(client, files=(("a.py", "x = 1\n"), ("b.py", "y = 2\n")))

    assert stage(queued, "parsing")["description"] == "Reading and indexing the uploaded files"
    assert stage(queued, "relationships")["description"] == "Mapping imports and cross-file relationships"
    assert stage(queued, "file_review")["description"] == "Reviewing each file for issues"
    assert stage(queued, "project_review")["description"] == "Checking for project-wide issues across files"
    assert stage(queued, "saving")["description"] == "Saving the results to your history"


def test_an_analysis_goes_from_queued_to_running_to_completed(client, executor, model):
    queued = start(client, files=(("a.py", "x = 1\n"), ("b.py", "y = 2\n")))

    assert queued["status"] == "queued"
    assert queued["progressPercent"] == 0
    assert [item["id"] for item in queued["stages"]] == STAGE_IDS
    assert set(stages(queued).values()) == {"pending"}
    assert queued["estimatedRemainingSeconds"] > 0
    assert "startedAt" not in queued and "finishedAt" not in queued
    assert status(client, queued["analysisId"]) == queued  # nothing moves until a worker picks it up

    model.pause()
    thread = executor.start_next()
    model.wait_for_call()
    running = status(client, queued["analysisId"])

    assert running["status"] == "running"
    assert running["startedAt"] and "finishedAt" not in running
    assert stages(running) == {
        "parsing": "completed",
        "relationships": "completed",
        "file_review": "running",
        "project_review": "pending",
        "saving": "pending",
    }
    assert stage(running, "parsing")["durationMs"] >= 0
    assert "durationMs" not in stage(running, "file_review")
    assert running["progressPercent"] == 10
    assert result(client, queued["analysisId"]).json()["code"] == "analysis_not_ready"

    model.release(2)
    finish(thread)
    done = status(client, queued["analysisId"])

    assert done["status"] == "completed"
    assert done["progressPercent"] == 100
    assert stages(done) == {
        "parsing": "completed",
        "relationships": "completed",
        "file_review": "completed",
        "project_review": "completed",
        "saving": "skipped",  # a guest's analysis is not saved
    }
    for stage_id in STAGE_IDS[:4]:
        finished = stage(done, stage_id)
        assert finished["durationMs"] >= 0 and finished["startedAt"] and finished["completedAt"]
    assert "completedAt" not in stage(done, "saving") and "durationMs" not in stage(done, "saving")
    assert done["finishedAt"] and done["saved"] is False
    assert "estimatedRemainingSeconds" not in done and "error" not in done


def test_a_completed_analysis_returns_the_same_result_shape_as_the_review_route(client, executor):
    job = start(client, files=(("a.py", "x = 1\n"), ("b.py", "y = 2\n")))
    executor.run_next()

    response = result(client, job["analysisId"])

    assert response.status_code == 200
    assert response.headers["cache-control"] == "private, no-store"
    body = response.json()
    assert [(item["path"], item["status"]) for item in body["files"]] == [("a.py", "ok"), ("b.py", "ok")]
    assert body["project"]["stats"]["total_issues"] == 2
    assert body["analysis_id"] is None  # not saved
    sync = client.post("/review/project", files=uploads(("a.py", "x = 1\n"), ("b.py", "y = 2\n"))).json()
    assert body == sync


def test_progress_rises_with_each_file_and_stays_between_0_and_100(client, executor, model):
    model.pause()
    job = start(client, files=THREE_FILES)
    seen = [job["progressPercent"]]
    metrics = []
    thread = executor.start_next()
    for _ in THREE_FILES:
        model.wait_for_call()
        body = status(client, job["analysisId"])
        seen.append(body["progressPercent"])
        metrics.append(body["metrics"])
        model.release()
    finish(thread)
    done = status(client, job["analysisId"])
    seen.append(done["progressPercent"])

    assert seen == [0, 10, 35, 60, 100]
    assert metrics[0] == {"filesIndexed": 3, "totalFiles": 3, "linesInspected": 0}
    assert metrics[2]["linesInspected"] == 3  # the first two files: 2 lines and 1
    assert done["metrics"] == {"filesIndexed": 3, "totalFiles": 3, "linesInspected": 6}


def test_the_response_uses_the_documented_names_and_marks_responses_private(client, executor):
    response = client.post("/analysis-jobs", files=uploads(("a.py", "x = 1\n")), headers=GUEST)
    body = response.json()

    assert set(body) == {"analysisId", "status", "progressPercent", "stages", "metrics", "estimatedRemainingSeconds"}
    assert set(body["stages"][0]) == {"id", "name", "status"}
    assert response.headers["cache-control"] == "private, no-store"
    assert client.get(f"/analysis-jobs/{body['analysisId']}", headers=GUEST).headers["cache-control"] == "private, no-store"


def test_the_remaining_time_is_left_out_once_the_estimate_has_passed(client, executor, model, jobs):
    model.pause()
    job = start(client)
    thread = executor.start_next()
    model.wait_for_call()
    assert status(client, job["analysisId"])["estimatedRemainingSeconds"] > 0

    jobs._jobs[job["analysisId"]].estimated_seconds = 0

    assert "estimatedRemainingSeconds" not in status(client, job["analysisId"])
    model.release()
    finish(thread)


def test_a_pasted_snippet_skips_the_steps_that_need_several_files(client, executor):
    response = client.post("/analysis-jobs/snippet", json={"source": "x = 1\n", "language": "python"}, headers=GUEST)
    assert response.status_code == 202
    job_id = response.json()["analysisId"]
    executor.run_next()

    done = status(client, job_id)

    assert done["status"] == "completed" and done["progressPercent"] == 100
    assert stages(done) == {
        "parsing": "completed",
        "relationships": "skipped",
        "file_review": "completed",
        "project_review": "skipped",
        "saving": "skipped",
    }
    body = result(client, job_id).json()
    assert [item["path"] for item in body["files"]] == ["Pasted snippet"]
    assert body["graph"] is None and body["project"] is None


@pytest.mark.parametrize(
    "request_args, saved_kind",
    [
        ({"url": "/analysis-jobs", "files": uploads(("a.py", "x = 1\n"))}, "files"),
        ({"url": "/analysis-jobs/snippet", "json": {"source": "x = 1\n", "language": "python"}}, "snippet"),
    ],
)
def test_a_signed_in_users_analysis_is_saved_under_the_same_id(client, executor, database, request_args, saved_kind):
    job_id = client.post(**request_args, headers=AS_A).json()["analysisId"]
    executor.run_next()

    done = status(client, job_id, AS_A)

    assert done["saved"] is True and stages(done)["saving"] == "completed"
    assert result(client, job_id, AS_A).json()["analysis_id"] == job_id
    assert [(row["id"], row["source_kind"], row["user_id"]) for row in database.tables["analyses"]] == [
        (job_id, saved_kind, USER_A)
    ]
    saved = client.get(f"/analyses/{job_id}", headers=AS_A)  # the ordinary history route
    assert saved.status_code == 200


def test_a_save_that_fails_still_completes_and_says_it_was_not_saved(client, executor, monkeypatch):
    monkeypatch.setattr(repository, "save_project_analysis", lambda *args, **kwargs: None)
    job = start(client, headers=AS_A)
    executor.run_next()

    done = status(client, job["analysisId"], AS_A)

    assert done["status"] == "completed" and done["saved"] is False and done["progressPercent"] == 100
    assert stages(done)["saving"] == "failed"
    assert result(client, job["analysisId"], AS_A).json()["analysis_id"] is None


def test_when_no_file_can_be_reviewed_the_analysis_fails_with_a_code(client, executor, database, usage):
    job = start(client, files=(("a.py", "BOOM\n"), ("notes.txt", "hello")))
    executor.run_next()

    failed = status(client, job["analysisId"])

    assert failed["status"] == "failed"
    assert failed["error"]["code"] == "no_files_reviewed"
    assert failed["error"]["message"] == "None of the files could be reviewed."
    assert [item["path"] for item in failed["error"]["files"]] == ["a.py", "notes.txt"]
    assert "secret internal detail" not in str(failed)
    assert stages(failed) == {
        "parsing": "completed",
        "relationships": "completed",
        "file_review": "failed",  # not the project check, which then had nothing to check
        "project_review": "skipped",
        "saving": "skipped",
    }
    assert failed["progressPercent"] < 100
    assert result(client, job["analysisId"]).json()["code"] == "analysis_failed"
    assert not database.tables.get("analyses") and usage == {}


def test_a_model_rate_limit_has_its_own_code(client, executor):
    job = start(client, files=(("a.py", "RATE\n"),))
    executor.run_next()

    error = status(client, job["analysisId"])["error"]

    assert error["code"] == "model_rate_limited"
    assert error["message"] == "The model's daily limit is used up."


def test_one_failed_file_does_not_fail_the_analysis(client, executor):
    job = start(client, files=(("a.py", "x = 1\n"), ("b.py", "BOOM\n")))
    executor.run_next()

    assert status(client, job["analysisId"])["status"] == "completed"
    assert [item["status"] for item in result(client, job["analysisId"]).json()["files"]] == ["ok", "error"]


def test_an_unexpected_error_fails_the_analysis_without_leaking_details(client, executor, monkeypatch, usage):
    def broken(*args, **kwargs):
        raise RuntimeError("secret internal detail")

    monkeypatch.setattr("app.pipeline.compute_stats", broken)
    job = start(client)
    executor.run_next()

    failed = status(client, job["analysisId"])

    assert failed["status"] == "failed"
    assert failed["error"] == {"code": "internal_error", "message": "The analysis failed. Please try again."}
    assert stages(failed)["project_review"] == "failed"
    assert usage == {}


def test_jobs_run_on_real_worker_threads(model, database, usage):
    store = JobStore()
    app.dependency_overrides[get_job_store] = lambda: store
    try:
        client = TestClient(app)
        job = start(client)
        deadline = time.monotonic() + WAIT
        while status(client, job["analysisId"])["status"] != "completed":
            assert time.monotonic() < deadline, "the job did not complete"
            time.sleep(0.01)
    finally:
        app.dependency_overrides.pop(get_job_store, None)
        store.shutdown()


# ---------------------------------------------------------------- refusing to start


@pytest.mark.parametrize(
    "request_args, code",
    [
        ({"url": "/analysis-jobs/snippet", "json": {"source": "x", "language": "cobol"}}, 400),
        ({"url": "/analysis-jobs/snippet", "json": {"source": "x" * (200 * 1024 + 1), "language": "python"}}, 413),
        ({"url": "/analysis-jobs", "files": uploads(*[(f"{n}.py", "x") for n in range(11)])}, 400),
        ({"url": "/analysis-jobs", "files": uploads(("a.py", "x")), "data": {"context": "not json"}}, 400),
        ({"url": "/analysis-jobs", "files": uploads(("a.py", "x")), "data": {"document_ids": "abc"}}, 401),
    ],
)
def test_bad_requests_are_refused_before_a_job_exists(client, executor, request_args, code):
    assert client.post(**request_args, headers=GUEST).status_code == code
    assert executor.waiting == []


@pytest.mark.parametrize("headers", [{}, {"X-Device-Id": "not a valid id!"}])
def test_a_guest_needs_a_device_id_to_start(client, executor, headers):
    response = client.post("/analysis-jobs", files=uploads(("a.py", "x")), headers=headers)

    assert response.status_code == 400
    assert response.json()["code"] == "device_id_required"
    assert executor.waiting == []


def test_an_invalid_token_is_refused_rather_than_treated_as_a_guest(client, database):
    def reject(token):
        raise RuntimeError("expired")

    database.auth.get_user = reject

    assert client.post("/analysis-jobs", files=uploads(("a.py", "x")), headers={**GUEST, **AS_A}).status_code == 401


def test_a_guest_over_the_limit_cannot_start(client, usage):
    usage["device-one"] = 10

    response = client.post("/analysis-jobs", files=uploads(("a.py", "x")), headers=GUEST)

    assert response.status_code == 403
    assert response.json()["code"] == "guest_limit_reached"


def test_reviews_still_running_count_against_the_guest_limit(client, executor, usage):
    usage["device-one"] = 9
    first = start(client)

    second = client.post("/analysis-jobs", files=uploads(("a.py", "x")), headers=GUEST)

    assert second.status_code == 403
    executor.run_next()
    assert usage["device-one"] == 10 and status(client, first["analysisId"])["status"] == "completed"
    assert client.post("/analysis-jobs", files=uploads(("a.py", "x")), headers=GUEST).status_code == 403


def test_a_completed_guest_analysis_counts_once_and_a_signed_in_one_never(client, executor, usage):
    start(client)
    start(client, headers={**GUEST, **AS_A})
    executor.run_next()
    executor.run_next()

    assert usage == {"device-one": 1}


def test_a_failed_analysis_gives_the_guest_their_review_back(client, executor, usage):
    usage["device-one"] = 9
    start(client, files=(("a.py", "BOOM\n"),))
    executor.run_next()

    assert usage["device-one"] == 9
    start(client)  # and it can be used


def test_each_owner_can_only_run_so_many_at_once(client, executor, jobs):
    jobs.max_active_per_owner = 1
    first = start(client)

    blocked = client.post("/analysis-jobs", files=uploads(("a.py", "x")), headers=GUEST)

    assert blocked.status_code == 429 and blocked.json()["code"] == "too_many_active_analyses"
    start(client, headers=OTHER_GUEST)  # someone else is unaffected
    cancel(client, first["analysisId"])
    start(client)


def test_a_cancelled_analysis_still_waiting_on_the_model_keeps_its_worker(client, executor, model, jobs):
    jobs.max_pending = 1
    model.pause()
    job = start(client)
    thread = executor.start_next()
    model.wait_for_call()
    cancel(client, job["analysisId"])

    busy = client.post("/analysis-jobs", files=uploads(("a.py", "x")), headers=OTHER_GUEST)

    assert busy.status_code == 503 and busy.json()["code"] == "server_busy"
    model.release()
    finish(thread)
    start(client, headers=OTHER_GUEST)


# ---------------------------------------------------------------- cancellation (BE-ANALYSIS-02)


def test_a_queued_analysis_can_be_cancelled_and_never_runs(client, executor, model, usage, jobs):
    jobs.max_pending = 1
    job = start(client)

    response = cancel(client, job["analysisId"])

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "cancelled" and body["progressPercent"] == 0
    assert set(stages(body).values()) == {"skipped"}
    assert body["finishedAt"] and "estimatedRemainingSeconds" not in body and "error" not in body
    executor.run_next()
    assert model.calls == [] and usage == {}
    assert status(client, job["analysisId"]) == body
    start(client)  # its place in the queue was freed


def test_cancelling_a_running_analysis_stops_further_model_calls_and_saves_nothing(client, executor, model, database):
    model.pause()
    job = start(client, headers=AS_A, files=THREE_FILES)
    thread = executor.start_next()
    model.wait_for_call()

    response = cancel(client, job["analysisId"], AS_A)

    assert response.status_code == 200
    cancelled = response.json()
    assert cancelled["status"] == "cancelled"  # at once, while the first model call is still out
    assert stages(cancelled) == {
        "parsing": "completed",
        "relationships": "completed",
        "file_review": "cancelled",
        "project_review": "skipped",
        "saving": "skipped",
    }
    assert cancelled["progressPercent"] == 10

    model.release()  # the answer arrives late
    finish(thread)

    assert model.calls == ["a.py"]  # b.py and c.py were never sent
    assert status(client, job["analysisId"], AS_A) == cancelled  # the late answer changed nothing
    assert not database.tables.get("analyses")
    refused = result(client, job["analysisId"], AS_A)
    assert refused.status_code == 409 and refused.json()["code"] == "analysis_cancelled"


def test_cancelling_during_the_last_file_saves_nothing(client, executor, model, database):
    model.pause()
    job = start(client, headers=AS_A)
    thread = executor.start_next()
    model.wait_for_call()
    cancel(client, job["analysisId"], AS_A)
    model.release()
    finish(thread)

    assert status(client, job["analysisId"], AS_A)["status"] == "cancelled"
    assert not database.tables.get("analyses")


def test_cancelling_just_before_saving_saves_nothing(client, executor, database, monkeypatch):
    """The review has finished but saving has not begun: the last moment a cancellation can win."""
    job = start(client, headers=AS_A)
    original = Job.begin_commit

    def cancel_then_commit(self, *, will_save):
        assert cancel(client, job["analysisId"], AS_A).status_code == 200
        return original(self, will_save=will_save)

    monkeypatch.setattr(Job, "begin_commit", cancel_then_commit)
    executor.run_next()

    assert status(client, job["analysisId"], AS_A)["status"] == "cancelled"
    assert not database.tables.get("analyses")


def test_it_is_too_late_to_cancel_once_saving_has_begun(client, executor, database, monkeypatch):
    saving, carry_on = threading.Event(), threading.Event()
    real_save = repository.save_project_analysis

    def slow_save(*args, **kwargs):
        saving.set()
        assert carry_on.wait(WAIT)
        return real_save(*args, **kwargs)

    monkeypatch.setattr(repository, "save_project_analysis", slow_save)
    job = start(client, headers=AS_A)
    thread = executor.start_next()
    assert saving.wait(WAIT)

    response = cancel(client, job["analysisId"], AS_A)

    assert response.status_code == 409 and response.json()["code"] == "analysis_finishing"
    assert stages(status(client, job["analysisId"], AS_A))["saving"] == "running"
    carry_on.set()
    finish(thread)
    assert status(client, job["analysisId"], AS_A)["status"] == "completed"
    assert [row["id"] for row in database.tables["analyses"]] == [job["analysisId"]]


@pytest.mark.parametrize("source, final", [("x = 1\n", "completed"), ("BOOM\n", "failed")])
def test_a_finished_analysis_cannot_be_cancelled(client, executor, source, final):
    job = start(client, files=(("a.py", source),))
    executor.run_next()
    before = status(client, job["analysisId"])

    response = cancel(client, job["analysisId"])

    assert response.status_code == 409
    assert response.json()["code"] == "analysis_not_cancellable"
    assert status(client, job["analysisId"]) == before and before["status"] == final


def test_cancelling_twice_is_safe_and_changes_nothing(client, executor, model, usage):
    model.pause()
    job = start(client)
    thread = executor.start_next()
    model.wait_for_call()

    first = cancel(client, job["analysisId"])
    second = cancel(client, job["analysisId"])
    model.release()
    finish(thread)
    third = cancel(client, job["analysisId"])

    assert [first.status_code, second.status_code, third.status_code] == [200, 200, 200]
    assert first.json() == second.json() == third.json()
    assert usage == {"device-one": 1}  # the model had been asked, so it counts, and only once


def test_cancelling_many_times_at_once_cancels_once(client, executor, model, usage, jobs):
    model.pause()
    job = start(client)
    thread = executor.start_next()
    model.wait_for_call()
    live = jobs._jobs[job["analysisId"]]

    callers = [threading.Thread(target=runner.cancel_job, args=(live,)) for _ in range(20)]
    for caller in callers:
        caller.start()
    for caller in callers:
        finish(caller)
    model.release()
    finish(thread)

    assert live.status == "cancelled" and usage == {"device-one": 1}


@pytest.mark.parametrize(
    "owner, intruder",
    [
        (AS_A, AS_B),  # another account
        (AS_A, {}),  # nobody
        (AS_A, GUEST),  # a guest
        ({**AS_A, **GUEST}, GUEST),  # signed out, on the same device the user used
        (GUEST, OTHER_GUEST),  # another guest
        (GUEST, {}),
        (GUEST, AS_B),  # a signed-in user on another device
    ],
)
def test_nobody_else_can_see_or_cancel_an_analysis(client, executor, owner, intruder):
    job = start(client, headers=owner)

    for response in (
        client.get(f"/analysis-jobs/{job['analysisId']}", headers=intruder),
        result(client, job["analysisId"], intruder),
        cancel(client, job["analysisId"], intruder),
    ):
        assert response.status_code == 404
        assert response.json() == {"detail": "Analysis not found."}  # the same as an id that does not exist

    assert status(client, job["analysisId"], owner)["status"] == "queued"
    executor.run_next()
    assert result(client, job["analysisId"], intruder).status_code == 404


def test_a_guest_who_signs_in_can_still_cancel_their_analysis(client):
    job = start(client)

    assert cancel(client, job["analysisId"], {**GUEST, **AS_A}).status_code == 200


def test_an_unknown_analysis_is_not_found(client):
    for response in (client.get("/analysis-jobs/nope", headers=GUEST), cancel(client, "nope")):
        assert response.status_code == 404


# ---------------------------------------------------------------- keeping finished jobs


def test_a_finished_analysis_is_forgotten_after_its_time_is_up(client, executor, jobs):
    job = start(client)
    executor.run_next()
    jobs.ttl_seconds = 0

    assert client.get(f"/analysis-jobs/{job['analysisId']}", headers=GUEST).status_code == 404


def test_an_unfinished_analysis_is_never_forgotten(client, jobs):
    job = start(client)
    jobs.ttl_seconds = 0
    jobs.max_stored = 1

    assert status(client, job["analysisId"])["status"] == "queued"


def test_only_so_many_finished_analyses_are_kept(client, executor, jobs):
    jobs.max_stored = 2
    ids = []
    for _ in range(3):
        ids.append(start(client)["analysisId"])
        executor.run_next()

    codes = [client.get(f"/analysis-jobs/{job_id}", headers=GUEST).status_code for job_id in ids]

    assert codes == [404, 200, 200]  # the oldest went first, and reading does not remove any more
    assert codes == [client.get(f"/analysis-jobs/{job_id}", headers=GUEST).status_code for job_id in ids]
