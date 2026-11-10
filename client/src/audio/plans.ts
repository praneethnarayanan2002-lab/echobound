import { MOTIFS, type MotifId, type Mood, type MusicPlan, type NoteEvent, type Track } from '../shared/music';

/**
 * Prepared arrangements, built from the chosen motif. These are the client-side
 * fallbacks: if a server plan is missing or fails validation, one of these plays.
 * The server holds the same recipes in server/music/presets.py.
 */

export type ArrangementId = 'solo_bell' | 'bell_pad' | 'full' | 'finale' | 'remix' | 'quiet';

const ev = (beat: number, midi: number | number[], durationBeats: number, velocity: number): NoteEvent => ({
  beat,
  midiNotes: Array.isArray(midi) ? midi : [midi],
  durationBeats,
  velocity,
});

function leadEvents(motif: number[], mood: Mood, dense: boolean): NoteEvent[] {
  const [a, b, c, d] = motif;
  switch (mood) {
    case 'calm':
      return [ev(0, a, 2, 0.4), ev(4, b, 2, 0.38), ev(8, c, 2, 0.42), ev(12, d, 3, 0.36)];
    case 'mysterious':
      // Sparse, higher answering note where the range allows.
      return [ev(0, a, 1.5, 0.4), ev(3, b, 1, 0.34), ev(8, c, 1.5, 0.42), ev(11, d, 2, 0.34),
        ...(dense ? [ev(14.5, a + 12 <= 81 ? a + 12 : a, 1, 0.22)] : [])];
    case 'brave':
      return [ev(0, a, 1, 0.5), ev(2, b, 1, 0.48), ev(4, c, 1, 0.52), ev(6, d, 2, 0.48),
        ev(8, a, 1, 0.46), ev(10, b, 1, 0.46), ev(12, c, 1, 0.5), ev(14, d, 2, 0.46)];
    case 'hopeful':
      return [ev(0, a, 1, 0.45), ev(2, b, 1, 0.45), ev(4, c, 1.5, 0.5), ev(6, d, 2, 0.42),
        ...(dense ? [ev(10, c, 1, 0.36), ev(12, d, 1, 0.38), ev(14, c, 2, 0.34)] : [ev(12, d, 2, 0.36)])];
  }
}

function padEvents(mood: Mood, warm: boolean): NoteEvent[] {
  // Am7-ish / C6-ish clusters, all inside the pentatonic set and pad range 57..76.
  const v = mood === 'calm' ? 0.26 : mood === 'brave' ? 0.34 : 0.3;
  if (warm) {
    return [ev(0, [57, 64, 69], 4, v), ev(4, [60, 64, 67], 4, v), ev(8, [62, 67, 69], 4, v), ev(12, [57, 60, 64], 4, v)];
  }
  return [ev(0, [57, 64], 4, v), ev(8, [60, 67], 4, v)];
}

function pulseEvents(mood: Mood, drive: boolean): NoteEvent[] {
  const v = mood === 'brave' ? 0.5 : mood === 'calm' ? 0.3 : 0.4;
  if (drive) {
    const out: NoteEvent[] = [];
    for (let bar = 0; bar < 4; bar++) {
      const root = bar === 1 ? 48 : bar === 2 ? 50 : 45;
      out.push(ev(bar * 4, root, 0.5, v), ev(bar * 4 + 1, root, 0.5, v * 0.7), ev(bar * 4 + 2, root, 0.5, v * 0.85), ev(bar * 4 + 3, root, 0.5, v * 0.7));
    }
    return out;
  }
  return [ev(0, 45, 0.5, v), ev(4, 45, 0.5, v * 0.8), ev(8, 45, 0.5, v), ev(12, 45, 0.5, v * 0.8)];
}

export function buildPlan(motifId: MotifId, mood: Mood, arrangement: ArrangementId): MusicPlan {
  const motif = MOTIFS[motifId].midi;
  const tracks: Track[] = [];
  const bell = (dense: boolean, gainDb: number): Track => ({ instrumentId: 'bell', gainDb, events: leadEvents(motif, mood, dense) });

  switch (arrangement) {
    case 'solo_bell':
      tracks.push(bell(false, -15));
      break;
    case 'bell_pad':
      tracks.push(bell(false, -15), { instrumentId: 'pad', gainDb: -19, events: padEvents(mood, false) });
      break;
    case 'full':
      tracks.push(bell(true, -14), { instrumentId: 'pad', gainDb: -18, events: padEvents(mood, true) },
        { instrumentId: 'pulse', gainDb: -16, events: pulseEvents(mood, false) });
      break;
    case 'finale':
      tracks.push(bell(true, -13), { instrumentId: 'pad', gainDb: -16, events: padEvents('hopeful', true) },
        { instrumentId: 'pulse', gainDb: -15, events: pulseEvents('brave', true).filter((_, i) => i % 2 === 0) });
      break;
    case 'remix': {
      // Same pitch order, displaced rhythm: the motif lands off the beat and the pulse leads.
      const [a, b, c, d] = motif;
      tracks.push(
        { instrumentId: 'bell', gainDb: -14, events: [ev(0.5, a, 0.75, 0.5), ev(2.5, b, 0.75, 0.46), ev(3.5, c, 1, 0.5), ev(6, d, 1.5, 0.44),
          ev(8.5, a, 0.5, 0.42), ev(9.5, b, 0.5, 0.42), ev(11, c, 1, 0.5), ev(13.5, d, 2, 0.44)] },
        { instrumentId: 'pad', gainDb: -19, events: [ev(0, [60, 67], 2, 0.3), ev(6, [62, 69], 2, 0.3), ev(8, [57, 64], 2, 0.3), ev(14, [60, 67], 2, 0.28)] },
        { instrumentId: 'pulse', gainDb: -15, events: [0, 1.5, 3, 4, 5.5, 7, 8, 9.5, 11, 12, 13.5, 15].map((bt, i) => ev(bt, i % 3 === 0 ? 45 : 52, 0.5, i % 3 === 0 ? 0.5 : 0.36)) },
      );
      break;
    }
    case 'quiet': {
      const [a, b, c, d] = motif;
      tracks.push(
        { instrumentId: 'bell', gainDb: -20, events: [ev(0, a, 3, 0.26), ev(4, b, 3, 0.22), ev(8, c, 3, 0.24), ev(12, d, 4, 0.2)] },
        { instrumentId: 'pad', gainDb: -24, events: [ev(0, [57, 64], 4, 0.2), ev(8, [60, 67], 4, 0.18)] },
      );
      break;
    }
  }
  return { schemaVersion: 1, mood, bpm: 88, meter: '4/4', scaleId: 'a_minor_pentatonic', bars: 4, motifId, tracks, transition: 'next_bar_crossfade' };
}
