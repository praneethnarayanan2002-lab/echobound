"""Prepared arrangements. Built from the committed story state, so every story choice
has an audible consequence even with AI off:

  station  -> a single bell carries the motif
  grove    -> a pad joins (warmer and fuller once trust exists)
  bridge   -> pulse: a steady low pulse joins / echo: quiet answers follow each lead note
  tower    -> keeper: his three-note answer in the pad / crystal: high glints over the bell
  endings  -> restore: everything together / remix: displaced rhythm / quiet: almost nothing

Mood changes density, spacing, and velocity. Preferred instrument nudges the mix.
"""
from __future__ import annotations

from ..story.models import StoryState
from .validator import MOTIF_MIDI, validate_plan

KEEPER_ANSWER = (64, 67, 69)  # E4 G4 A4, the keeper's three-note reply


def ev(beat: float, midi, dur: float, vel: float) -> dict:
    notes = list(midi) if isinstance(midi, (list, tuple)) else [midi]
    return {"beat": beat, "midiNotes": notes, "durationBeats": dur, "velocity": round(min(0.6, max(0.15, vel)), 3)}


def _lead(motif: list[int], mood: str, dense: bool) -> list[dict]:
    a, b, c, d = motif
    if mood == "calm":
        return [ev(0, a, 2, 0.40), ev(4, b, 2, 0.38), ev(8, c, 2, 0.42), ev(12, d, 3, 0.36)]
    if mood == "mysterious":
        out = [ev(0, a, 1.5, 0.40), ev(3, b, 1, 0.34), ev(8, c, 1.5, 0.42), ev(11, d, 2, 0.34)]
        if dense:
            out.append(ev(14.5, 81 if a == 69 else a, 1, 0.22))
        return out
    if mood == "brave":
        out = [ev(0, a, 1, 0.50), ev(2, b, 1, 0.48), ev(4, c, 1, 0.52), ev(6, d, 2, 0.48)]
        if dense:
            out += [ev(8, a, 1, 0.46), ev(10, b, 1, 0.46), ev(12, c, 1, 0.50), ev(14, d, 2, 0.46)]
        else:
            out += [ev(12, c, 1, 0.40), ev(14, d, 2, 0.40)]
        return out
    # hopeful
    out = [ev(0, a, 1, 0.45), ev(2, b, 1, 0.45), ev(4, c, 1.5, 0.50), ev(6, d, 2, 0.42)]
    out += [ev(10, c, 1, 0.36), ev(12, d, 1, 0.38), ev(14, c, 2, 0.34)] if dense else [ev(12, d, 2, 0.36)]
    return out


def _echoes(lead: list[dict]) -> list[dict]:
    """A quiet answer after each of the first four lead notes: the gorge replying."""
    out: list[dict] = []
    taken = {e["beat"] for e in lead}
    for e in lead[:4]:
        beat = e["beat"] + e["durationBeats"]
        if beat in taken or beat + 0.5 > 16:
            continue
        out.append(ev(beat, e["midiNotes"], 0.5, 0.2))
        taken.add(beat)
    return out


def _glints() -> list[dict]:
    """Crystal: two high, short glints late in bars two and four."""
    return [ev(7.5, 81, 0.5, 0.2), ev(15.5, 79, 0.5, 0.18)]


def _pad(mood: str, warm: bool, keeper: bool) -> list[dict]:
    v = {"calm": 0.26, "mysterious": 0.28, "brave": 0.34, "hopeful": 0.32}[mood]
    if keeper:
        # Two-note chords leave room for his answering phrase in bars two and four.
        chords = [ev(0, [57, 64], 4, v), ev(4, [60, 67], 4, v), ev(8, [62, 69], 4, v), ev(12, [57, 64], 4, v)]
        e, g, a = KEEPER_ANSWER
        answer = [ev(5, e + 12, 0.5, 0.34), ev(5.5, g, 0.5, 0.34), ev(6, a, 1.5, 0.36)]
        return chords + answer
    if warm:
        return [ev(0, [57, 64, 69], 4, v), ev(4, [60, 64, 67], 4, v), ev(8, [62, 67, 69], 4, v), ev(12, [57, 60, 64], 4, v)]
    return [ev(0, [57, 64], 4, v), ev(8, [60, 67], 4, v)]


def _pulse_steady(mood: str) -> list[dict]:
    v = {"calm": 0.32, "mysterious": 0.36, "brave": 0.52, "hopeful": 0.42}[mood]
    out: list[dict] = []
    for bar in range(4):
        root = (45, 48, 50, 45)[bar]
        for i in range(4):
            out.append(ev(bar * 4 + i, root, 0.5, v if i == 0 else v * (0.82 if i == 2 else 0.66)))
    return out


def _pulse_heartbeat(mood: str) -> list[dict]:
    v = {"calm": 0.28, "mysterious": 0.3, "brave": 0.44, "hopeful": 0.36}[mood]
    return [ev(0, 45, 0.5, v), ev(4, 45, 0.5, v * 0.8), ev(8, 45, 0.5, v), ev(12, 45, 0.5, v * 0.8)]


def _mix(tracks: list[dict], preferred: str) -> list[dict]:
    """Preferred instrument is a mix nudge only: a little louder, never past the cap."""
    for t in tracks:
        delta = 3.0 if t["instrumentId"] == preferred else -1.5
        t["gainDb"] = max(-30.0, min(-12.0, t["gainDb"] + delta))
    return tracks


def _plan(state: StoryState, tracks: list[dict]) -> dict:
    return {
        "schemaVersion": 1, "mood": state.mood, "bpm": 88, "meter": "4/4",
        "scaleId": "a_minor_pentatonic", "bars": 4, "motifId": state.motifId,
        "tracks": _mix(tracks, state.preferredInstrument), "transition": "next_bar_crossfade",
    }


def build_plan(state: StoryState) -> tuple[dict, str]:
    """Return (plan, human label) for the state's current node."""
    motif = MOTIF_MIDI[state.motifId]
    node = state.currentNode
    mood = state.mood
    a, b, c, d = motif

    if node == "E_QUIET":
        tracks = [
            {"instrumentId": "bell", "gainDb": -21.0, "events": [ev(0, a, 3, 0.26), ev(4, b, 3, 0.22), ev(8, c, 3, 0.24), ev(12, d, 4, 0.2)]},
            {"instrumentId": "pad", "gainDb": -25.0, "events": [ev(0, [57, 64], 4, 0.2), ev(8, [60, 67], 4, 0.18)]},
        ]
        return _plan(state, tracks), "almost silence: soft bell, distant pad"

    if node == "E_REMIX":
        bell = [ev(0.5, a, 0.75, 0.5), ev(2.5, b, 0.75, 0.46), ev(3.5, c, 1, 0.5), ev(6, d, 1.5, 0.44),
                ev(8.5, a, 0.5, 0.42), ev(9.5, b, 0.5, 0.42), ev(11, c, 1, 0.5), ev(13.5, d, 2, 0.44)]
        if state.crystalBorrowed:
            bell += _glints()
        pad = ([ev(0, [60, 67], 2, 0.3), ev(6, [62, 69], 2, 0.3), ev(8, [57, 64], 2, 0.3), ev(14, [60, 67], 2, 0.28)])
        if state.keeperJoined:
            e_, g_, a_ = KEEPER_ANSWER
            pad += [ev(4, e_ + 12, 0.5, 0.34), ev(4.5, g_, 0.5, 0.34), ev(5, a_, 1, 0.36)]
        pulse = [ev(bt, 45 if i % 3 == 0 else 52, 0.5, 0.5 if i % 3 == 0 else 0.36)
                 for i, bt in enumerate([0, 1.5, 3, 4, 5.5, 7, 8, 9.5, 11, 12, 13.5, 15])]
        tracks = [{"instrumentId": "bell", "gainDb": -14.0, "events": bell},
                  {"instrumentId": "pad", "gainDb": -19.0, "events": pad},
                  {"instrumentId": "pulse", "gainDb": -15.0, "events": pulse}]
        return _plan(state, tracks), "remix: displaced motif, rain-rhythm pulse"

    if node == "E_RESTORE":
        bell = [ev(0, a, 1, 0.5), ev(2, b, 1, 0.5), ev(4, c, 1.5, 0.54), ev(6, d, 2, 0.48),
                ev(8, a, 1, 0.46), ev(10, b, 1, 0.46), ev(12, c, 1, 0.5), ev(14, d, 2, 0.46)]
        if state.crystalBorrowed:
            bell += _glints()
        tracks = [{"instrumentId": "bell", "gainDb": -13.0, "events": bell},
                  {"instrumentId": "pad", "gainDb": -16.0, "events": _pad("hopeful", True, state.keeperJoined)},
                  {"instrumentId": "pulse", "gainDb": -15.0,
                   "events": _pulse_steady("brave") if state.bridgeMethod == "pulse" else
                   [ev(bt, r, 0.5, 0.46) for bt, r in ((0, 45), (2, 45), (4, 48), (6, 48), (8, 50), (10, 50), (12, 45), (14, 45))]}]
        return _plan(state, tracks), "full arrangement: bell, warm pad, pulse"

    # Shared scenes S0..S4
    dense = state.resonance >= 2
    lead = _lead(motif, mood, dense)
    labels = ["dense bell" if dense else "sparse bell" if mood in ("calm", "mysterious") else "bell"]
    if state.bridgeMethod == "echo" and node in ("S3", "S4"):
        lead = lead + _echoes(lead)
        labels.append("echo answers")
    if state.crystalBorrowed and node == "S4":
        lead = lead + _glints()
        labels.append("crystal glints")
    tracks = [{"instrumentId": "bell", "gainDb": -15.0 if node != "S0" else -14.0, "events": lead}]

    if node != "S0":
        warm = state.trust >= 1
        keeper = state.keeperJoined and node == "S4"
        tracks.append({"instrumentId": "pad", "gainDb": -18.0 if warm else -19.0, "events": _pad(mood, warm, keeper)})
        labels.append("keeper's answer in the pad" if keeper else "warm pad" if warm else "soft pad")

    if state.bridgeMethod == "pulse" and node in ("S3", "S4"):
        tracks.append({"instrumentId": "pulse", "gainDb": -16.0, "events": _pulse_steady(mood)})
        labels.append("steady pulse")
    elif node == "S4":
        tracks.append({"instrumentId": "pulse", "gainDb": -18.0, "events": _pulse_heartbeat(mood)})
        labels.append("low heartbeat")
    elif node == "S2":
        # The bridge itself: a faint, uneven heartbeat until the player decides.
        tracks.append({"instrumentId": "pulse", "gainDb": -21.0, "events": [ev(0, 45, 0.5, 0.3), ev(8, 45, 0.5, 0.26)]})
        labels.append("faint bridge heartbeat")

    return _plan(state, tracks), ", ".join(labels)


def safe_plan(state: StoryState) -> tuple[dict, str]:
    """build_plan with a last-resort minimal loop if a preset were ever invalid."""
    plan, label = build_plan(state)
    if validate_plan(plan, state.motifId):
        a, b, c, d = MOTIF_MIDI[state.motifId]
        plan = {
            "schemaVersion": 1, "mood": state.mood, "bpm": 88, "meter": "4/4", "scaleId": "a_minor_pentatonic",
            "bars": 4, "motifId": state.motifId, "transition": "next_bar_crossfade",
            "tracks": [{"instrumentId": "bell", "gainDb": -15.0,
                        "events": [ev(0, a, 1, 0.45), ev(4, b, 1, 0.45), ev(8, c, 1, 0.5), ev(12, d, 2, 0.4)]}],
        }
        label = "single bell"
    return plan, label
