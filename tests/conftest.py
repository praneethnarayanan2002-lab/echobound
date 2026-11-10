import itertools

import pytest
from fastapi.testclient import TestClient

from server.app import create_app
from server.config import Settings

_ids = itertools.count(1)


def rid() -> str:
    return f"req-{next(_ids):08d}"


@pytest.fixture()
def app(tmp_path):
    application = create_app(Settings(database_path=str(tmp_path / "test.db")))
    yield application
    application.state.db.close()


@pytest.fixture()
def client(app):
    c = TestClient(app)
    assert c.post("/api/session").status_code == 200
    return c


@pytest.fixture()
def other_client(app):
    c = TestClient(app)
    assert c.post("/api/session").status_code == 200
    return c


def start_run(client, motif="little_lantern", mood="mysterious", instrument="bell", name=None):
    body = {"motifId": motif, "mood": mood, "preferredInstrument": instrument, "requestId": rid()}
    if name is not None:
        body["motifName"] = name
    r = client.post("/api/runs", json=body)
    assert r.status_code == 200, r.text
    return r.json()


def choose(client, view, choice_id, request_id=None, version=None):
    return client.post(f"/api/runs/{view['runId']}/choices", json={
        "choiceId": choice_id,
        "expectedVersion": version if version is not None else view["state"]["stateVersion"],
        "requestId": request_id or rid(),
    })
