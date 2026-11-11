import { MOTIFS, type InstrumentId, type MusicPlan, type NoteEvent } from '../shared/music';

export interface FlatNote {
  beat: number;
  instrument: InstrumentId;
  event: NoteEvent;
  /** Position in the motif (0..3) for the bell notes that carry it, else -1 */
  motifIndex: number;
}

/** Flatten a plan into time-ordered notes and tag the four bell notes that carry the motif. */
export function flattenPlan(plan: MusicPlan): FlatNote[] {
  const motif = MOTIFS[plan.motifId];
  const out: FlatNote[] = [];
  for (const track of plan.tracks) {
    let cursor = 0;
    for (const e of [...track.events].sort((a, b) => a.beat - b.beat)) {
      let motifIndex = -1;
      if (track.instrumentId === 'bell' && cursor < 4 && Math.max(...e.midiNotes) === motif.midi[cursor]) motifIndex = cursor++;
      out.push({ beat: e.beat, instrument: track.instrumentId, event: e, motifIndex });
    }
  }
  return out.sort((a, b) => a.beat - b.beat);
}

