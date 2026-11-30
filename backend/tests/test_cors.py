"""The deployed frontend calls the backend from another address, so the browser first asks (a preflight request)
whether it may send each header. A header missing from `allow_headers` blocks the whole request. The browser
tests cannot catch that: their request interception answers preflights itself."""

import pytest
from fastapi.testclient import TestClient

from app.config import CORS_ORIGINS
from main import app

client = TestClient(app)


def preflight(headers: str, origin: str = CORS_ORIGINS[0], method: str = "POST"):
    return client.options(
        "/review/project",
        headers={"Origin": origin, "Access-Control-Request-Method": method, "Access-Control-Request-Headers": headers},
    )


@pytest.mark.parametrize(
    "headers",
    [
        "x-device-id",  # a guest's review
        "authorization",  # a signed-in request
        "content-type",
        "authorization,content-type,x-device-id",
    ],
)
def test_the_frontend_may_send_its_headers(headers):
    response = preflight(headers)

    assert response.status_code == 200, response.text
    assert response.headers["access-control-allow-origin"] == CORS_ORIGINS[0]


def test_another_site_is_not_allowed():
    response = preflight("x-device-id", origin="https://elsewhere.example")

    assert response.status_code == 400
    assert "access-control-allow-origin" not in response.headers
