"""ECHOBOUND API. The server owns story state; the client never computes scores."""
from fastapi import FastAPI

app = FastAPI(title="ECHOBOUND", version="0.1.0")


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
