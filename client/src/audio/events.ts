import type { InstrumentId } from '../shared/music';

/** A note that just sounded. Emitted on the draw clock so visuals can react on time. */
export interface NoteVisualEvent {
  instrument: InstrumentId;
  midi: number[];
  velocity: number;
  durationBeats: number;
  beat: number;
  /** Index of this note in the motif order when it is a bell note (0..3), else -1 */
  motifIndex: number;
  /** Audio-context time the note sounds at (0 in quiet mode) */
  audioTime: number;
  /** True for a motif preview outside the running arrangement */
  preview?: boolean;
}

type Listener<T> = (e: T) => void;

export class Emitter<T> {
  private listeners = new Set<Listener<T>>();
  on(fn: Listener<T>): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  emit(e: T) {
    for (const fn of this.listeners) fn(e);
  }
  clear() {
    this.listeners.clear();
  }
}
