"""What a hosted copy needs: compression, sensible caching, and a secure cookie when asked for."""
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from server.app import create_app
from server.config import DEFAULT_STATIC, Settings


@pytest.fixture()
def hosted(tmp_path):
    app = create_app(Settings(database_path=str(tmp_path / "h.db"), cookie_secure=True))
    yield TestClient(app)
    app.state.db.close()


def test_secure_cookie_when_asked_for(hosted):
    r = hosted.post("/api/session")
    cookie = r.headers["set-cookie"].lower()
    assert "secure" in cookie and "httponly" in cookie and "samesite=strict" in cookie


def test_api_answers_are_not_given_long_cache_lives(hosted):
    assert "cache-control" not in hosted.get("/api/health").headers


@pytest.mark.skipif(not (Path(DEFAULT_STATIC) / "index.html").is_file(), reason="client is not built")
def test_built_game_is_compressed_and_cached(hosted):
    page = hosted.get("/")
    assert page.headers["cache-control"] == "no-cache"
    script = next(p for p in (Path(DEFAULT_STATIC) / "assets").glob("index-*.js"))
    r = hosted.get(f"/assets/{script.name}", headers={"Accept-Encoding": "gzip"})
    assert r.headers.get("content-encoding") == "gzip"
    assert "immutable" in r.headers["cache-control"]
    art = next((Path(DEFAULT_STATIC) / "art").glob("*.webp"))
    pic = hosted.get(f"/art/{art.name}", headers={"Accept-Encoding": "gzip"})
    assert "content-encoding" not in pic.headers        # already compressed: sent as it is
    assert pic.headers["cache-control"] == "public, max-age=86400"
