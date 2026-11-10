"""ASGI entry point: `uvicorn server.main:app`. Kept apart from app.py so importing
the app factory (tests, tools) never opens the real database."""
from .app import create_app

app = create_app()
