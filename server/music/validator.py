"""Hard validation of music plans. Mirrors client/src/shared/music.ts.

A plan that fails here is never repaired. It is replaced by a prepared arrangement.
"""
from __future__ import annotations

import math
from typing import Any, Optional

BPM = 88
BEATS_PER_LOOP = 16
MAX_TRACKS = 3
MAX_EVENTS = 32
MAX_VOICES = 6
BEAT_GRID = 0.25
MIN_DURATION, MAX_DURATION = 0.25, 4.0
MIN_GAIN_DB, MAX_GAIN_DB = -30.0, -12.0
MIN_VELOCITY, MAX_VELOCITY = 0.15, 0.60
SCALE_PITCH_CLASSES = {9, 0, 2, 4, 7}  # A C D E G
PITCH_RANGES = {"bell": (69, 81), "pad": (57, 76), "pulse": (45, 57)}
MOODS = {"calm", "mysterious", "brave", "hopeful"}
MOTIF_MIDI = {
    "little_lantern": [69, 72, 76, 74],
    "night_window": [76, 74, 72, 69],
    "river_letter": [69, 74, 76, 72],
}
TRANSITIONS = {"immediate", "next_bar_crossfade"}


def _num(x: Any) -> bool:
    return isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x)


def validate_plan(plan: Any, expected_motif: Optional[str] = None) -> list[str]:
    """Return a list of problems. An empty list means the plan is playable."""
    errors: list[str] = []
    if not isinstance(plan, dict):
        return ["plan is not an object"]
    if plan.get("schemaVersion") != 1:
        errors.append("schemaVersion must be 1")
    if plan.get("bpm") != BPM or isinstance(plan.get("bpm"), bool):
        errors.append("bpm must be 88")
    if plan.get("meter") != "4/4":
        errors.append("meter must be 4/4")
    if plan.get("scaleId") != "a_minor_pentatonic":
        errors.append("scaleId must be a_minor_pentatonic")
    if plan.get("bars") != 4:
        errors.append("bars must be 4")
    if plan.get("mood") not in MOODS:
        errors.append("unknown mood")
    motif_id = plan.get("motifId")
    if not isinstance(motif_id, str) or motif_id not in MOTIF_MIDI:
        errors.append("unknown motifId")
        motif_id = None
    elif expected_motif and motif_id != expected_motif:
        errors.append("motifId does not match the run")
    if plan.get("transition") not in TRANSITIONS:
        errors.append("unknown transition")

    tracks = plan.get("tracks")
    if not isinstance(tracks, list):
        errors.append("tracks must be an array")
        return errors
    if not tracks:
        errors.append("at least one track required")
    if len(tracks) > MAX_TRACKS:
        errors.append(f"more than {MAX_TRACKS} tracks")

    seen: set[str] = set()
    intervals: list[tuple[float, float]] = []
    event_count = 0
    lead_events: list[tuple[float, int]] = []
    has_bell = False

    for ti, track in enumerate(tracks):
        if not isinstance(track, dict):
            errors.append(f"track {ti} is not an object")
            continue
        inst = track.get("instrumentId")
        if not isinstance(inst, str) or inst not in PITCH_RANGES:
            errors.append(f"track {ti}: unknown instrumentId")
            continue
        if inst in seen:
            errors.append(f"track {ti}: duplicate instrument {inst}")
        seen.add(inst)
        has_bell = has_bell or inst == "bell"
        lo, hi = PITCH_RANGES[inst]
        gain = track.get("gainDb")
        if not _num(gain) or not (MIN_GAIN_DB <= gain <= MAX_GAIN_DB):
            errors.append(f"track {ti}: gainDb out of range")
        events = track.get("events")
        if not isinstance(events, list):
            errors.append(f"track {ti}: events must be an array")
            continue
        for ei, ev in enumerate(events):
            event_count += 1
            tag = f"track {ti} event {ei}"
            if not isinstance(ev, dict):
                errors.append(f"{tag}: not an object")
                continue
            beat, dur, vel, notes = ev.get("beat"), ev.get("durationBeats"), ev.get("velocity"), ev.get("midiNotes")
            beat_ok = _num(beat) and 0 <= beat < BEATS_PER_LOOP
            if not beat_ok:
                errors.append(f"{tag}: beat out of range")
            elif abs(beat / BEAT_GRID - round(beat / BEAT_GRID)) > 1e-9:
                errors.append(f"{tag}: beat off grid")
            dur_ok = _num(dur) and MIN_DURATION <= dur <= MAX_DURATION
            if not dur_ok:
                errors.append(f"{tag}: duration out of range")
            elif beat_ok and beat + dur > BEATS_PER_LOOP + 1e-9:
                errors.append(f"{tag}: event ends after beat 16")
            if not _num(vel) or not (MIN_VELOCITY <= vel <= MAX_VELOCITY):
                errors.append(f"{tag}: velocity out of range")
            if not isinstance(notes, list) or not notes:
                errors.append(f"{tag}: midiNotes empty")
                continue
            clean: list[int] = []
            for m in notes:
                if not isinstance(m, int) or isinstance(m, bool):
                    errors.append(f"{tag}: non-integer midi")
                    continue
                if not (lo <= m <= hi):
                    errors.append(f"{tag}: midi {m} outside {inst} range")
                if m % 12 not in SCALE_PITCH_CLASSES:
                    errors.append(f"{tag}: midi {m} not in scale")
                clean.append(m)
            if beat_ok and dur_ok:
                intervals.extend((beat, beat + dur) for _ in clean)
                if inst == "bell" and clean:
                    lead_events.append((beat, max(clean)))

    if event_count > MAX_EVENTS:
        errors.append(f"more than {MAX_EVENTS} events")

    for start, _ in intervals:
        active = sum(1 for s2, e2 in intervals if s2 <= start < e2)
        if active > MAX_VOICES:
            errors.append(f"more than {MAX_VOICES} simultaneous voices at beat {start}")
            break

    if motif_id:
        if not has_bell:
            errors.append("a bell track carrying the motif is required")
        else:
            target = MOTIF_MIDI[motif_id]
            idx = 0
            for _, pitch in sorted(lead_events, key=lambda p: p[0]):
                if idx < 4 and pitch == target[idx]:
                    idx += 1
            if idx < 4:
                errors.append("lead track does not preserve the motif pitch order")
    return errors
