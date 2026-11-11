"""Run service: the only code that reads or writes story state in storage."""
from __future__ import annotations

import hashlib
import json
import secrets
import uuid
from typing import Callable, Optional

from .content.scenes import ENDING_LINES, KEY_CHOICE_LINES, build_journal, build_scene
from .content.song import build_song
from .music.presets import safe_plan
from .story.catalog import MOTIFS, NODES
from .story.engine import apply_choice, available_choices, initial_state
from .story.models import (ChoiceRequest, CreateRunRequest, JourneyLayer, JourneyView,
                           PreferencesRequest, RunView, SceneView, StoryState)
from .storage.db import Database, dumps, now


class ApiError(Exception):
    def __init__(self, status: int, code: str, message: str, view: Optional[RunView] = None):
        super().__init__(message)
        self.status, self.code, self.message, self.view = status, code, message, view


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


# Called after a transition commits, outside the transaction. Phase 9 plugs AI generation in here.
GenerationHook = Callable[[str, int, StoryState], None]


class RunService:
    def __init__(self, db: Database, on_committed: Optional[GenerationHook] = None, pending_on_commit: bool = False):
        self.db = db
        self.on_committed = on_committed
        self.pending_on_commit = pending_on_commit

    # ---- sessions -------------------------------------------------------
    def create_session(self) -> tuple[str, str]:
        sid, token = uuid.uuid4().hex, secrets.token_urlsafe(32)
        with self.db.tx() as c:
            c.execute("INSERT INTO sessions (id, token_hash, created_at) VALUES (?,?,?)", (sid, hash_token(token), now()))
        return sid, token

    def session_from_token(self, token: Optional[str]) -> Optional[str]:
        if not token:
            return None
        row = self.db.one("SELECT id FROM sessions WHERE token_hash = ?", (hash_token(token),))
        return row["id"] if row else None

    # ---- helpers --------------------------------------------------------
    def _load(self, session_id: str, run_id: str):
        row = self.db.one("SELECT * FROM runs WHERE id = ?", (run_id,))
        # A run owned by another session is reported exactly like a missing one.
        if row is None or row["session_id"] != session_id:
            raise ApiError(404, "run_not_found", "No such run for this session.")
        return row

    def _store_scene(self, c, run_id: str, state: StoryState, feedback: Optional[str], pending: bool) -> None:
        scene = build_scene(state)
        plan, label = safe_plan(state)
        c.execute(
            "INSERT OR REPLACE INTO scene_results (run_id, version, node_id, status, scene_json, music_json, music_label,"
            " scene_source, music_source, feedback, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
            (run_id, state.stateVersion, state.currentNode, "pending" if pending else "ready",
             scene.model_dump_json(), dumps(plan), label, "preset", "preset", feedback, now()),
        )

    def _view(self, run_row, include_feedback: bool = True) -> RunView:
        state = StoryState.model_validate_json(run_row["state_json"])
        res = self.db.one("SELECT * FROM scene_results WHERE run_id = ? AND version = ?", (run_row["id"], state.stateVersion))
        if res is None:
            # Recovery: committed state with no stored scene. Rebuild from authored content.
            with self.db.tx() as c:
                self._store_scene(c, run_row["id"], state, None, pending=False)
            res = self.db.one("SELECT * FROM scene_results WHERE run_id = ? AND version = ?", (run_row["id"], state.stateVersion))
        scene = SceneView.model_validate_json(res["scene_json"])
        return RunView(
            runId=run_row["id"],
            status=run_row["status"],
            state=state,
            scene=scene,
            choices=available_choices(state),
            music=json.loads(res["music_json"]),
            musicSource=res["music_source"],
            musicLabel=res["music_label"],
            generation=res["status"],
            feedback=res["feedback"] if include_feedback else None,
            journal=build_journal(state),
            song=build_song(state),
        )

    # ---- runs -----------------------------------------------------------
    def create_run(self, session_id: str, req: CreateRunRequest) -> RunView:
        scope = f"create:{session_id}"
        prior = self.db.one("SELECT result_json FROM requests WHERE scope = ? AND request_id = ?", (scope, req.requestId))
        if prior:
            return self.get_run(session_id, json.loads(prior["result_json"])["runId"])

        run_id = uuid.uuid4().hex
        state = initial_state(req.motifId, req.mood, req.preferredInstrument, req.motifName)
        with self.db.tx() as c:
            again = c.execute("SELECT result_json FROM requests WHERE scope = ? AND request_id = ?", (scope, req.requestId)).fetchone()
            if again:
                run_id = json.loads(again["result_json"])["runId"]
            else:
                t = now()
                c.execute(
                    "INSERT INTO runs (id, session_id, motif_id, state_json, version, status, ending, created_at, updated_at)"
                    " VALUES (?,?,?,?,?,?,?,?,?)",
                    (run_id, session_id, state.motifId, state.model_dump_json(), state.stateVersion, "active", None, t, t),
                )
                self._store_scene(c, run_id, state, None, pending=self.pending_on_commit)
                c.execute("INSERT INTO requests (scope, request_id, result_json, created_at) VALUES (?,?,?,?)",
                          (scope, req.requestId, dumps({"runId": run_id}), t))
        if self.on_committed:
            self.on_committed(run_id, state.stateVersion, state)
        return self.get_run(session_id, run_id)

    def get_run(self, session_id: str, run_id: str) -> RunView:
        return self._view(self._load(session_id, run_id))

    def latest_run(self, session_id: str) -> Optional[RunView]:
        row = self.db.one("SELECT * FROM runs WHERE session_id = ? ORDER BY updated_at DESC LIMIT 1", (session_id,))
        return self._view(row) if row else None

    def choose(self, session_id: str, run_id: str, req: ChoiceRequest) -> RunView:
        from .story.engine import StoryError  # local import keeps the error surface in one place

        scope = f"choice:{run_id}"
        self._load(session_id, run_id)
        committed: Optional[StoryState] = None
        failure: Optional[tuple[int, str, str]] = None
        with self.db.tx() as c:
            row = c.execute("SELECT * FROM runs WHERE id = ?", (run_id,)).fetchone()
            prior = c.execute("SELECT result_json FROM requests WHERE scope = ? AND request_id = ?", (scope, req.requestId)).fetchone()
            if prior is None:
                state = StoryState.model_validate_json(row["state_json"])
                if req.expectedVersion != state.stateVersion:
                    failure = (409, "stale_version", "The story has moved on. Showing the latest scene.")
                else:
                    try:
                        new_state, record, feedback = apply_choice(state, req.choiceId)
                    except StoryError as e:
                        failure = (409 if e.code in ("choice_locked", "run_finished") else 422, e.code, e.message)
                    else:
                        t = now()
                        finished = new_state.endingId is not None
                        c.execute("UPDATE runs SET state_json = ?, version = ?, status = ?, ending = ?, updated_at = ? WHERE id = ?",
                                  (new_state.model_dump_json(), new_state.stateVersion, "finished" if finished else "active",
                                   new_state.endingId, t, run_id))
                        c.execute("INSERT INTO choice_events (run_id, sequence, node_id, choice_id, record_json, created_at)"
                                  " VALUES (?,?,?,?,?,?)",
                                  (run_id, record.sequence, record.nodeId, record.choiceId, record.model_dump_json(), t))
                        self._store_scene(c, run_id, new_state, feedback, pending=self.pending_on_commit)
                        c.execute("INSERT INTO requests (scope, request_id, result_json, created_at) VALUES (?,?,?,?)",
                                  (scope, req.requestId, dumps({"version": new_state.stateVersion}), t))
                        committed = new_state
        if failure:
            # Nothing was written. The caller gets the latest committed view alongside the reason.
            raise ApiError(failure[0], failure[1], failure[2], self.get_run(session_id, run_id))
        if committed is not None and self.on_committed:
            self.on_committed(run_id, committed.stateVersion, committed)
        # A duplicate request ID lands here too and simply receives the current view.
        return self.get_run(session_id, run_id)

    def scene_at(self, session_id: str, run_id: str, version: int) -> dict:
        self._load(session_id, run_id)
        res = self.db.one("SELECT * FROM scene_results WHERE run_id = ? AND version = ?", (run_id, version))
        if res is None:
            raise ApiError(404, "scene_not_found", "No scene stored for that version.")
        return {
            "version": version, "status": res["status"],
            "scene": json.loads(res["scene_json"]), "music": json.loads(res["music_json"]),
            "musicLabel": res["music_label"], "sceneSource": res["scene_source"], "musicSource": res["music_source"],
        }

    def set_preferences(self, session_id: str, run_id: str, req: PreferencesRequest) -> RunView:
        """Mood and preferred instrument are presentation only. No version change, no score change."""
        self._load(session_id, run_id)
        with self.db.tx() as c:
            row = c.execute("SELECT * FROM runs WHERE id = ?", (run_id,)).fetchone()
            state = StoryState.model_validate_json(row["state_json"])
            if req.mood:
                state.mood = req.mood
            if req.preferredInstrument:
                state.preferredInstrument = req.preferredInstrument
            c.execute("UPDATE runs SET state_json = ?, updated_at = ? WHERE id = ?", (state.model_dump_json(), now(), run_id))
            res = c.execute("SELECT * FROM scene_results WHERE run_id = ? AND version = ?", (run_id, state.stateVersion)).fetchone()
            plan, label = safe_plan(state)
            fresh = build_scene(state)
            if res is None:
                self._store_scene(c, run_id, state, None, pending=False)
            else:
                # Keep the prose (it may be AI-written); swap the atmosphere line and the arrangement preset.
                scene = SceneView.model_validate_json(res["scene_json"])
                scene.atmosphereLine = fresh.atmosphereLine
                c.execute("UPDATE scene_results SET scene_json = ?, music_json = ?, music_label = ?, music_source = 'preset'"
                          " WHERE run_id = ? AND version = ?",
                          (scene.model_dump_json(), dumps(plan), label, run_id, state.stateVersion))
        return self._view(self._load(session_id, run_id), include_feedback=False)

    def journey(self, session_id: str, run_id: str) -> JourneyView:
        row = self._load(session_id, run_id)
        state = StoryState.model_validate_json(row["state_json"])
        if state.endingId is None:
            raise ApiError(409, "run_not_finished", "The journey card appears once the story has ended.")
        picks = {r.nodeId: r.choiceId for r in state.choiceHistory}
        key = [KEY_CHOICE_LINES[picks[n]] for n in ("S1", "S2", "S3") if picks.get(n) in KEY_CHOICE_LINES]
        quiet = state.endingId == "E_QUIET"
        layers = [
            JourneyLayer(location="Station", layer="Melody", instrument="bell",
                         description="A single bell carried your four notes."),
            JourneyLayer(location="Grove", layer="Harmony", instrument="pad",
                         description="A warm pad joined after you freed the moth." if state.mothRescued
                         else "A soft pad joined as the lanterns woke."),
            JourneyLayer(location="Bridge", layer="Pulse" if state.bridgeMethod == "pulse" else "Echo",
                         instrument="pulse" if state.bridgeMethod == "pulse" else "bell",
                         description="A steady pulse held the bridge." if state.bridgeMethod == "pulse"
                         else "An echo began answering each note."),
            JourneyLayer(location="Tower", layer="Reply" if state.keeperJoined else "Glints",
                         instrument="pad" if state.keeperJoined else "bell",
                         description="The keeper's three-note answer joined yours." if state.keeperJoined
                         else "The crystal added high glints above the theme."),
            JourneyLayer(location="Finale",
                         layer={"E_RESTORE": "Full song", "E_REMIX": "New rhythm", "E_QUIET": "Quiet"}[state.endingId],
                         description={"E_RESTORE": "Everything played together under the bell.",
                                      "E_REMIX": "The motif moved off the beat and the rain kept time.",
                                      "E_QUIET": "The layers fell away to four soft notes."}[state.endingId],
                         present=not quiet),
        ]
        return JourneyView(
            runId=run_id, endingId=state.endingId, endingTitle=NODES[state.endingId].title,
            endingLine=ENDING_LINES[state.endingId], motifId=state.motifId, motifName=state.motifName,
            motifNotes=MOTIFS[state.motifId]["notes"], keyChoices=key, layers=layers,
            trust=state.trust, resonance=state.resonance,
            song=build_song(state), state=state,
        )
