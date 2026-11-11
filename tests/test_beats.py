"""The beats around each choice: complete for every place, and true to what was done."""
import re

from server.content.beats import build_beats
from server.content.scenes import build_scene
from server.story.catalog import NODES
from server.story.engine import apply_choice, initial_state


def walk(state):
    yield state
    for c in NODES[state.currentNode].choices:
        try:
            new, _, _ = apply_choice(state, c.id)
        except Exception:
            continue
        yield from walk(new)


STATES = [s for m in ("little_lantern", "night_window", "river_letter") for s in walk(initial_state(m, "calm", "bell"))]


def everything_said(beats) -> str:
    parts = [beats.arrive, beats.after or ""]
    if beats.talk:
        parts += [l.text for l in beats.talk.lines + beats.talk.closing] + [r.label + " " + r.response.text for r in beats.talk.replies]
    if beats.memory:
        parts += beats.memory.lines
    if beats.stair:
        parts += beats.stair.fall + [h.text for h in beats.stair.helpers] + [beats.stair.rise, beats.stair.stand]
    return " ".join(parts).lower()


def test_every_place_has_an_arrival_a_conversation_and_a_memory():
    for s in STATES:
        beats = build_beats(s)
        if NODES[s.currentNode].is_ending:
            assert beats.after and beats.talk is None and beats.memory is None
            continue
        assert 8 <= len(beats.arrive.split()) <= 24, s.currentNode
        assert len(beats.talk.lines) >= 2
        assert len(beats.talk.replies) == 3
        for r in beats.talk.replies:
            assert len(r.label.split()) <= 7 and r.response.text
        assert len(beats.memory.lines) == 2
        for line in beats.talk.lines + beats.talk.closing + [r.response for r in beats.talk.replies]:
            assert len(line.text.split()) <= 34, line.text   # a line must fit a dialogue box


def test_the_scene_view_carries_its_beats():
    scene = build_scene(initial_state("night_window", "calm", "bell"))
    assert scene.beats.talk.lines[0].speaker == "conductor"
    assert scene.beats.memory.place == "station"


def test_the_stair_is_only_on_the_way_to_the_bell_and_only_helpers_who_were_helped_come():
    for s in STATES:
        beats = build_beats(s)
        if s.currentNode != "S4":
            assert beats.stair is None
            continue
        who = [h.speaker for h in beats.stair.helpers]
        assert ("moth" in who) == s.mothRescued
        assert ("echo" in who) == (s.bridgeMethod == "echo")
        assert ("keeper" in who) == s.keeperJoined
        assert ("No one comes" in beats.stair.rise) == (not who)
        assert len(beats.stair.fall) == 5 and beats.stair.stand


def test_beats_never_contradict_the_journey():
    for s in STATES:
        said = everything_said(build_beats(s))
        if not s.mothRescued and s.currentNode != "S1":
            assert not re.search(r"\bmoth\b", said), s.currentNode   # "mother" is a different word
        if s.currentNode == "S4":
            # The keeper only speaks at the bell if he climbed; the crystal is only held if it was taken.
            assert ("i knew your mother" in said) == s.keeperJoined
            assert ("crystal hums in your hands" in said) == (not s.keeperJoined)


def test_the_open_questions_stay_open():
    # The film leaves these unanswered, and so must the game: why the child left, and where she is.
    for s in STATES:
        said = everything_said(build_beats(s))
        for claim in ("she died", "she is dead", "was killed", "sent away", "ran away", "prophecy", "chosen one"):
            assert claim not in said, (s.currentNode, claim)
