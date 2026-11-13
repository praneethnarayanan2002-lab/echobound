"""The song the player writes by playing.

Every place adds one part and one line. The words are authored here, one line per choice,
each exactly eight syllables so any combination can be sung to the same phrase shape.
Syllables inside a word are split with a hyphen: the client sings one note per syllable.
Nothing here changes state; the song is a reading of the committed story.
"""
from __future__ import annotations

from ..story.models import SongLine, SongView, StoryState

SYLLABLES_PER_LINE = 8

MELODY = {
    "little_lantern": "A lit-tle lan-tern lights my way",
    "night_window": "One win-dow burn-ing in the night",
    "river_letter": "A let-ter car-ried by the stream",
}

HARMONY = {
    "moth": ("I stopped to free the small-est wings", "A soft, high harmony from the moth you freed."),
    "lantern": ("I chased the bright-est flame a-head", "Warm chords from the lantern you followed."),
}

RHYTHM = {
    "pulse": ("My stead-y heart-beat built the bridge", "The steady pulse that held the bridge."),
    "echo": ("I heard the ech-o, sang it back", "The bridge's echo, answering each phrase."),
}

VOICE = {
    "keeper": ("Two voi-ces climb-ing up the stair", "The keeper sings beneath you, a duet."),
    "crystal": ("A bor-rowed crys-tal holds the tune", "The crystal rings above you like a choir."),
}

BELL = {
    "E_RESTORE": ("restore", "And Lu-men sings its song a-gain", "The great bell lands the last note where it always was."),
    "E_REMIX": ("remix", "And Lu-men learns a brand new song", "The old bell stays silent. The storm takes the last note somewhere new."),
    "E_QUIET": ("quiet", "And Lu-men rests, the bell can sleep", "The bell stays still. The last note is left soft, like a lullaby."),
}

TITLES = {"E_RESTORE": "{name}, Remembered", "E_REMIX": "{name}, Made New", "E_QUIET": "Lullaby for {name}"}


def syllables(text: str) -> list[str]:
    """The sung syllables of a line, in order, without punctuation."""
    out: list[str] = []
    for word in text.split():
        for part in word.split("-"):
            clean = part.strip(",.!?;:")
            if clean:
                out.append(clean)
    return out


def build_song(state: StoryState) -> SongView:
    visited = set(state.visitedNodes)
    lines = [SongLine(part="melody", place="Station", layer=state.motifId, text=MELODY[state.motifId],
                      note="Your four notes, the tune everything else is built on.")]
    # A part joins once its choice has been made, which is once the next place has been reached.
    if "S2" in visited:
        layer = "moth" if state.mothRescued else "lantern"
        lines.append(SongLine(part="harmony", place="Lantern Grove", layer=layer, text=HARMONY[layer][0], note=HARMONY[layer][1]))
    if state.bridgeMethod != "unset":
        layer = state.bridgeMethod
        lines.append(SongLine(part="rhythm", place="Echo Bridge", layer=layer, text=RHYTHM[layer][0], note=RHYTHM[layer][1]))
    if "S4" in visited:
        layer = "keeper" if state.keeperJoined else "crystal"
        lines.append(SongLine(part="voice", place="Glass Tower", layer=layer, text=VOICE[layer][0], note=VOICE[layer][1]))
    if state.endingId in BELL:
        layer, text, note = BELL[state.endingId]
        lines.append(SongLine(part="bell", place="Heart of the Bell", layer=layer, text=text, note=note))
        title = TITLES[state.endingId].format(name=state.motifName)
    else:
        title = f"{state.motifName} (unfinished)"
    return SongView(title=title, lines=lines, complete=state.endingId is not None)
