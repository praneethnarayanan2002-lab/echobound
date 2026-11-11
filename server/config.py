"""Server configuration from the environment. Secrets never reach the client."""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

from dotenv import load_dotenv

load_dotenv()


def _flag(name: str, default: bool = False) -> bool:
    return os.getenv(name, str(default)).strip().lower() in ("1", "true", "yes", "on")


# Saves live beside the project, not wherever the server happened to be launched from.
DEFAULT_DB = str(Path(__file__).resolve().parent.parent / "echobound.db")
# The built client. When it exists the API serves it too, so the game runs from one origin.
DEFAULT_STATIC = str(Path(__file__).resolve().parent.parent / "client" / "dist")
# The Vite dev client is a different origin from the API it proxies to.
DEV_ORIGINS = ("http://localhost:5173", "http://127.0.0.1:5173")


@dataclass
class Settings:
    database_path: str = DEFAULT_DB
    static_dir: str = DEFAULT_STATIC
    allowed_origins: tuple[str, ...] = field(default=DEV_ORIGINS)
    use_ai: bool = False
    llm_api_key: str = ""
    llm_model: str = "claude-sonnet-5-5"
    cookie_secure: bool = False
    generation_deadline_s: float = 10.0

    @classmethod
    def from_env(cls) -> "Settings":
        return cls(
            database_path=os.getenv("DATABASE_PATH") or DEFAULT_DB,
            static_dir=os.getenv("STATIC_DIR") or DEFAULT_STATIC,
            allowed_origins=tuple(o.strip().rstrip("/") for o in os.getenv("ALLOWED_ORIGINS", "").split(",") if o.strip()) or DEV_ORIGINS,
            use_ai=_flag("USE_AI"),
            llm_api_key=os.getenv("LLM_API_KEY", ""),
            llm_model=os.getenv("LLM_MODEL") or "claude-sonnet-5-5",
            cookie_secure=_flag("COOKIE_SECURE"),
        )
