"""HTTP API: full runs, idempotency, stale versions, ownership, preferences, journey."""
import itertools

import pytest
from fastapi.testclient import TestClient

from server.music.validator import validate_plan
from tests.conftest import choose, rid, start_run

S0 = ("accept_request", "ask_then_accept")
S1 = ("rescue_moth", "follow_lantern")
S2 = ("steady_pulse", "answer_echo")
S3 = ("ask_keeper", "borrow_crystal")
ENDINGS = {"restore": "E_RESTORE", "remix": "E_REMIX", "quiet": "E_QUIET"}


def play(client, path):
    view = start_run(client)
    for cid in path:
        r = choose(client, view, cid)
        assert r.status_code == 200, r.text
        view = r.json()
    return view


def test_health(client):
    assert client.get("/api/health").json()["status"] == "ok"


def test_endpoints_require_a_session(app):
    anon = TestClient(app)
    r = anon.post("/api/runs", json={"motifId": "little_lantern", "mood": "calm", "preferredInstrument": "bell", "requestId": rid()})
    assert r.status_code == 401 and r.json()["error"] == "no_session"


def test_session_cookie_is_httponly_and_strict(app):
    c = TestClient(app)
    header = c.post("/api/session").headers["set-cookie"].lower()
    assert "httponly" in header and "samesite=strict" in header
    again = c.post("/api/session")
    assert again.json()["resumed"] is True and "set-cookie" not in again.headers


def test_new_run_starts_at_the_station(client):
    view = start_run(client, name="  My <i>Tune</i>  ")
    assert view["state"]["currentNode"] == "S0" and view["state"]["stateVersion"] == 1
    assert (view["state"]["trust"], view["state"]["resonance"]) == (0, 0)
    assert view["state"]["motifName"] == "My iTune/i"
    assert view["scene"]["sceneNumber"] == 1 and view["scene"]["totalScenes"] == 6
    assert [c["id"] for c in view["choices"]] == list(S0)
    assert validate_plan(view["music"], "little_lantern") == []
    assert [t["instrumentId"] for t in view["music"]["tracks"]] == ["bell"]


@pytest.mark.parametrize("path", [p + (e,) for p in itertools.product(S0, S1, S2, S3) for e in ENDINGS])
def test_every_route_over_http(client, path):
    """All 48 action sequences: 38 finish, and the 10 illegal Restore attempts are refused."""
    view = start_run(client)
    for cid in path[:4]:
        view = choose(client, view, cid).json()
        assert validate_plan(view["music"], "little_lantern") == []
    state = view["state"]
    assert state["currentNode"] == "S4" and state["stateVersion"] == 5
    eligible = state["resonance"] >= 2 and state["trust"] >= 1
    restore = next(c for c in view["choices"] if c["id"] == "restore")
    assert restore["locked"] == (not eligible)
    r = choose(client, view, path[4])
    if path[4] == "restore" and not eligible:
        assert r.status_code == 409 and r.json()["error"] == "choice_locked"
        assert "needs" in r.json()["message"]
        assert r.json()["view"]["state"] == state  # nothing changed
        return
    final = r.json()
    assert r.status_code == 200
    assert final["status"] == "finished" and final["state"]["endingId"] == ENDINGS[path[4]]
    assert final["scene"]["isEnding"] and final["scene"]["sceneNumber"] == 6
    assert final["choices"] == []
    assert len(final["state"]["visitedNodes"]) == 6
    assert validate_plan(final["music"], "little_lantern") == []


def test_invalid_choice_ids_are_rejected(client):
    view = start_run(client)
    for bad in ("rescue_moth", "restore", "not_a_choice"):
        r = choose(client, view, bad)
        assert r.status_code == 422 and r.json()["error"] == "invalid_choice"
    assert choose(client, view, "DROP TABLE").status_code == 422  # fails request validation
    assert client.get(f"/api/runs/{view['runId']}").json()["state"] == view["state"]


def test_duplicate_request_id_applies_once(client):
    view = start_run(client)
    view = choose(client, view, "accept_request").json()
    same = rid()
    first = choose(client, view, "follow_lantern", request_id=same)
    again = choose(client, view, "follow_lantern", request_id=same)
    third = choose(client, view, "follow_lantern", request_id=same)
    assert first.status_code == again.status_code == third.status_code == 200
    assert first.json()["state"] == again.json()["state"] == third.json()["state"]
    assert first.json()["state"]["resonance"] == 1 and first.json()["state"]["stateVersion"] == 3
    assert len(first.json()["state"]["choiceHistory"]) == 2
    assert again.json()["feedback"] == first.json()["feedback"]


def test_duplicate_run_creation_returns_the_same_run(client):
    body = {"motifId": "river_letter", "mood": "calm", "preferredInstrument": "pad", "requestId": rid()}
    a, b = client.post("/api/runs", json=body).json(), client.post("/api/runs", json=body).json()
    assert a["runId"] == b["runId"]


def test_stale_version_returns_latest_without_applying(client):
    view = start_run(client)
    newer = choose(client, view, "accept_request").json()
    r = choose(client, view, "ask_then_accept")  # still claims version 1
    assert r.status_code == 409 and r.json()["error"] == "stale_version"
    assert r.json()["view"]["state"] == newer["state"]
    assert newer["state"]["askedAboutBell"] is False
    # A double-click with a fresh request ID but the old version cannot double-apply either.
    after = choose(client, newer, "rescue_moth").json()
    r2 = choose(client, newer, "rescue_moth")
    assert r2.status_code == 409 and r2.json()["view"]["state"]["trust"] == after["state"]["trust"] == 1


def test_wrong_session_cannot_see_or_change_a_run(client, other_client):
    view = start_run(client)
    assert other_client.get(f"/api/runs/{view['runId']}").status_code == 404
    assert choose(other_client, view, "accept_request").status_code == 404
    assert other_client.patch(f"/api/runs/{view['runId']}/preferences", json={"mood": "brave"}).status_code == 404
    assert other_client.get(f"/api/runs/{view['runId']}/journey").status_code == 404
    assert client.get(f"/api/runs/{view['runId']}").json()["state"]["stateVersion"] == 1


def test_cross_origin_writes_are_refused(client):
    r = client.post("/api/session", headers={"origin": "https://evil.example"})
    assert r.status_code == 403
    assert client.post("/api/session", headers={"origin": "http://testserver"}).status_code == 200
    # The Vite dev client proxies to the API from its own origin; that one origin is allowed by default.
    assert client.post("/api/session", headers={"origin": "http://localhost:5173"}).status_code == 200
    assert client.post("/api/session", headers={"origin": "http://localhost:5173.evil.example"}).status_code == 403


def test_preferences_never_change_progress(client):
    view = play(client, ("accept_request", "rescue_moth"))
    before = view["state"]
    seen_music = {str(view["music"])}
    for mood in ("calm", "mysterious", "brave", "hopeful"):
        for inst in ("bell", "pad", "pulse"):
            r = client.patch(f"/api/runs/{view['runId']}/preferences", json={"mood": mood, "preferredInstrument": inst})
            assert r.status_code == 200
            got = r.json()
            for key in ("trust", "resonance", "currentNode", "stateVersion", "mothRescued", "bridgeMethod", "choiceHistory", "visitedNodes"):
                assert got["state"][key] == before[key]
            assert got["state"]["mood"] == mood and got["state"]["preferredInstrument"] == inst
            assert got["scene"]["text"] == view["scene"]["text"]
            assert validate_plan(got["music"], "little_lantern") == []
            seen_music.add(str(got["music"]))
    assert len(seen_music) >= 12  # each setting is audibly different
    assert client.patch(f"/api/runs/{view['runId']}/preferences", json={"mood": "furious"}).status_code == 422


def test_refresh_restores_the_saved_scene(client):
    view = play(client, ("ask_then_accept", "follow_lantern", "steady_pulse"))
    again = client.get(f"/api/runs/{view['runId']}").json()
    assert again["state"] == view["state"] and again["scene"] == view["scene"] and again["music"] == view["music"]
    assert client.post("/api/session").json()["latestRunId"] == view["runId"]


def test_scene_by_version(client):
    view = play(client, ("accept_request", "rescue_moth"))
    for version, node in ((1, "S0"), (2, "S1"), (3, "S2")):
        got = client.get(f"/api/runs/{view['runId']}/scenes/{version}").json()
        assert got["status"] == "ready" and got["scene"]["nodeId"] == node
    assert client.get(f"/api/runs/{view['runId']}/scenes/9").status_code == 404


def test_recovery_when_a_scene_result_is_missing(client, app):
    view = play(client, ("accept_request", "rescue_moth"))
    with app.state.db.tx() as c:  # simulate a crash between commit and scene storage
        c.execute("DELETE FROM scene_results WHERE run_id = ?", (view["runId"],))
    again = client.get(f"/api/runs/{view['runId']}").json()
    assert again["scene"]["nodeId"] == "S2" and again["scene"]["source"] == "preset" and again["generation"] == "ready"


def test_journey_card(client):
    view = start_run(client, name="Mira's Tune")
    assert client.get(f"/api/runs/{view['runId']}/journey").status_code == 409
    for cid in ("ask_then_accept", "follow_lantern", "steady_pulse", "ask_keeper", "restore"):
        view = choose(client, view, cid).json()
    j = client.get(f"/api/runs/{view['runId']}/journey").json()
    assert j["endingId"] == "E_RESTORE" and j["endingTitle"] == "The Remembered Song"
    assert j["motifName"] == "Mira's Tune" and j["motifNotes"] == "A4 → C5 → E5 → D5"
    assert j["keyChoices"] == ["You followed the strongest lantern", "You held the bridge with a steady pulse",
                               "You asked the keeper to walk with you"]
    assert [l["location"] for l in j["layers"]] == ["Station", "Grove", "Bridge", "Tower", "Finale"]
    assert j["closing"] == "This is the song Lumen remembers."


def test_finished_run_accepts_no_more_choices(client):
    view = play(client, ("accept_request", "rescue_moth", "answer_echo", "ask_keeper", "quiet"))
    r = choose(client, view, "remix")
    assert r.status_code == 409 and r.json()["error"] == "run_finished"


def test_feedback_names_the_new_score_and_the_musical_change(client):
    view = play(client, ("ask_then_accept", "follow_lantern"))
    r = choose(client, view, "steady_pulse").json()
    assert r["feedback"] == "Resonance increased to 2. A steady pulse now follows your theme. The glass planks hold."
    assert "steady pulse" in r["musicLabel"]
