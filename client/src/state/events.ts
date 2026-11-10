import { Emitter } from '../audio/events';
import type { ChoiceView, NodeId, RunView } from './types';

/** Story moments the presentation layers (scene, vfx, weather, sfx) react to. */
export type GameEvent =
  | { type: 'choice-confirmed'; choice: ChoiceView; nodeId: NodeId; at: { x: number; y: number } | null }
  | { type: 'choice-applied'; choice: ChoiceView; from: NodeId; view: RunView; trustDelta: number; resonanceDelta: number }
  | { type: 'scene-enter'; nodeId: NodeId; from: NodeId | null; view: RunView; resumed: boolean }
  | { type: 'mood-changed'; view: RunView }
  | { type: 'motif-preview'; motifId: string }
  | { type: 'motif-chosen'; motifId: string }
  | { type: 'run-reset' };

export const gameEvents = new Emitter<GameEvent>();
