"""Authored scenes: the complete preset-only game. Every node, every fact variation.

Prose is assembled from a fixed spine plus sentences that are included only when the
matching canonical fact is true. Nothing here changes state. Every assembled scene is
80-120 words; tests enforce that for every reachable state.
"""
from __future__ import annotations

from ..story.catalog import MOTIFS, NODES
from ..story.engine import fact_ids
from ..story.models import JournalEntry, SceneView, StoryState


def _join(*parts: str) -> str:
    return " ".join(p.strip() for p in parts if p and p.strip())


def _s0(s: StoryState) -> str:
    notes = MOTIFS[s.motifId]["notes"].replace(" → ", ", ")
    return _join(
        "The last train leaves Lumen without a whistle. Steam rolls across the platform and thins,",
        "and the station is quiet in a way that presses on your ears.",
        "Above the town the clouds hang low and heavy. Thunder turns over inside them, and no echo answers.",
        "A conductor waits beneath the dead station bell, holding a lantern that will not stay lit.",
        "\"The great bell lost its last note,\" she says. \"Since then the storm takes every sound we make.\"",
        f"She presses four small lights into your lantern. They chime once: {notes}.",
        "\"Carry this to the tower, Keeper. Please.\"",
    )


def _s1(s: StoryState) -> str:
    return _join(
        "The path into the grove is roofed with leaves, and the first rain comes through them in slow, separate drops.",
        "Lanterns hang from the branches, most of them dark.",
        "Your motif hums in your hand, and the nearest mushrooms answer with a faint glow.",
        "You keep hearing the conductor's words: the bell fell silent the night the town stopped listening to it."
        if s.askedAboutBell else "",
        "Ahead, something small beats against a web of dead light strung between two trunks.",
        "It is a lantern moth, its glow nearly out.",
        "Farther on, one lantern burns brighter than all the rest, steady as a held note, marking the way through.",
        "The wind is rising. You cannot do both.",
    )


def _s2(s: StoryState) -> str:
    opening = (
        "The moth rides the rim of your lantern as you step from the trees, bright as a struck match."
        if s.mothRescued else
        "The lanterns you woke burn in a line behind you as you step out from the trees."
    )
    return _join(
        opening,
        "The storm is waiting. Rain drives sideways across a bridge of glass, and far below the river churns white.",
        "Lightning shows you the far bank, then takes it away.",
        "The bridge has forgotten the rhythm of footsteps; its planks flicker and drift apart.",
        "When you play your motif, the gorge plays it back a moment late and slightly wrong.",
        "A steady pulse might hold the glass together.",
        "Or you could listen, and answer what the echo is trying to say.",
    )


def _s3(s: StoryState) -> str:
    opening = (
        "The keeper hears your steady pulse before she sees your lantern."
        if s.bridgeMethod == "pulse" else
        "The keeper heard the gorge answering you long before you reached her door."
    )
    return _join(
        opening,
        "She lets you into a tower made of windows. Rain sheets down every pane,",
        "and each lightning strike breaks into colors that slide across the floor.",
        "The moth settles on her sleeve as if it has always known her." if s.mothRescued else "",
        "\"I have kept the bell's silence for a long time,\" she says. \"I am tired of keeping it alone.\"",
        "Behind her, on a stand of brass rings, a crystal turns slowly and hums the note beneath your motif.",
        "She would walk with you if you asked. The crystal would come if you took it.",
    )


def _s4(s: StoryState) -> str:
    companion = (
        "The keeper sets her lantern beside yours, and a thread of gold runs between them."
        if s.keeperJoined else
        "The crystal burns cold in your hands, ringing higher with every step."
    )
    return _join(
        "The stair ends inside the storm's eye. Wind howls through the open arches,",
        "and the great bell hangs above you, dark and enormous, waiting.",
        companion,
        "The moth circles the bell once and returns to you." if s.mothRescued else "",
        "Three sigils wake in the floor. One is amber, the shape of the old song.",
        "One is green, a shape no one has drawn before. One is pale as morning and asks for nothing.",
        "Your motif waits on your breath. Whatever you ring now, Lumen will keep.",
    )


def _e_restore(s: StoryState) -> str:
    bridge = (
        "On the bridge the glass planks ring in time with your pulse."
        if s.bridgeMethod == "pulse" else
        "From the gorge the echo answers, and this time it is right."
    )
    companion = (
        "Beside you the keeper laughs and sings her three notes into the bell."
        if s.keeperJoined else
        "The crystal dissolves into the bronze, its work done."
    )
    return _join(
        "Lightning finds the bell, and the bell remembers.",
        "Its first note rolls out over Lumen, and your motif rides inside it, four small lights in one great sound.",
        "The clouds tear open. Window after window catches with lamplight, down the hill and across the water.",
        bridge,
        companion,
        "The moth climbs into the light until you lose it among the stars." if s.mothRescued else "",
        "Below, people come out into the wet streets and stand very still, listening.",
        "The old song is home, and it carries your four notes inside it.",
    )


def _e_remix(s: StoryState) -> str:
    bridge = (
        "Your pulse from the bridge becomes the beat beneath it all."
        if s.bridgeMethod == "pulse" else
        "The echo from the gorge becomes the chorus, half a step behind and perfect."
    )
    companion = (
        "The keeper adds her three notes, grinning like a child."
        if s.keeperJoined else
        "The crystal splits the lightning into a scale."
    )
    return _join(
        "You do not ring the old note. You play your motif into the storm, and the storm shatters.",
        "Thunder breaks into rhythm. Rain falls as colored fragments,",
        "and each one that lands is a note the town has never heard. Roofs change color where they strike.",
        bridge,
        companion,
        "The moth darts through the falling notes and scatters them." if s.mothRescued else "",
        "The great bell hangs silent above you, and no one minds.",
        "Lumen has a song again, and it is entirely new.",
    )


def _e_quiet(s: StoryState) -> str:
    companion = (
        "The keeper sits beside you on the stair and says nothing, which is exactly right."
        if s.keeperJoined else
        "You set the crystal on the sill, where it catches the first light without a sound."
    )
    return _join(
        "You lower your lantern and let the bell rest. The wind hears it first and dies away.",
        "The rain thins to single drops, each one landing with its own small sound.",
        "The clouds part on a pale, soft dawn.",
        "Below, a door opens. A kettle starts. Someone sweeps a step.",
        companion,
        "The moth folds its wings on your shoulder and dims to an ember." if s.mothRescued else "",
        "Your motif is still there if you listen: four notes, very quiet,",
        "in the things the town does every morning.",
    )


_BUILDERS = {
    "S0": _s0, "S1": _s1, "S2": _s2, "S3": _s3, "S4": _s4,
    "E_RESTORE": _e_restore, "E_REMIX": _e_remix, "E_QUIET": _e_quiet,
}

# One atmospheric line per node and mood. Changing mood swaps only this line and the arrangement.
ATMOSPHERE: dict[str, dict[str, str]] = {
    "S0": {
        "calm": "A single bell note hangs in the steam and takes its time.",
        "mysterious": "A single bell note rings somewhere above the clouds.",
        "brave": "A single bell note stands its ground against the thunder.",
        "hopeful": "A single bell note lifts, small and sure.",
    },
    "S1": {
        "calm": "A soft pad settles under the bell like moss.",
        "mysterious": "A soft pad breathes between the trunks.",
        "brave": "A soft pad gathers behind the bell and pushes.",
        "hopeful": "A soft pad warms the dark between the lanterns.",
    },
    "S2": {
        "calm": "The music holds level while the storm leans on it.",
        "mysterious": "The music thins until the echo is half of it.",
        "brave": "The music squares its shoulders into the rain.",
        "hopeful": "The music reaches for the far bank.",
    },
    "S3": {
        "calm": "Every pane hums one quiet note.",
        "mysterious": "Something in the glass is listening back.",
        "brave": "The tower rings like a struck glass.",
        "hopeful": "Light and sound slide over the floor together.",
    },
    "S4": {
        "calm": "Inside the eye, your theme is the only still thing.",
        "mysterious": "Your theme circles the dark bell and waits.",
        "brave": "Your theme stands in the wind and does not bend.",
        "hopeful": "Your theme rises toward the bell as if it knows the way.",
    },
    "E_RESTORE": {m: "The full arrangement plays: bell, pad, and pulse together." for m in ("calm", "mysterious", "brave", "hopeful")},
    "E_REMIX": {m: "Your four notes land off the beat, and the rain keeps time." for m in ("calm", "mysterious", "brave", "hopeful")},
    "E_QUIET": {m: "Almost silence. Four soft notes, far apart." for m in ("calm", "mysterious", "brave", "hopeful")},
}


def scene_text(state: StoryState, node_id: str | None = None) -> str:
    return _BUILDERS[node_id or state.currentNode](state)


def build_scene(state: StoryState) -> SceneView:
    node = NODES[state.currentNode]
    return SceneView(
        nodeId=node.id,  # type: ignore[arg-type]
        title=node.title,
        text=scene_text(state),
        atmosphereLine=ATMOSPHERE[node.id][state.mood],
        sceneNumber=node.scene_number,
        source="preset",
        mentionedFactIds=fact_ids(state),
        isEnding=node.is_ending,
    )


_JOURNAL_LINES = {
    "accept_request": "At the Silent Station you accepted the conductor's request and received the motif.",
    "ask_then_accept": "At the Silent Station you asked about the bell. It fell silent the night the town stopped listening. Then you accepted the motif.",
    "rescue_moth": "In the Lantern Grove you freed the lantern moth. It travels with you now.",
    "follow_lantern": "In the Lantern Grove you followed the strongest lantern, and the others woke behind you.",
    "steady_pulse": "On the Echo Bridge you played a steady pulse and the glass held.",
    "answer_echo": "On the Echo Bridge you listened to the gorge and answered its echo.",
    "ask_keeper": "In the Glass Tower you asked the keeper to join you. She said yes.",
    "borrow_crystal": "In the Glass Tower you borrowed the resonance crystal.",
    "restore": "At the Heart of the Bell you restored the remembered song.",
    "remix": "At the Heart of the Bell you made a song no one had heard.",
    "quiet": "At the Heart of the Bell you let the bell rest.",
}


def build_journal(state: StoryState) -> list[JournalEntry]:
    entries: list[JournalEntry] = []
    for rec in state.choiceHistory:
        line = _JOURNAL_LINES[rec.choiceId]
        deltas = []
        if rec.trustDelta:
            deltas.append(f"Trust +{rec.trustDelta}")
        if rec.resonanceDelta:
            deltas.append(f"Resonance +{rec.resonanceDelta}")
        if deltas:
            line = f"{line} ({', '.join(deltas)}.)"
        entries.append(JournalEntry(nodeId=rec.nodeId, title=NODES[rec.nodeId].title, text=line))
    return entries


KEY_CHOICE_LINES = {
    "rescue_moth": "You freed the lantern moth",
    "follow_lantern": "You followed the strongest lantern",
    "steady_pulse": "You held the bridge with a steady pulse",
    "answer_echo": "You answered the bridge's echo",
    "ask_keeper": "You asked the keeper to walk with you",
    "borrow_crystal": "You borrowed the resonance crystal",
}

ENDING_LINES = {
    "E_RESTORE": "The old bell rings again, and your motif is woven into its song.",
    "E_REMIX": "Lumen keeps a new song, made from the storm and your four notes.",
    "E_QUIET": "The bell rests, and Lumen listens to its own small sounds.",
}
