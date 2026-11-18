"""POST /review/estimate (FE-04F): a heuristic, backend-driven estimate of how long an audit will
take, replacing the frontend's previous hardcoded "1–2 min" / "under 1 min" strings. Covers both
the pure heuristic function and the endpoint contract."""

from fastapi.testclient import TestClient

from app.analysis.estimate import estimate_label, estimate_seconds
from main import app

client = TestClient(app)


# ---------------------------------------------------------------- estimate_seconds / estimate_label


def test_more_files_and_bytes_increase_the_estimate():
    small = estimate_seconds(file_count=1, total_bytes=1024, language_count=1, document_count=0)
    large = estimate_seconds(file_count=10, total_bytes=200 * 1024, language_count=1, document_count=0)
    assert large > small


def test_extra_languages_and_documents_add_time():
    base = estimate_seconds(file_count=3, total_bytes=10_000, language_count=1, document_count=0)
    more_languages = estimate_seconds(file_count=3, total_bytes=10_000, language_count=3, document_count=0)
    more_documents = estimate_seconds(file_count=3, total_bytes=10_000, language_count=1, document_count=2)
    assert more_languages > base
    assert more_documents > base


def test_estimate_is_never_below_the_floor_even_for_empty_input():
    assert estimate_seconds(file_count=0, total_bytes=0, language_count=0, document_count=0) >= 5


def test_estimate_is_capped_for_very_large_input():
    huge = estimate_seconds(file_count=10, total_bytes=1024 * 1024, language_count=20, document_count=20)
    assert huge <= 600


def test_label_matches_the_design_copy_at_small_and_larger_sizes():
    assert estimate_label(30) == "under 1 min"
    assert estimate_label(90) == "1–2 min"
    assert estimate_label(240) == "2–5 min"
    assert estimate_label(600) == "~10 min"


# ---------------------------------------------------------------- POST /review/estimate


def test_estimate_endpoint_returns_seconds_and_label_for_files():
    response = client.post(
        "/review/estimate",
        json={"file_count": 3, "total_bytes": 50_000, "languages": ["python", "typescript"], "document_ids": []},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["seconds"] > 0
    assert isinstance(body["label"], str) and body["label"]


def test_estimate_endpoint_defaults_to_no_input():
    response = client.post("/review/estimate", json={})
    assert response.status_code == 200
    body = response.json()
    assert body["seconds"] == estimate_seconds(file_count=0, total_bytes=0, language_count=0, document_count=0)


def test_estimate_endpoint_counts_reference_documents():
    without_docs = client.post(
        "/review/estimate", json={"file_count": 1, "total_bytes": 500, "languages": ["python"]}
    ).json()
    with_docs = client.post(
        "/review/estimate",
        json={"file_count": 1, "total_bytes": 500, "languages": ["python"], "document_ids": ["d1", "d2"]},
    ).json()
    assert with_docs["seconds"] > without_docs["seconds"]


def test_estimate_endpoint_does_not_require_authentication():
    # No Authorization/X-Device-Id header: the estimate counts document ids, it never fetches their
    # content, so it needs no sign-in and must not be gated like a real review.
    response = client.post("/review/estimate", json={"file_count": 1, "total_bytes": 10})
    assert response.status_code == 200
