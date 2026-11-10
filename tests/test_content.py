"""Authored content: complete, the right length, and consistent with canonical facts."""
from server.content.scenes import ATMOSPHERE, build_journal, build_scene, scene_text
from server.story.catalog import NODES
from server.story.engine import apply_choice, fact_ids, initial_state


def walk(state):
    yield state
    for c in NODES[state.currentNode].choices:
        try:
            new, _, _ = apply_choice(state, c.id)
        except Exception:
            continue
        yield from walk(new)


STATES = [s for m in ("little_lantern", "night_window", "river_letter") for s in walk(initial_state(m, "calm", "bell"))]


def test_all_eight_nodes_have_authored_content_for_every_mood():
    assert set(ATMOSPHERE) == set(NODES) and len(NODES) == 8
    for node, lines in ATMOSPHERE.items():
        assert set(lines) == {"calm", "mysterious", "brave", "hopeful"}
    assert {s.currentNode for s in STATES} == set(NODES)


def test_every_scene_is_80_to_120_words():
    for s in STATES:
        n = len(scene_text(s).split())
        assert 80 <= n <= 120, (s.currentNode, n)


def test_unrescued_moth_is_never_a_companion():
    for s in STATES:
        text = scene_text(s).lower()
        if s.currentNode == "S1":
            continue  # the grove is where the trapped moth is first seen
        if not s.mothRescued:
            assert "moth" not in text, (s.currentNode, text)
        elif s.currentNode != "S0":
            assert "moth" in text, s.currentNode


def test_prose_only_mentions_what_actually_happened():
    for s in STATES:
        text = scene_text(s).lower()
        if s.currentNode in ("S4", "E_RESTORE", "E_REMIX", "E_QUIET"):
            assert ("keeper" in text) == s.keeperJoined
            assert ("crystal" in text) == s.crystalBorrowed
        if s.currentNode in ("E_RESTORE", "E_REMIX"):
            assert ("pulse" in text) == (s.bridgeMethod == "pulse")
            assert ("echo" in text) == (s.bridgeMethod == "echo")
        if s.currentNode == "S3":
            assert ("steady pulse" in text) == (s.bridgeMethod == "pulse")


def test_mentioned_fact_ids_are_a_subset_of_canonical_facts():
    for s in STATES:
        assert set(build_scene(s).mentionedFactIds) <= set(fact_ids(s))


def test_the_station_scene_names_the_chosen_motif_notes():
    assert "A4, C5, E5, D5" in scene_text(initial_state("little_lantern", "calm", "bell"))
    assert "E5, D5, C5, A4" in scene_text(initial_state("night_window", "calm", "bell"))


def test_mood_changes_only_the_atmosphere_line():
    s = initial_state("little_lantern", "calm", "bell")
    a, b = build_scene(s), build_scene(s.model_copy(update={"mood": "brave"}))
    assert a.text == b.text and a.atmosphereLine != b.atmosphereLine


def test_journal_records_each_decision_with_its_score_change():
    s = initial_state("little_lantern", "calm", "bell")
    for cid in ("ask_then_accept", "rescue_moth", "steady_pulse"):
        s, _, _ = apply_choice(s, cid)
    journal = build_journal(s)
    assert [e.nodeId for e in journal] == ["S0", "S1", "S2"]
    assert "stopped listening" in journal[0].text
    assert "Trust +1" in journal[1].text and "Resonance +1" in journal[2].text
