"""Server configuration from the environment. Secrets never reach the client."""
from __future__ import annotations

import os
from dataclasses import dataclass

from dotenv import load_dotenv

load_dotenv()


def _flag(name: str, default: bool = False) -> bool:
    return os.getenv(name, str(default)).strip().lower() in ("1", "true", "yes", "on")


@dataclass
class Settings:
    database_path: str = "echobound.db"
    use_ai: bool = False
    llm_api_key: str = ""
    llm_model: str = "claude-sonnet-5-5"
    cookie_secure: bool = False
    generation_deadline_s: float = 10.0

    @classmethod
    def from_env(cls) -> "Settings":
        return cls(
            database_path=os.getenv("DATABASE_PATH") or "echobound.db",
            use_ai=_flag("USE_AI"),
            llm_api_key=os.getenv("LLM_API_KEY", ""),
            llm_model=os.getenv("LLM_MODEL") or "claude-sonnet-5-5",
            cookie_secure=_flag("COOKIE_SECURE"),
        )
