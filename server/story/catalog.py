"""The authored node catalog. Eight nodes, exact effects. Blueprint section 6."""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Optional

RESTORE_MIN_RESONANCE = 2
RESTORE_MIN_TRUST = 1


@dataclass(frozen=True)
class Choice:
    id: str
    label: str
    hint: str
    next_node: str
    trust: int = 0
    resonance: int = 0
    flags: dict = field(default_factory=dict)
    kind: str = "story"
    feedback: str = ""
    requires_resonance: int = 0
    requires_trust: int = 0


@dataclass(frozen=True)
class Node:
    id: str
    title: str
    scene_number: int
    choices: tuple[Choice, ...] = ()
    is_ending: bool = False


NODES: dict[str, Node] = {
    "S0": Node("S0", "The Silent Station", 1, (
        Choice("accept_request", "Accept the conductor's request",
               "Take the motif and set out.", "S1",
               feedback="You carry the motif now. A single bell holds it."),
        Choice("ask_then_accept", "Ask about the bell, then accept",
               "Learn what was lost. Adds a journal note only.", "S1",
               flags={"askedAboutBell": True},
               feedback="The conductor tells you how the last note fell silent. You carry the motif now."),
    )),
    "S1": Node("S1", "The Lantern Grove", 2, (
        Choice("rescue_moth", "Rescue the moth",
               "Lift the wet leaf and free the lantern moth.", "S2",
               trust=1, flags={"mothRescued": True},
               feedback="The moth circles your lantern and stays. A warm pad joins your theme."),
        Choice("follow_lantern", "Follow the strongest lantern",
               "Let the brightest light lead you through.", "S2",
               resonance=1,
               feedback="Lantern after lantern wakes along the path. A soft pad joins your theme."),
    )),
    "S2": Node("S2", "The Echo Bridge", 3, (
        Choice("steady_pulse", "Play a steady pulse",
               "Tap four even beats and give the glass boards something to hold.", "S3",
               resonance=1, flags={"bridgeMethod": "pulse"},
               feedback="A steady pulse now follows your theme. The glass boards hold."),
        Choice("answer_echo", "Listen and answer its echo",
               "Send your notes across the gorge and wait for what returns.", "S3",
               trust=1, flags={"bridgeMethod": "echo"},
               feedback="Your notes come back changed. An echo now answers your theme."),
    )),
    "S3": Node("S3", "The Glass Tower", 4, (
        Choice("ask_keeper", "Ask the keeper to join you",
               "Invite him to climb the stair beside you.", "S4",
               trust=1, flags={"keeperJoined": True},
               feedback="The keeper's three-note answer joins your motif."),
        Choice("borrow_crystal", "Borrow the resonance crystal",
               "Lift the crystal from its cradle to strengthen the bell.", "S4",
               resonance=1, flags={"crystalBorrowed": True},
               feedback="The crystal hums in your hand. High glints ring over your theme."),
    )),
    "S4": Node("S4", "The Heart of the Bell", 5, (
        Choice("restore", "Restore the remembered song",
               "Ring the old bell with your motif woven in.", "E_RESTORE", kind="ending",
               requires_resonance=RESTORE_MIN_RESONANCE, requires_trust=RESTORE_MIN_TRUST,
               feedback="The bell remembers."),
        Choice("remix", "Create a new town song",
               "Let the storm break into something new.", "E_REMIX", kind="ending",
               feedback="Lumen learns a new song."),
        Choice("quiet", "Let the bell rest",
               "Choose the gentle morning and its small sounds.", "E_QUIET", kind="ending",
               feedback="The bell rests. The town listens."),
    )),
    "E_RESTORE": Node("E_RESTORE", "The Remembered Song", 6, is_ending=True),
    "E_REMIX": Node("E_REMIX", "A Song No One Has Heard", 6, is_ending=True),
    "E_QUIET": Node("E_QUIET", "The Gentle Morning", 6, is_ending=True),
}

ENDING_IDS = ("E_RESTORE", "E_REMIX", "E_QUIET")

MOTIFS = {
    "little_lantern": {"name": "Little Lantern", "midi": [69, 72, 76, 74], "notes": "A4 → C5 → E5 → D5"},
    "night_window": {"name": "Night Window", "midi": [76, 74, 72, 69], "notes": "E5 → D5 → C5 → A4"},
    "river_letter": {"name": "River Letter", "midi": [69, 74, 76, 72], "notes": "A4 → D5 → E5 → C5"},
}


def find_choice(node_id: str, choice_id: str) -> Optional[Choice]:
    for c in NODES[node_id].choices:
        if c.id == choice_id:
            return c
    return None
