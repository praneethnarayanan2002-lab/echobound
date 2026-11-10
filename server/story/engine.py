"""Pure story transition functions. No I/O, no randomness, no hidden rules."""
from __future__ import annotations

import re
from typing import Optional

from .catalog import MOTIFS, NODES, Choice, find_choice
from .models import MAX_SCORE, ChoiceRecord, ChoiceView, StoryState


class StoryError(Exception):
    code = "story_error"

    def __init__(self, message: str):
        super().__init__(message)
        self.message = message


class InvalidChoice(StoryError):
    code = "invalid_choice"


class ChoiceLocked(StoryError):
    code = "choice_locked"


class RunFinished(StoryError):
    code = "run_finished"


_CONTROL = re.compile(r"[\x00-\x1f\x7f<>]")


def clean_motif_name(raw: Optional[str], motif_id: str) -> str:
    """Motif names are player-supplied plain text: trimmed, bounded, never markup."""
    default = MOTIFS[motif_id]["name"]
    if not raw:
        return default
    name = _CONTROL.sub("", raw).strip()
    name = re.sub(r"\s+", " ", name)[:24].strip()
    return name or default


def initial_state(motif_id: str, mood: str, instrument: str, motif_name: Optional[str] = None) -> StoryState:
    return StoryState(
        motifId=motif_id,
        motifName=clean_motif_name(motif_name, motif_id),
        mood=mood,
        preferredInstrument=instrument,
    )


def lock_reason(state: StoryState, choice: Choice) -> Optional[str]:
    """Why a choice is unavailable, in words the player can act on. None means available."""
    missing: list[str] = []
    if state.resonance < choice.requires_resonance:
        need = choice.requires_resonance - state.resonance
        missing.append(f"{need} more resonance (you have {state.resonance} of {choice.requires_resonance})")
    if state.trust < choice.requires_trust:
        need = choice.requires_trust - state.trust
        missing.append(f"{need} more trust (you have {state.trust} of {choice.requires_trust})")
    if not missing:
        return None
    return "The old bell needs " + " and ".join(missing) + "."


def effect_text(choice: Choice) -> str:
    parts: list[str] = []
    if choice.trust:
        parts.append(f"+{choice.trust} trust")
    if choice.resonance:
        parts.append(f"+{choice.resonance} resonance")
    if choice.kind == "ending":
        return "Ends the journey"
    if not parts:
        return "Journal note only" if choice.flags.get("askedAboutBell") else "No score change"
    return ", ".join(parts)


def available_choices(state: StoryState) -> list[ChoiceView]:
    node = NODES[state.currentNode]
    out: list[ChoiceView] = []
    for c in node.choices:
        reason = lock_reason(state, c)
        requirement = None
        if c.requires_resonance or c.requires_trust:
            requirement = f"Requires resonance ≥ {c.requires_resonance} and trust ≥ {c.requires_trust}"
        out.append(ChoiceView(
            id=c.id, label=c.label, hint=c.hint, kind=c.kind,  # type: ignore[arg-type]
            trustDelta=c.trust, resonanceDelta=c.resonance,
            effectText=effect_text(c), locked=reason is not None, lockReason=reason,
            requirement=requirement,
        ))
    return out


def apply_choice(state: StoryState, choice_id: str) -> tuple[StoryState, ChoiceRecord, str]:
    """Apply one authored choice exactly once. Returns (new_state, record, feedback)."""
    node = NODES[state.currentNode]
    if node.is_ending:
        raise RunFinished("This journey has already ended.")
    choice = find_choice(node.id, choice_id)
    if choice is None:
        raise InvalidChoice(f"'{choice_id}' is not a choice at {node.title}.")
    reason = lock_reason(state, choice)
    if reason:
        raise ChoiceLocked(reason)

    new = state.model_copy(deep=True)
    new.trust = min(MAX_SCORE, new.trust + choice.trust)
    new.resonance = min(MAX_SCORE, new.resonance + choice.resonance)
    for key, value in choice.flags.items():
        setattr(new, key, value)
    new.currentNode = choice.next_node  # type: ignore[assignment]
    new.visitedNodes.append(choice.next_node)  # type: ignore[arg-type]
    new.stateVersion += 1
    if NODES[choice.next_node].is_ending:
        new.endingId = choice.next_node  # type: ignore[assignment]

    record = ChoiceRecord(
        sequence=len(state.choiceHistory) + 1,
        nodeId=node.id,  # type: ignore[arg-type]
        choiceId=choice.id,
        label=choice.label,
        trustDelta=new.trust - state.trust,
        resonanceDelta=new.resonance - state.resonance,
        flags=dict(choice.flags),
    )
    new.choiceHistory.append(record)

    bits: list[str] = []
    if record.resonanceDelta:
        bits.append(f"Resonance increased to {new.resonance}.")
    if record.trustDelta:
        bits.append(f"Trust increased to {new.trust}.")
    bits.append(choice.feedback)
    return new, record, " ".join(b for b in bits if b)


def fact_ids(state: StoryState) -> list[str]:
    """Canonical facts that prose is allowed to mention."""
    facts: list[str] = []
    if state.askedAboutBell:
        facts.append("asked_about_bell")
    if "S2" in state.visitedNodes:
        facts.append("moth_rescued" if state.mothRescued else "followed_lantern")
    if state.bridgeMethod == "pulse":
        facts.append("bridge_pulse")
    elif state.bridgeMethod == "echo":
        facts.append("bridge_echo")
    if state.keeperJoined:
        facts.append("keeper_joined")
    if state.crystalBorrowed:
        facts.append("crystal_borrowed")
    return facts
