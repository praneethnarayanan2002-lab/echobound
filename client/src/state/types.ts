import type { InstrumentId, Mood, MotifId, MusicPlan } from '../shared/music';

export type NodeId = 'S0' | 'S1' | 'S2' | 'S3' | 'S4' | 'E_RESTORE' | 'E_REMIX' | 'E_QUIET';

export interface ChoiceRecord {
  sequence: number;
  nodeId: NodeId;
  choiceId: string;
  label: string;
  trustDelta: number;
  resonanceDelta: number;
}

export interface StoryState {
  trust: number;
  resonance: number;
  mothRescued: boolean;
  bridgeMethod: 'unset' | 'pulse' | 'echo';
  keeperJoined: boolean;
  crystalBorrowed: boolean;
  askedAboutBell: boolean;
  motifId: MotifId;
  motifName: string;
  mood: Mood;
  preferredInstrument: InstrumentId;
  visitedNodes: NodeId[];
  choiceHistory: ChoiceRecord[];
  currentNode: NodeId;
  stateVersion: number;
  endingId: NodeId | null;
}

export interface ChoiceView {
  id: string;
  label: string;
  hint: string;
  kind: 'story' | 'ending';
  trustDelta: number;
  resonanceDelta: number;
  effectText: string;
  locked: boolean;
  lockReason: string | null;
  requirement: string | null;
}

export interface TalkLine { speaker: string; name: string; mood: string; text: string }
export interface TalkReply { label: string; response: TalkLine }
export interface Talk { lines: TalkLine[]; replies: TalkReply[]; closing: TalkLine[] }
export interface Memory { place: string; lines: string[] }
export interface Stair { fall: string[]; helpers: TalkLine[]; rise: string; stand: string }
export interface SceneBeats { arrive: string; talk: Talk | null; memory: Memory | null; stair: Stair | null; after: string | null }

export interface SceneView {
  nodeId: NodeId;
  title: string;
  text: string;
  atmosphereLine: string;
  sceneNumber: number;
  totalScenes: number;
  source: 'preset' | 'ai';
  isEnding: boolean;
  /** The beats around the choice. Absent on scenes saved before they existed. */
  beats?: SceneBeats | null;
}

export interface JournalEntry { nodeId: NodeId; title: string; text: string }

export interface SongLine { part: 'melody' | 'harmony' | 'rhythm' | 'voice' | 'bell'; place: string; layer: string; text: string; note: string }
export interface SongView { title: string; lines: SongLine[]; complete: boolean }

export interface RunView {
  runId: string;
  status: 'active' | 'finished';
  state: StoryState;
  scene: SceneView;
  choices: ChoiceView[];
  music: MusicPlan;
  musicSource: 'preset' | 'ai';
  musicLabel: string;
  generation: 'ready' | 'pending';
  feedback: string | null;
  journal: JournalEntry[];
  song: SongView;
}

export interface JourneyLayer {
  location: string;
  layer: string;
  description: string;
  instrument: InstrumentId | null;
  present: boolean;
}

export interface JourneyView {
  runId: string;
  endingId: NodeId;
  endingTitle: string;
  endingLine: string;
  motifId: MotifId;
  motifName: string;
  motifNotes: string;
  keyChoices: string[];
  layers: JourneyLayer[];
  trust: number;
  resonance: number;
  closing: string;
  song: SongView;
  state: StoryState;
}
