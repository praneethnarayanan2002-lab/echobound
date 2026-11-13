"""ECHOBOUND API. The server owns story state; the client never computes scores."""
from __future__ import annotations

from pathlib import Path
from typing import Optional
from urllib.parse import urlparse

from fastapi import Cookie, Depends, FastAPI, Request, Response
from starlette.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from .config import Settings
from .service import ApiError, RunService
from .storage.db import Database
from .story.models import ChoiceRequest, CreateRunRequest, JourneyView, PreferencesRequest, RunView

COOKIE = "echobound_session"
UNSAFE = {"POST", "PATCH", "PUT", "DELETE"}


def create_app(settings: Optional[Settings] = None) -> FastAPI:
    settings = settings or Settings.from_env()
    db = Database(settings.database_path)
    service = RunService(db)

    app = FastAPI(title="ECHOBOUND", version="0.2.0")
    app.state.settings = settings
    app.state.db = db
    app.state.service = service

    @app.middleware("http")
    async def same_origin_guard(request: Request, call_next):
        # Browsers send Origin on cross-site writes. Anything that is not our own host is refused.
        if request.method in UNSAFE:
            origin = request.headers.get("origin")
            if origin:
                same_host = urlparse(origin).netloc == request.headers.get("host", "")
                if not same_host and origin.rstrip("/") not in settings.allowed_origins:
                    return JSONResponse({"error": "cross_origin", "message": "Cross-origin requests are not allowed."}, status_code=403)
        return await call_next(request)

    # Code, styles and data are compressed (pictures, audio and video already are, and are skipped).
    app.add_middleware(GZipMiddleware, minimum_size=1024)

    @app.middleware("http")
    async def cache_headers(request: Request, call_next):
        # The built code has a content hash in every file name, so it can be kept for a year. Art,
        # audio and video change rarely: a day. The page itself is always checked, so a new
        # release is picked up at once.
        response = await call_next(request)
        path = request.url.path
        if request.method in ("GET", "HEAD") and response.status_code in (200, 206, 304) and "cache-control" not in response.headers:
            if path.startswith("/assets/"):
                response.headers["cache-control"] = "public, max-age=31536000, immutable"
            elif path.startswith(("/art/", "/video/", "/audio/")):
                response.headers["cache-control"] = "public, max-age=86400"
            elif not path.startswith("/api/"):
                response.headers["cache-control"] = "no-cache"
        return response

    @app.exception_handler(ApiError)
    async def api_error_handler(_: Request, exc: ApiError):
        body: dict = {"error": exc.code, "message": exc.message}
        if exc.view is not None:
            body["view"] = exc.view.model_dump(mode="json")
        return JSONResponse(body, status_code=exc.status)

    def session_id(token: Optional[str] = Cookie(default=None, alias=COOKIE)) -> str:
        sid = service.session_from_token(token)
        if sid is None:
            raise ApiError(401, "no_session", "Start a session first.")
        return sid

    @app.get("/api/health")
    def health() -> dict:
        return {"status": "ok", "ai": settings.use_ai}

    @app.post("/api/session")
    def start_session(response: Response, token: Optional[str] = Cookie(default=None, alias=COOKIE)) -> dict:
        """Anonymous guest session. Reuses a valid cookie; otherwise issues a new one."""
        existing = service.session_from_token(token)
        if existing:
            latest = service.latest_run(existing)
            return {"ok": True, "resumed": True, "latestRunId": latest.runId if latest else None}
        _, new_token = service.create_session()
        response.set_cookie(COOKIE, new_token, httponly=True, samesite="strict", secure=settings.cookie_secure,
                            max_age=60 * 60 * 24 * 30, path="/")
        return {"ok": True, "resumed": False, "latestRunId": None}

    @app.post("/api/runs", response_model=RunView)
    def create_run(req: CreateRunRequest, sid: str = Depends(session_id)) -> RunView:
        return service.create_run(sid, req)

    @app.get("/api/runs/{run_id}", response_model=RunView)
    def get_run(run_id: str, sid: str = Depends(session_id)) -> RunView:
        return service.get_run(sid, run_id)

    @app.post("/api/runs/{run_id}/choices", response_model=RunView)
    def choose(run_id: str, req: ChoiceRequest, sid: str = Depends(session_id)) -> RunView:
        return service.choose(sid, run_id, req)

    @app.get("/api/runs/{run_id}/scenes/{version}")
    def scene(run_id: str, version: int, sid: str = Depends(session_id)) -> dict:
        return service.scene_at(sid, run_id, version)

    @app.patch("/api/runs/{run_id}/preferences", response_model=RunView)
    def preferences(run_id: str, req: PreferencesRequest, sid: str = Depends(session_id)) -> RunView:
        return service.set_preferences(sid, run_id, req)

    @app.get("/api/runs/{run_id}/journey", response_model=JourneyView)
    def journey(run_id: str, sid: str = Depends(session_id)) -> JourneyView:
        return service.journey(sid, run_id)

    # One-origin serving: if the client has been built, serve it from here as well.
    static = Path(settings.static_dir)
    if (static / "index.html").is_file():
        app.mount("/", StaticFiles(directory=static, html=True), name="client")

    return app

