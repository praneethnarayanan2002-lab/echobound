"""Music plan validator: every reject case from the blueprint, and every preset is valid."""
import copy
import math

import pytest

from server.music.presets import build_plan, safe_plan
from server.music.validator import validate_plan
from server.story.catalog import NODES
from server.story.engine import apply_choice, initial_state


def good_plan():
    """The minimal valid single-track loop from blueprint section 8."""
    return {
        "schemaVersion": 1, "mood": "hopeful", "bpm": 88, "meter": "4/4", "scaleId": "a_minor_pentatonic",
        "bars": 4, "motifId": "little_lantern",
        "tracks": [{"instrumentId": "bell", "gainDb": -18, "events": [
            {"beat": 0, "midiNotes": [69], "durationBeats": 1, "velocity": 0.45},
            {"beat": 4, "midiNotes": [72], "durationBeats": 1, "velocity": 0.45},
            {"beat": 8, "midiNotes": [76], "durationBeats": 1, "velocity": 0.50},
            {"beat": 12, "midiNotes": [74], "durationBeats": 2, "velocity": 0.40},
        ]}],
        "transition": "next_bar_crossfade",
    }


def test_blueprint_example_plan_is_valid():
    assert validate_plan(good_plan(), "little_lantern") == []


def mutate(fn):
    plan = good_plan()
    fn(plan)
    return plan


REJECTS = {
    "tempo 900": lambda p: p.update(bpm=900),
    "tempo as bool": lambda p: p.update(bpm=True),
    "different meter": lambda p: p.update(meter="3/4"),
    "wrong scale": lambda p: p.update(scaleId="c_major"),
    "wrong bars": lambda p: p.update(bars=8),
    "unknown mood": lambda p: p.update(mood="angry"),
    "unknown motif": lambda p: p.update(motifId="my_song"),
    "unknown transition": lambda p: p.update(transition="smash_cut"),
    "out of scale note": lambda p: p["tracks"][0]["events"][0].update(midiNotes=[70]),
    "out of register note": lambda p: p["tracks"][0]["events"][0].update(midiNotes=[93]),
    "event past the loop": lambda p: p["tracks"][0]["events"].append({"beat": 15.5, "midiNotes": [69], "durationBeats": 4, "velocity": 0.3}),
    "beat off grid": lambda p: p["tracks"][0]["events"][0].update(beat=0.1),
    "beat negative": lambda p: p["tracks"][0]["events"][0].update(beat=-1),
    "beat 16": lambda p: p["tracks"][0]["events"][0].update(beat=16),
    "url as instrument": lambda p: p["tracks"][0].update(instrumentId="https://example.com/kick.wav"),
    "unknown synth": lambda p: p["tracks"][0].update(instrumentId="supersaw"),
    "gain too loud": lambda p: p["tracks"][0].update(gainDb=-3),
    "gain too quiet": lambda p: p["tracks"][0].update(gainDb=-60),
    "velocity too high": lambda p: p["tracks"][0]["events"][0].update(velocity=0.95),
    "velocity too low": lambda p: p["tracks"][0]["events"][0].update(velocity=0.01),
    "NaN beat": lambda p: p["tracks"][0]["events"][0].update(beat=math.nan),
    "infinite duration": lambda p: p["tracks"][0]["events"][0].update(durationBeats=math.inf),
    "negative duration": lambda p: p["tracks"][0]["events"][0].update(durationBeats=-1),
    "zero duration": lambda p: p["tracks"][0]["events"][0].update(durationBeats=0),
    "malformed notes": lambda p: p["tracks"][0]["events"][0].update(midiNotes="A4"),
    "empty notes": lambda p: p["tracks"][0]["events"][0].update(midiNotes=[]),
    "float midi": lambda p: p["tracks"][0]["events"][0].update(midiNotes=[69.5]),
    "events not a list": lambda p: p["tracks"][0].update(events={"0": 1}),
    "tracks not a list": lambda p: p.update(tracks="bell"),
    "no tracks": lambda p: p.update(tracks=[]),
    "motif order discarded": lambda p: p["tracks"][0]["events"][1].update(midiNotes=[79]),
    "motif reversed": lambda p: p["tracks"][0].update(events=list(reversed([dict(e, beat=i * 4) for i, e in enumerate(reversed(p["tracks"][0]["events"]))]))),
    "no bell track": lambda p: p["tracks"][0].update(instrumentId="pad", events=[{"beat": 0, "midiNotes": [57], "durationBeats": 1, "velocity": 0.3}]),
    "duplicate instrument": lambda p: p["tracks"].append(copy.deepcopy(p["tracks"][0])),
    "four tracks": lambda p: p["tracks"].extend([
        {"instrumentId": "pad", "gainDb": -18, "events": []}, {"instrumentId": "pulse", "gainDb": -18, "events": []},
        {"instrumentId": "pad", "gainDb": -18, "events": []}]),
    "33 events": lambda p: p["tracks"].append({"instrumentId": "pulse", "gainDb": -18, "events": [
        {"beat": i * 0.5, "midiNotes": [45], "durationBeats": 0.25, "velocity": 0.3} for i in range(29)]}),
    "seven voices": lambda p: p["tracks"].append({"instrumentId": "pad", "gainDb": -18, "events": [
        {"beat": 0, "midiNotes": [57, 60, 62, 64, 67, 69], "durationBeats": 4, "velocity": 0.3}]}),
}


@pytest.mark.parametrize("name", sorted(REJECTS))
def test_validator_rejects(name):
    assert validate_plan(mutate(REJECTS[name]), "little_lantern"), name


def test_motif_must_match_the_run():
    assert validate_plan(good_plan(), "night_window")


@pytest.mark.parametrize("junk", [None, 42, "plan", [], {"tracks": None}])
def test_validator_never_raises_on_junk(junk):
    assert validate_plan(junk)


def test_six_voices_is_allowed_seven_is_not():
    plan = good_plan()
    plan["tracks"].append({"instrumentId": "pad", "gainDb": -18, "events": [
        {"beat": 0, "midiNotes": [57, 60, 62, 64, 67], "durationBeats": 4, "velocity": 0.3}]})
    assert validate_plan(plan) == []  # 5 pad voices + 1 bell = 6


def reachable_states():
    def walk(state):
        yield state
        for c in NODES[state.currentNode].choices:
            try:
                new, _, _ = apply_choice(state, c.id)
            except Exception:
                continue
            yield from walk(new)
    for motif in ("little_lantern", "night_window", "river_letter"):
        yield from walk(initial_state(motif, "calm", "bell"))


def test_every_prepared_plan_passes_hard_validation():
    checked = 0
    for state in reachable_states():
        for mood in ("calm", "mysterious", "brave", "hopeful"):
            for inst in ("bell", "pad", "pulse"):
                s = state.model_copy(update={"mood": mood, "preferredInstrument": inst})
                plan, label = build_plan(s)
                assert validate_plan(plan, s.motifId) == [], (s.currentNode, mood, inst)
                assert label
                assert safe_plan(s)[0] == plan
                checked += 1
    assert checked == 2484


def _layers(state):
    return {t["instrumentId"]: t for t in build_plan(state)[0]["tracks"]}


def test_story_choices_are_audible_in_the_arrangement():
    s = initial_state("little_lantern", "calm", "bell")
    assert set(_layers(s)) == {"bell"}                      # station: single bell
    s, _, _ = apply_choice(s, "accept_request")
    assert set(_layers(s)) == {"bell", "pad"}               # grove: pad joins
    pulse, _, _ = apply_choice(apply_choice(s, "follow_lantern")[0], "steady_pulse")
    echo, _, _ = apply_choice(apply_choice(s, "follow_lantern")[0], "answer_echo")
    assert len(_layers(pulse)["pulse"]["events"]) == 16     # tower after pulse: steady quarter notes
    assert "pulse" not in _layers(echo)                     # tower after echo: no pulse...
    answers = [e for e in _layers(echo)["bell"]["events"] if e["velocity"] == 0.2 and e["durationBeats"] == 0.5]
    assert len(answers) >= 3                                # ...but quiet echo answers follow the lead
    assert not [e for e in _layers(pulse)["bell"]["events"] if e["velocity"] == 0.2]
    keeper, _, _ = apply_choice(pulse, "ask_keeper")
    crystal, _, _ = apply_choice(pulse, "borrow_crystal")
    assert len(_layers(keeper)["pad"]["events"]) == 7       # four chords + her three-note answer
    assert any(81 in e["midiNotes"] for e in _layers(crystal)["bell"]["events"])  # high glints


def test_mood_and_instrument_change_the_arrangement_but_never_the_notes_available():
    s = initial_state("little_lantern", "calm", "bell")
    calm = build_plan(s)[0]
    brave = build_plan(s.model_copy(update={"mood": "brave"}))[0]
    assert calm["tracks"][0]["events"] != brave["tracks"][0]["events"]
    loud = build_plan(s)[0]["tracks"][0]["gainDb"]
    quiet = build_plan(s.model_copy(update={"preferredInstrument": "pad"}))[0]["tracks"][0]["gainDb"]
    assert loud > quiet and loud <= -12
