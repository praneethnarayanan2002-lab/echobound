"""Story state and API contracts. The server is the only place scores are computed."""
from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field

NodeId = Literal["S0", "S1", "S2", "S3", "S4", "E_RESTORE", "E_REMIX", "E_QUIET"]
Mood = Literal["calm", "mysterious", "brave", "hopeful"]
Instrument = Literal["bell", "pad", "pulse"]
MotifId = Literal["little_lantern", "night_window", "river_letter"]
BridgeMethod = Literal["unset", "pulse", "echo"]

MAX_SCORE = 3
TOTAL_SCENES = 6


class ChoiceRecord(BaseModel):
    sequence: int
    nodeId: NodeId
    choiceId: str
    label: str
    trustDelta: int = 0
    resonanceDelta: int = 0
    flags: dict[str, str | bool] = Field(default_factory=dict)


class StoryState(BaseModel):
    trust: int = 0
    resonance: int = 0
    mothRescued: bool = False
    bridgeMethod: BridgeMethod = "unset"
    keeperJoined: bool = False
    crystalBorrowed: bool = False
    askedAboutBell: bool = False
    motifId: MotifId
    motifName: str
    mood: Mood
    preferredInstrument: Instrument
    visitedNodes: list[NodeId] = Field(default_factory=lambda: ["S0"])
    choiceHistory: list[ChoiceRecord] = Field(default_factory=list)
    currentNode: NodeId = "S0"
    stateVersion: int = 1
    endingId: Optional[NodeId] = None


class ChoiceView(BaseModel):
    id: str
    label: str
    hint: str
    kind: Literal["story", "ending"]
    trustDelta: int = 0
    resonanceDelta: int = 0
    effectText: str
    locked: bool = False
    lockReason: Optional[str] = None
    requirement: Optional[str] = None


class TalkLine(BaseModel):
    """One spoken line. `speaker` picks the portrait; `mood` picks its expression."""
    speaker: str
    name: str
    mood: str = "neutral"
    text: str


class TalkReply(BaseModel):
    label: str
    response: TalkLine


class Talk(BaseModel):
    lines: list[TalkLine]
    replies: list[TalkReply] = Field(default_factory=list)
    closing: list[TalkLine] = Field(default_factory=list)


class Memory(BaseModel):
    place: str
    lines: list[str]


class Stair(BaseModel):
    """The low point before the bell: the tune is taken, and comes back."""
    fall: list[str]
    helpers: list[TalkLine] = Field(default_factory=list)
    rise: str
    stand: str


class SceneBeats(BaseModel):
    arrive: str
    talk: Optional[Talk] = None
    memory: Optional[Memory] = None
    stair: Optional[Stair] = None
    after: Optional[str] = None


class SceneView(BaseModel):
    nodeId: NodeId
    title: str
    text: str
    atmosphereLine: str
    sceneNumber: int
    totalScenes: int = TOTAL_SCENES
    source: Literal["preset", "ai"] = "preset"
    mentionedFactIds: list[str] = Field(default_factory=list)
    isEnding: bool = False
    beats: Optional[SceneBeats] = None


class JournalEntry(BaseModel):
    nodeId: NodeId
    title: str
    text: str


class SongLine(BaseModel):
    """One line of the player's song: the part it adds, where it was earned, and its words."""
    part: Literal["melody", "harmony", "rhythm", "voice", "bell"]
    place: str
    layer: str
    text: str
    note: str


class SongView(BaseModel):
    title: str
    lines: list[SongLine]
    complete: bool = False


class RunView(BaseModel):
    runId: str
    status: Literal["active", "finished"]
    state: StoryState
    scene: SceneView
    choices: list[ChoiceView]
    music: dict
    musicSource: Literal["preset", "ai"] = "preset"
    musicLabel: str
    generation: Literal["ready", "pending"] = "ready"
    feedback: Optional[str] = None
    journal: list[JournalEntry] = Field(default_factory=list)
    song: SongView


class CreateRunRequest(BaseModel):
    motifId: MotifId
    motifName: Optional[str] = Field(default=None, max_length=60)
    mood: Mood
    preferredInstrument: Instrument
    requestId: str = Field(min_length=8, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")


class ChoiceRequest(BaseModel):
    choiceId: str = Field(min_length=1, max_length=40, pattern=r"^[a-z_]+$")
    expectedVersion: int = Field(ge=1)
    requestId: str = Field(min_length=8, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")


class PreferencesRequest(BaseModel):
    mood: Optional[Mood] = None
    preferredInstrument: Optional[Instrument] = None


class JourneyLayer(BaseModel):
    location: str
    layer: str
    description: str
    instrument: Optional[Instrument] = None
    present: bool = True


class JourneyView(BaseModel):
    runId: str
    endingId: NodeId
    endingTitle: str
    endingLine: str
    motifId: MotifId
    motifName: str
    motifNotes: str
    keyChoices: list[str]
    layers: list[JourneyLayer]
    trust: int
    resonance: int
    closing: str = "This is the song Lumen remembers."
    song: SongView
    state: StoryState
