"""The player's song: one line per place, eight syllables each, true to the choices made."""
from server.content.song import BELL, HARMONY, MELODY, RHYTHM, SYLLABLES_PER_LINE, VOICE, build_song, syllables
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


STATES = [s for m in MELODY for s in walk(initial_state(m, "calm", "bell"))]
ENDED = [s for s in STATES if s.endingId]


def test_every_authored_line_has_exactly_eight_syllables():
    texts = list(MELODY.values()) + [v[0] for v in HARMONY.values()] + [v[0] for v in RHYTHM.values()]
    texts += [v[0] for v in VOICE.values()] + [v[1] for v in BELL.values()]
    assert len(texts) == 12
    for t in texts:
        assert len(syllables(t)) == SYLLABLES_PER_LINE, t


def test_the_song_grows_by_one_line_per_place():
    expected = {"S0": 1, "S1": 1, "S2": 2, "S3": 3, "S4": 4, "E_RESTORE": 5, "E_REMIX": 5, "E_QUIET": 5}
    for s in STATES:
        song = build_song(s)
        assert len(song.lines) == expected[s.currentNode], s.currentNode
        assert [l.part for l in song.lines] == ["melody", "harmony", "rhythm", "voice", "bell"][: len(song.lines)]
        assert song.complete == (s.endingId is not None)


def test_a_finished_song_tells_the_truth_about_the_journey():
    assert len(ENDED) == 3 * 38
    for s in ENDED:
        by_part = {l.part: l for l in build_song(s).lines}
        assert by_part["melody"].layer == s.motifId
        assert by_part["harmony"].layer == ("moth" if s.mothRescued else "lantern")
        assert by_part["rhythm"].layer == s.bridgeMethod
        assert by_part["voice"].layer == ("keeper" if s.keeperJoined else "crystal")
        assert by_part["bell"].layer == {"E_RESTORE": "restore", "E_REMIX": "remix", "E_QUIET": "quiet"}[s.endingId]
        # The keeper is only sung about when he came along, and the crystal only when it was taken.
        words = " ".join(l.text for l in by_part.values()).lower()
        assert ("two voi-ces" in words) == s.keeperJoined
        assert ("crys-tal" in words) == (not s.keeperJoined)
        assert ("wings" in words) == s.mothRescued


def test_titles_name_the_motif_and_the_ending():
    for s in ENDED:
        title = build_song(s).title
        assert s.motifName in title and "unfinished" not in title
    assert "unfinished" in build_song(initial_state("night_window", "calm", "bell")).title
