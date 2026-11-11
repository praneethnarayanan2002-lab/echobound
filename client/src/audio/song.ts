import { MOTIFS, SECONDS_PER_BEAT, type MotifId } from '../shared/music';

/**
 * The player's song, as notes. Pure: no audio objects here, so it can be tested and drawn
 * without sound. The words and the list of parts come from the server; this turns them into
 * a fixed 13-bar piece at 88 BPM in A minor pentatonic.
 *
 * Shape: a two-bar opening on the motif, then one two-bar sung line per place. Each part
 * joins on the line it was earned and stays. The last syllable of the last line is the
 * town's last note, and the great bell lands on it.
 */
export type PartId = 'melody' | 'harmony' | 'rhythm' | 'voice' | 'bell';
export type Vowel = 'a' | 'e' | 'i' | 'o' | 'u';
export type SongInstrument = 'bell' | 'pad' | 'pulse' | 'lead' | 'second' | 'choir';

export interface SongLineIn { part: PartId; place: string; layer: string; text: string; note: string }
export interface SongIn { title: string; lines: SongLineIn[]; complete: boolean }

export interface SongNote {
  beat: number;
  dur: number;
  midi: number[];
  vel: number;
  inst: SongInstrument;
  part: PartId;
  /** Sung notes carry their syllable. */
  vowel?: Vowel;
  line?: number;
  syllable?: number;
}

export interface SungSyllable { text: string; beat: number; dur: number; wordStart: boolean; vowel: Vowel }
export interface SungLine { part: PartId; place: string; layer: string; note: string; startBeat: number; syllables: SungSyllable[] }

export interface Song {
  title: string;
  motifId: MotifId;
  ending: 'restore' | 'remix' | 'quiet';
  lines: SungLine[];
  notes: SongNote[];
  /** The beat each part joins on. */
  partBeats: Record<PartId, number>;
  /** The beat of the last note, where the bell lands. */
  lastNoteBeat: number;
  totalBeats: number;
  /** From this beat on, time runs slower by `ritardFactor` (the lullaby ending). */
  ritardFrom: number;
  ritardFactor: number;
}

export const PART_COLORS: Record<PartId, number> = { melody: 0xffc45a, harmony: 0xff7fb6, rhythm: 0x5ef3ff, voice: 0x9dffb0, bell: 0xfff2c8 };
export const PART_NAMES: Record<PartId, string> = { melody: 'Melody', harmony: 'Harmony', rhythm: 'Rhythm', voice: 'Voice', bell: 'Last note' };

const INTRO_BEATS = 8;
const LINE_BEATS = 8;
/** One note per syllable: unstressed pickups on the off-beat, stresses on a lilting three-beat step. */
const SYLLABLE_OFFSETS = [-0.5, 0, 1, 1.5, 2.5, 3, 4, 4.5];
const SYLLABLE_DURS = [0.5, 1, 0.5, 1, 0.5, 1, 0.5, 2.5];

/** A minor pentatonic across the singing range. */
const SCALE = [57, 60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84];
/** An octave up, unless that would leave the instruments' comfortable range. */
const up = (midi: number): number => (midi + 12 > 88 ? midi : midi + 12);
const step = (midi: number, by: number): number => {
  const i = SCALE.indexOf(midi);
  if (i < 0) return midi;
  return SCALE[Math.min(SCALE.length - 1, Math.max(0, i + by))];
};

/** Two chords per line, one per bar: [line][bar] -> pitches. All inside the scale. */
const CHORDS: number[][][] = [
  [[57, 64, 69], [60, 64, 67]],   // A minor, C
  [[57, 64, 69], [60, 64, 67]],
  [[62, 67, 69], [57, 64, 69]],   // D sus, A minor
  [[60, 64, 67], [62, 67, 69]],   // C, D sus
  [[57, 64, 69], [57, 64, 69]],   // the last bar is replaced by the ending's chord
];
const FINAL_CHORD = { restore: [57, 64, 69, 72], remix: [60, 64, 67, 72], quiet: [57, 64, 69] };
const FINAL_NOTE = { restore: 69, remix: 76, quiet: 69 };

const KNOWN_VOWELS: Record<string, Vowel> = {
  a: 'a', the: 'a', my: 'a', i: 'a', by: 'a', and: 'a', up: 'a', night: 'a', lights: 'a', bright: 'a', climb: 'a', one: 'a',
  tle: 'u', to: 'u', two: 'u', new: 'u', lu: 'u', tune: 'u',
  way: 'e', chased: 'e', flame: 'e', gain: 'e', stair: 'e', heard: 'e', learns: 'e', burn: 'e', ter: 'e', tern: 'e',
  free: 'i', beat: 'i', stream: 'i', sleep: 'i', ried: 'i', y: 'i', built: 'i',
  small: 'o', dow: 'o', voi: 'o', rowed: 'o', holds: 'o', song: 'o', o: 'o',
};

/** The vowel a syllable is sung on. A short list of known words, then the first vowel letter. */
export function vowelOf(syllable: string): Vowel {
  const s = syllable.toLowerCase().replace(/[^a-z]/g, '');
  if (KNOWN_VOWELS[s]) return KNOWN_VOWELS[s];
  if (/ee|ea/.test(s)) return 'i';
  if (/oo|ew/.test(s)) return 'u';
  const m = s.match(/[aeiouy]/);
  if (!m) return 'a';
  return m[0] === 'y' ? 'i' : (m[0] as Vowel);
}

/** Split a line of words (syllables joined by hyphens) into sung syllables. */
export function splitSyllables(text: string): { text: string; wordStart: boolean }[] {
  const out: { text: string; wordStart: boolean }[] = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const parts = word.split('-').filter(Boolean);
    parts.forEach((p, i) => out.push({ text: p, wordStart: i === 0 }));
  }
  return out;
}

/** The four stressed pitches of each line, drawn from the motif so every line is a variation of it. */
function stressedPitches(motif: number[], line: number, ending: Song['ending']): number[] {
  const [a, b, c, d] = motif;
  switch (line) {
    case 0: return [a, b, c, d];
    case 1: return [b, c, d, c];
    case 2: return [a, c, b, d];
    case 3: return [step(a, 1), step(b, 1), step(c, 1), step(d, 1)];
    default: return [a, b, c, FINAL_NOTE[ending]];
  }
}

export function buildSong(input: SongIn, motifId: MotifId): Song {
  const motif = [...MOTIFS[motifId].midi];
  const layerOf = (part: PartId) => input.lines.find((l) => l.part === part)?.layer ?? '';
  const endingLayer = layerOf('bell');
  const ending: Song['ending'] = endingLayer === 'remix' ? 'remix' : endingLayer === 'quiet' ? 'quiet' : 'restore';
  const quiet = ending === 'quiet';
  const notes: SongNote[] = [];
  const lines: SungLine[] = [];
  const lineStart = (i: number) => INTRO_BEATS + i * LINE_BEATS;
  const partBeats: Record<PartId, number> = { melody: 0, harmony: lineStart(1), rhythm: lineStart(2), voice: lineStart(3), bell: lineStart(4) + SYLLABLE_OFFSETS[7] };
  const lastLine = Math.max(0, input.lines.length - 1);
  const lastNoteBeat = lineStart(lastLine) + SYLLABLE_OFFSETS[7];
  const totalBeats = lineStart(lastLine) + LINE_BEATS + 4;
  const has = (part: PartId, beat: number) => input.lines.some((l) => l.part === part) && beat >= partBeats[part] - 0.5;

  // Opening: the motif alone, then its first and third notes held.
  motif.forEach((m, i) => notes.push({ beat: i, dur: 1, midi: [m], vel: 0.5, inst: 'bell', part: 'melody' }));
  notes.push({ beat: 4, dur: 2, midi: [motif[0]], vel: 0.42, inst: 'bell', part: 'melody' });
  notes.push({ beat: 6, dur: 1.5, midi: [motif[2]], vel: 0.42, inst: 'bell', part: 'melody' });

  input.lines.forEach((line, li) => {
    const L = lineStart(li);
    const isLast = li === lastLine;
    const stressed = stressedPitches(motif, li, ending);
    const syl = splitSyllables(line.text);
    const sung: SungSyllable[] = [];
    const soft = quiet && isLast;
    syl.slice(0, 8).forEach((s, k) => {
      const strong = k % 2 === 1;
      const target = stressed[Math.floor(k / 2)];
      // Unstressed syllables lean into the next stress from the scale step below.
      const midi = strong ? target : step(target, -1);
      let dur = SYLLABLE_DURS[k];
      if (isLast && k === 7) dur = totalBeats - (L + SYLLABLE_OFFSETS[7]) - 1;
      const beat = L + SYLLABLE_OFFSETS[k];
      const vowel = vowelOf(s.text);
      sung.push({ text: s.text, beat, dur, wordStart: s.wordStart, vowel });
      notes.push({ beat, dur, midi: [midi], vel: (strong ? 0.6 : 0.42) * (soft ? 0.7 : 1), inst: 'lead', part: 'melody', vowel, line: li, syllable: k });
      // The bell doubles the stresses quietly, so the tune is always clear.
      if (strong) notes.push({ beat, dur: 1, midi: [li === 3 ? midi : up(midi)], vel: soft ? 0.2 : 0.3, inst: 'bell', part: 'melody' });

      if (has('voice', beat) && li >= 3) {
        if (layerOf('voice') === 'keeper') {
          // The keeper sings the same words a third below, an octave down.
          notes.push({ beat, dur, midi: [step(midi, -2) - 12], vel: (strong ? 0.5 : 0.36) * (soft ? 0.7 : 1), inst: 'second', part: 'voice', vowel, line: li, syllable: k });
        } else if (strong) {
          // The crystal rings above each stress like a far choir.
          notes.push({ beat, dur: 1.5, midi: [step(midi, 2) + (midi < 74 ? 12 : 0)], vel: soft ? 0.25 : 0.4, inst: 'choir', part: 'voice', vowel: 'a' });
        }
      }
      if (has('rhythm', beat) && li >= 2 && layerOf('rhythm') === 'echo' && strong && !(isLast && k === 7)) {
        // The bridge answers each stress three quarters of a beat later, softer and higher.
        notes.push({ beat: beat + 0.75, dur: 0.5, midi: [up(midi)], vel: 0.26, inst: 'bell', part: 'rhythm' });
      }
    });
    lines.push({ part: line.part, place: line.place, layer: line.layer, note: line.note, startBeat: L - 0.5, syllables: sung });

    for (let bar = 0; bar < 2; bar++) {
      const B = L + bar * 4;
      const finalBar = isLast && bar === 1;
      const chord = finalBar ? FINAL_CHORD[ending] : CHORDS[Math.min(li, 4)][bar];
      // Melody bed: before the harmony arrives, a single low root keeps the line grounded.
      if (!has('harmony', B)) {
        notes.push({ beat: B, dur: 3.5, midi: [chord[0]], vel: 0.26, inst: 'pad', part: 'melody' });
      } else if (layerOf('harmony') === 'moth') {
        // High and airy: the top two chord tones, an octave up.
        notes.push({ beat: B, dur: 3.75, midi: [chord[1] + 12, chord[2] + 12], vel: soft ? 0.24 : 0.34, inst: 'pad', part: 'harmony' });
        if (!finalBar) notes.push({ beat: B + 2.5, dur: 0.5, midi: [up(chord[2] + 12)], vel: 0.2, inst: 'bell', part: 'harmony' });
      } else {
        // Warm and low: the full chord.
        notes.push({ beat: B, dur: 3.75, midi: chord.slice(0, 3), vel: soft ? 0.26 : 0.4, inst: 'pad', part: 'harmony' });
      }
      if (has('rhythm', B) && li >= 2 && !(quiet && isLast)) {
        if (layerOf('rhythm') === 'pulse') {
          // A heartbeat on the same lilt the words use.
          for (const [o, v] of [[0, 0.6], [1.5, 0.36], [3, 0.45]] as const) {
            if (finalBar && o > 0) continue;
            notes.push({ beat: B + o, dur: 0.5, midi: [45], vel: v, inst: 'pulse', part: 'rhythm' });
          }
        } else if (!finalBar) {
          notes.push({ beat: B, dur: 0.5, midi: [45], vel: 0.34, inst: 'pulse', part: 'rhythm' });
        }
      }
    }
  });

  // The last note: the bell, and everything that has joined, on the ending's chord.
  if (input.complete) {
    const chord = FINAL_CHORD[ending];
    notes.push({ beat: lastNoteBeat, dur: 6, midi: [chord[0] - 12, chord[0]], vel: quiet ? 0.3 : 0.6, inst: 'bell', part: 'bell' });
    if (!quiet) notes.push({ beat: lastNoteBeat, dur: 6, midi: chord.map(up), vel: 0.4, inst: 'choir', part: 'bell', vowel: 'a' });
    if (ending === 'remix') [0, 0.5, 1, 1.5].forEach((o, i) => notes.push({ beat: lastNoteBeat + 1 + o, dur: 0.5, midi: [[72, 76, 79, 84][i]], vel: 0.32, inst: 'bell', part: 'bell' }));
  }

  notes.sort((x, y) => x.beat - y.beat);
  return { title: input.title, motifId, ending, lines, notes, partBeats, lastNoteBeat, totalBeats,
    ritardFrom: quiet ? lineStart(lastLine) + 2 : totalBeats, ritardFactor: quiet ? 1.3 : 1 };
}

/** Seconds from the start of the song at which a beat sounds. */
export function songSeconds(song: Song, beat: number): number {
  if (beat <= song.ritardFrom) return beat * SECONDS_PER_BEAT;
  return (song.ritardFrom + (beat - song.ritardFrom) * song.ritardFactor) * SECONDS_PER_BEAT;
}

/** The inverse: the beat that is sounding at a number of seconds into the song. */
export function songBeat(song: Song, seconds: number): number {
  const b = seconds / SECONDS_PER_BEAT;
  if (b <= song.ritardFrom) return b;
  return song.ritardFrom + (b - song.ritardFrom) / song.ritardFactor;
}

export const songDuration = (song: Song): number => songSeconds(song, song.totalBeats);
