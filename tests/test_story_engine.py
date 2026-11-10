"""Pure story rules: every legal route, the Restore gate, exact effects."""
import pytest

from server.story.catalog import ENDING_IDS, NODES
from server.story.engine import (ChoiceLocked, InvalidChoice, RunFinished, apply_choice,
                                 available_choices, clean_motif_name, initial_state)


def all_routes(state=None, path=()):
    """Depth-first walk of every legal action sequence from S0 to an ending."""
    state = state or initial_state("little_lantern", "calm", "bell")
    if NODES[state.currentNode].is_ending:
        yield path, state
        return
    for view in available_choices(state):
        if view.locked:
            continue
        new_state, _, _ = apply_choice(state, view.id)
        yield from all_routes(new_state, path + (view.id,))


ROUTES = list(all_routes())


def test_there_are_exactly_38_legal_routes():
    assert len(ROUTES) == 38
    # Counting the two equivalent S0 introductions together gives 19.
    assert len({path[1:] for path, _ in ROUTES}) == 19


def test_every_route_reaches_exactly_one_ending_in_six_scenes():
    for path, state in ROUTES:
        assert state.endingId in ENDING_IDS
        assert state.currentNode == state.endingId
        assert len(state.visitedNodes) == 6, path
        assert state.visitedNodes[:5] == ["S0", "S1", "S2", "S3", "S4"]
        assert len(state.choiceHistory) == 5
        assert state.stateVersion == 6


def test_all_three_endings_are_reachable():
    assert {s.endingId for _, s in ROUTES} == set(ENDING_IDS)


def test_remix_and_quiet_are_always_available_at_the_bell():
    for path, _ in ROUTES:
        state = initial_state("little_lantern", "calm", "bell")
        for cid in path[:4]:
            state, _, _ = apply_choice(state, cid)
        views = {v.id: v for v in available_choices(state)}
        assert not views["remix"].locked and not views["quiet"].locked


def test_restore_gate_is_exactly_resonance_2_and_trust_1():
    restore_routes = [(p, s) for p, s in ROUTES if s.endingId == "E_RESTORE"]
    assert len(restore_routes) == 6  # three score combinations, two S0 introductions
    for _, s in restore_routes:
        assert s.resonance >= 2 and s.trust >= 1
    for s1 in ("rescue_moth", "follow_lantern"):
        for s2 in ("steady_pulse", "answer_echo"):
            for s3 in ("ask_keeper", "borrow_crystal"):
                state = initial_state("night_window", "brave", "pad")
                for cid in ("accept_request", s1, s2, s3):
                    state, _, _ = apply_choice(state, cid)
                restore = next(v for v in available_choices(state) if v.id == "restore")
                eligible = state.resonance >= 2 and state.trust >= 1
                assert restore.locked == (not eligible)
                assert restore.requirement == "Requires resonance ≥ 2 and trust ≥ 1"
                if eligible:
                    assert restore.lockReason is None
                    assert apply_choice(state, "restore")[0].endingId == "E_RESTORE"
                else:
                    assert restore.lockReason and ("resonance" in restore.lockReason or "trust" in restore.lockReason)
                    with pytest.raises(ChoiceLocked):
                        apply_choice(state, "restore")


def test_locked_restore_explains_exactly_what_is_missing():
    state = initial_state("little_lantern", "calm", "bell")
    for cid in ("accept_request", "rescue_moth", "answer_echo", "ask_keeper"):
        state, _, _ = apply_choice(state, cid)
    assert (state.trust, state.resonance) == (3, 0)
    restore = next(v for v in available_choices(state) if v.id == "restore")
    assert restore.locked
    assert "2 more resonance" in restore.lockReason
    assert "trust" not in restore.lockReason


@pytest.mark.parametrize("node_path,choice,trust,resonance,flags", [
    ((), "accept_request", 0, 0, {}),
    ((), "ask_then_accept", 0, 0, {"askedAboutBell": True}),
    (("accept_request",), "rescue_moth", 1, 0, {"mothRescued": True}),
    (("accept_request",), "follow_lantern", 0, 1, {"mothRescued": False}),
    (("accept_request", "follow_lantern"), "steady_pulse", 0, 2, {"bridgeMethod": "pulse"}),
    (("accept_request", "follow_lantern"), "answer_echo", 1, 1, {"bridgeMethod": "echo"}),
    (("accept_request", "follow_lantern", "steady_pulse"), "ask_keeper", 1, 2, {"keeperJoined": True, "crystalBorrowed": False}),
    (("accept_request", "follow_lantern", "steady_pulse"), "borrow_crystal", 0, 3, {"crystalBorrowed": True, "keeperJoined": False}),
])
def test_each_choice_has_its_exact_documented_effect(node_path, choice, trust, resonance, flags):
    state = initial_state("river_letter", "hopeful", "pulse")
    for cid in node_path:
        state, _, _ = apply_choice(state, cid)
    new, record, feedback = apply_choice(state, choice)
    assert (new.trust, new.resonance) == (trust, resonance)
    for k, v in flags.items():
        assert getattr(new, k) == v
    assert record.trustDelta == new.trust - state.trust
    assert record.resonanceDelta == new.resonance - state.resonance
    assert feedback


def test_the_worked_playthrough_from_the_blueprint():
    state = initial_state("little_lantern", "mysterious", "bell")
    expected = [("ask_then_accept", 0, 0), ("follow_lantern", 0, 1), ("steady_pulse", 0, 2), ("ask_keeper", 1, 2), ("restore", 1, 2)]
    for cid, trust, resonance in expected:
        state, _, _ = apply_choice(state, cid)
        assert (state.trust, state.resonance) == (trust, resonance)
    assert state.endingId == "E_RESTORE" and state.bridgeMethod == "pulse" and state.keeperJoined


def test_invalid_choices_are_rejected_and_do_not_change_state():
    state = initial_state("little_lantern", "calm", "bell")
    before = state.model_dump()
    for bad in ("rescue_moth", "restore", "nope", ""):
        with pytest.raises(InvalidChoice):
            apply_choice(state, bad)
    assert state.model_dump() == before


def test_no_choice_after_an_ending():
    _, final = ROUTES[0]
    with pytest.raises(RunFinished):
        apply_choice(final, "remix")
    assert available_choices(final) == []


def test_apply_choice_is_pure():
    state = initial_state("little_lantern", "calm", "bell")
    snapshot = state.model_dump()
    apply_choice(state, "accept_request")
    assert state.model_dump() == snapshot


def test_scores_stay_in_bounds_on_every_route():
    for _, s in ROUTES:
        assert 0 <= s.trust <= 3 and 0 <= s.resonance <= 3
        assert s.trust + s.resonance == 3


def test_effects_are_shown_before_confirming():
    state = initial_state("little_lantern", "calm", "bell")
    state, _, _ = apply_choice(state, "accept_request")
    texts = {v.id: v.effectText for v in available_choices(state)}
    assert texts == {"rescue_moth": "+1 trust", "follow_lantern": "+1 resonance"}


@pytest.mark.parametrize("raw,expected", [
    (None, "Little Lantern"), ("", "Little Lantern"), ("   ", "Little Lantern"),
    ("  My   Tune ", "My Tune"), ("<b>x</b>", "bx/b"), ("a" * 80, "a" * 24), ("line\nbreak\x00", "linebreak"),
])
def test_motif_names_are_plain_bounded_text(raw, expected):
    assert clean_motif_name(raw, "little_lantern") == expected
