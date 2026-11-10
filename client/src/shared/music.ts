/**
 * Music contracts shared by the client and (mirrored in Python on) the server.
 * Blueprint section 8 is the source of truth for every limit here.
 */

export type InstrumentId = 'bell' | 'pad' | 'pulse';
export type Mood = 'calm' | 'mysterious' | 'brave' | 'hopeful';
export type MotifId = 'little_lantern' | 'night_window' | 'river_letter';
export type Transition = 'immediate' | 'next_bar_crossfade';

export interface NoteEvent {
  beat: number;          // quarter-note beats from loop start, grid of 0.25
  midiNotes: number[];   // approved scale only, within the instrument's range
  durationBeats: number; // 0.25 .. 4
  velocity: number;      // 0.15 .. 0.60
}

export interface Track {
  instrumentId: InstrumentId;
  gainDb: number;        // -30 .. -12
  events: NoteEvent[];
}

export interface MusicPlan {
  schemaVersion: 1;
  mood: Mood;
  bpm: 88;
  meter: '4/4';
  scaleId: 'a_minor_pentatonic';
  bars: 4;
  motifId: MotifId;
  tracks: Track[];
  transition: Transition;
}

export const BPM = 88;
export const BEATS_PER_LOOP = 16;
export const SECONDS_PER_BEAT = 60 / BPM;
export const LOOP_SECONDS = SECONDS_PER_BEAT * BEATS_PER_LOOP;

export const LIMITS = {
  maxTracks: 3,
  maxEvents: 32,
  maxVoices: 6,
  beatGrid: 0.25,
  minDuration: 0.25,
  maxDuration: 4,
  minGainDb: -30,
  maxGainDb: -12,
  minVelocity: 0.15,
  maxVelocity: 0.6,
} as const;

/** A minor pentatonic pitch classes: A C D E G */
export const SCALE_PITCH_CLASSES = new Set([9, 0, 2, 4, 7]);

export const PITCH_RANGES: Record<InstrumentId, [number, number]> = {
  bell: [69, 81],
  pad: [57, 76],
  pulse: [45, 57],
};

export interface Motif {
  id: MotifId;
  name: string;
  midi: [number, number, number, number];
  noteNames: string;
}

export const MOTIFS: Record<MotifId, Motif> = {
  little_lantern: { id: 'little_lantern', name: 'Little Lantern', midi: [69, 72, 76, 74], noteNames: 'A4 → C5 → E5 → D5' },
  night_window: { id: 'night_window', name: 'Night Window', midi: [76, 74, 72, 69], noteNames: 'E5 → D5 → C5 → A4' },
  river_letter: { id: 'river_letter', name: 'River Letter', midi: [69, 74, 76, 72], noteNames: 'A4 → D5 → E5 → C5' },
};

/** Fixed colors for the four motif notes (index = note position in the motif). */
export const NOTE_COLORS = [0x5ef3ff, 0xffb84a, 0xff5fa8, 0x8dff9a] as const;

export interface ValidationResult {
  ok: boolean;
  errors: string[];
}

function isFiniteNumber(n: unknown): n is number {
  return typeof n === 'number' && Number.isFinite(n);
}

/**
 * Hard validation of a music plan. Mirrors server/music/validator.py.
 * Anything that fails here is replaced by a prepared plan; it is never "fixed up".
 */
export function validatePlan(plan: unknown, expectedMotif?: MotifId): ValidationResult {
  const errors: string[] = [];
  if (!plan || typeof plan !== 'object') return { ok: false, errors: ['plan is not an object'] };
  const p = plan as Partial<MusicPlan>;

  if (p.schemaVersion !== 1) errors.push('schemaVersion must be 1');
  if (p.bpm !== 88) errors.push('bpm must be 88');
  if (p.meter !== '4/4') errors.push('meter must be 4/4');
  if (p.scaleId !== 'a_minor_pentatonic') errors.push('scaleId must be a_minor_pentatonic');
  if (p.bars !== 4) errors.push('bars must be 4');
  if (!['calm', 'mysterious', 'brave', 'hopeful'].includes(p.mood as string)) errors.push('unknown mood');
  if (!(p.motifId! in MOTIFS)) errors.push('unknown motifId');
  if (expectedMotif && p.motifId !== expectedMotif) errors.push('motifId does not match the run');
  if (!['immediate', 'next_bar_crossfade'].includes(p.transition as string)) errors.push('unknown transition');

  if (!Array.isArray(p.tracks)) {
    errors.push('tracks must be an array');
    return { ok: false, errors };
  }
  if (p.tracks.length === 0) errors.push('at least one track required');
  if (p.tracks.length > LIMITS.maxTracks) errors.push(`more than ${LIMITS.maxTracks} tracks`);

  const seenInstruments = new Set<string>();
  const intervals: Array<[number, number]> = [];
  let eventCount = 0;

  for (const [ti, t] of p.tracks.entries()) {
    if (!t || typeof t !== 'object') { errors.push(`track ${ti} is not an object`); continue; }
    const range = PITCH_RANGES[t.instrumentId as InstrumentId];
    if (!range) { errors.push(`track ${ti}: unknown instrumentId`); continue; }
    if (seenInstruments.has(t.instrumentId)) errors.push(`track ${ti}: duplicate instrument ${t.instrumentId}`);
    seenInstruments.add(t.instrumentId);
    if (!isFiniteNumber(t.gainDb) || t.gainDb < LIMITS.minGainDb || t.gainDb > LIMITS.maxGainDb) {
      errors.push(`track ${ti}: gainDb out of range`);
    }
    if (!Array.isArray(t.events)) { errors.push(`track ${ti}: events must be an array`); continue; }
    for (const [ei, e] of t.events.entries()) {
      eventCount++;
      const tag = `track ${ti} event ${ei}`;
      if (!e || typeof e !== 'object') { errors.push(`${tag}: not an object`); continue; }
      if (!isFiniteNumber(e.beat) || e.beat < 0 || e.beat >= BEATS_PER_LOOP) errors.push(`${tag}: beat out of range`);
      else if (Math.abs(e.beat / LIMITS.beatGrid - Math.round(e.beat / LIMITS.beatGrid)) > 1e-9) errors.push(`${tag}: beat off grid`);
      if (!isFiniteNumber(e.durationBeats) || e.durationBeats < LIMITS.minDuration || e.durationBeats > LIMITS.maxDuration) {
        errors.push(`${tag}: duration out of range`);
      } else if (isFiniteNumber(e.beat) && e.beat + e.durationBeats > BEATS_PER_LOOP + 1e-9) {
        errors.push(`${tag}: event ends after beat 16`);
      }
      if (!isFiniteNumber(e.velocity) || e.velocity < LIMITS.minVelocity || e.velocity > LIMITS.maxVelocity) {
        errors.push(`${tag}: velocity out of range`);
      }
      if (!Array.isArray(e.midiNotes) || e.midiNotes.length === 0) { errors.push(`${tag}: midiNotes empty`); continue; }
      for (const m of e.midiNotes) {
        if (!Number.isInteger(m)) { errors.push(`${tag}: non-integer midi`); continue; }
        if (m < range[0] || m > range[1]) errors.push(`${tag}: midi ${m} outside ${t.instrumentId} range`);
        if (!SCALE_PITCH_CLASSES.has(((m % 12) + 12) % 12)) errors.push(`${tag}: midi ${m} not in scale`);
      }
      if (isFiniteNumber(e.beat) && isFiniteNumber(e.durationBeats)) {
        for (let k = 0; k < e.midiNotes.length; k++) intervals.push([e.beat, e.beat + e.durationBeats]);
      }
    }
  }
  if (eventCount > LIMITS.maxEvents) errors.push(`more than ${LIMITS.maxEvents} events`);

  // Simultaneous voice check: count overlaps at every interval start.
  for (const [s] of intervals) {
    let active = 0;
    for (const [s2, e2] of intervals) if (s2 <= s && s < e2) active++;
    if (active > LIMITS.maxVoices) { errors.push(`more than ${LIMITS.maxVoices} simultaneous voices at beat ${s}`); break; }
  }

  // Motif continuity: the bell (lead) track must contain the motif pitch order as a subsequence.
  const motif = MOTIFS[p.motifId as MotifId];
  const lead = p.tracks.find((t) => t && t.instrumentId === 'bell');
  if (motif && lead && Array.isArray(lead.events)) {
    const seq = [...lead.events]
      .filter((e) => e && isFiniteNumber(e.beat) && Array.isArray(e.midiNotes))
      .sort((a, b) => a.beat - b.beat)
      .map((e) => Math.max(...e.midiNotes));
    let idx = 0;
    for (const m of seq) if (m === motif.midi[idx]) idx++;
    if (idx < 4) errors.push('lead track does not preserve the motif pitch order');
  } else if (motif && !lead) {
    errors.push('a bell track carrying the motif is required');
  }

  return { ok: errors.length === 0, errors };
}

export function midiToNoteName(m: number): string {
  const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  return `${names[((m % 12) + 12) % 12]}${Math.floor(m / 12) - 1}`;
}

/** Convert a quarter-note beat index into Tone's Bars:Beats:Sixteenths transport time. */
export function beatToTransportTime(beat: number): string {
  const bar = Math.floor(beat / 4);
  const b = Math.floor(beat % 4);
  const sixteenths = (beat - Math.floor(beat)) * 4;
  return `${bar}:${b}:${sixteenths}`;
}
