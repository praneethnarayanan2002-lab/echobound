import { MOTIFS, SECONDS_PER_BEAT, type MotifId } from '../shared/music';

/**
 * The player's song, as notes. Pure: no audio objects here, so it can be tested and drawn
 * without sound. The words and the list of parts come from the server; this turns them into
 * a fixed 13-bar piece at 88 BPM in A minor pentatonic.
 *
 * Shape, as the finale tells it: a breath of silence; the first line sung alone; then one
 * two-bar line per place, each part joining on the line it was earned. Before the last line
 * the storm pushes back for two bars. On the last line a second, older voice joins. The
 * last syllable is the town's last note, and the great bell answers it. Then everything that
 * was earned plays the motif home.
 *
 * When recorded vocal clips exist, a line is sung by its clip. The clip's own timing then
 * decides when each word lights and when the bell answers.
 */
export type PartId = 'melody' | 'harmony' | 'rhythm' | 'voice' | 'bell';
export type Vowel = 'a' | 'e' | 'i' | 'o' | 'u';
export type SongInstrument = 'bell' | 'pad' | 'pulse' | 'lead' | 'second' | 'choir' | 'mother';
/** Where the singing sits inside a recorded clip, in seconds, and its level. */
export interface VocalSpan { onset: number; end: number; gain: number }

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
  /** True for notes that carry the sung tune itself. A recorded vocal replaces them. */
  tune?: boolean;
}

export interface SungSyllable { text: string; beat: number; dur: number; wordStart: boolean; vowel: Vowel }
export interface SungLine { part: PartId; place: string; layer: string; note: string; startBeat: number; syllables: SungSyllable[]; /** The recorded clip for this line, by name. */ vocalId: string; /** Set when that clip is in use. */ vocal: VocalSpan | null }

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
  /** The two bars where the storm pushes back, or null when the song is not finished. */
  breakBeats: [number, number] | null;
  /** Where the older voice joins, and where the last passage for everyone begins. Null until finished. */
  motherBeat: number | null;
  codaBeat: number | null;
  /** From this beat on, time runs slower by `ritardFactor` (the lullaby ending). */
  ritardFrom: number;
  ritardFactor: number;
}

export const PART_COLORS: Record<PartId, number> = { melody: 0xffc45a, harmony: 0xff7fb6, rhythm: 0x5ef3ff, voice: 0x9dffb0, bell: 0xfff2c8 };
export const PART_NAMES: Record<PartId, string> = { melody: 'Melody', harmony: 'Harmony', rhythm: 'Rhythm', voice: 'Voice', bell: 'Last note' };

/** The breath of silence before the first line. */
const INTRO_BEATS = 6;
const BREAK_BEATS = 8;
const CODA_BEATS = 12;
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

/** The clip that sings a line: `melody-little-lantern`, `harmony-moth`, `bell-restore`, and so on. */
export const vocalIdOf = (line: SongLineIn): string => `${line.part}-${line.layer.replace(/_/g, '-')}`;

export function buildSong(input: SongIn, motifId: MotifId, vocals: Record<string, VocalSpan> = {}): Song {
  const motif = [...MOTIFS[motifId].midi];
  const layerOf = (part: PartId) => input.lines.find((l) => l.part === part)?.layer ?? '';
  const endingLayer = layerOf('bell');
  const ending: Song['ending'] = endingLayer === 'remix' ? 'remix' : endingLayer === 'quiet' ? 'quiet' : 'restore';
  const quiet = ending === 'quiet';
  const notes: SongNote[] = [];
  const lines: SungLine[] = [];
  const lastLine = Math.max(0, input.lines.length - 1);
  const finished = input.complete && input.lines.some((l) => l.part === 'bell');
  // The storm's two bars sit just before the last line of a finished song.
  const lineStart = (i: number) => INTRO_BEATS + i * LINE_BEATS + (finished && i === lastLine ? BREAK_BEATS : 0);
  const breakBeats: [number, number] | null = finished ? [lineStart(lastLine) - BREAK_BEATS, lineStart(lastLine)] : null;
  const has = (part: PartId, li: number) => input.lines.findIndex((l) => l.part === part) >= 0 && input.lines.findIndex((l) => l.part === part) <= li;

  let lastNoteBeat = lineStart(lastLine) + SYLLABLE_OFFSETS[7];
  input.lines.forEach((line, li) => {
    const L = lineStart(li);
    const isLast = li === lastLine;
    const stressed = stressedPitches(motif, li, ending);
    const syl = splitSyllables(line.text);
    const sung: SungSyllable[] = [];
    const soft = quiet && isLast;
    const vocalId = vocalIdOf(line);
    const vocal = vocals[vocalId] ?? null;
    // The first line is sung alone: no instrument under it at all.
    const alone = li === 0 && finished;
    syl.slice(0, 8).forEach((s, k) => {
      const strong = k % 2 === 1;
      const target = stressed[Math.floor(k / 2)];
      // Unstressed syllables lean into the next stress from the scale step below.
      const midi = strong ? target : step(target, -1);
      let dur = SYLLABLE_DURS[k];
      let beat = L + SYLLABLE_OFFSETS[k];
      if (vocal) {
        // A recorded line: spread the words across the clip's singing, the last one held longest.
        const span = (vocal.end - vocal.onset) / SECONDS_PER_BEAT;
        beat = Math.round((L - 0.5 + vocal.onset / SECONDS_PER_BEAT + (span * k) / 8.7) * 4) / 4;
        dur = k === 7 ? Math.max(1, Math.round(span * (1.7 / 8.7) * 4) / 4) : 0.5;
      } else if (isLast && k === 7 && finished) dur = 3;
      const vowel = vowelOf(s.text);
      sung.push({ text: s.text, beat, dur, wordStart: s.wordStart, vowel });
      notes.push({ beat, dur, midi: [midi], vel: (strong ? 0.6 : 0.42) * (soft ? 0.7 : 1), inst: 'lead', part: 'melody', vowel, line: li, syllable: k, tune: true });
      // The bell doubles the stresses quietly, so the tune is always clear.
      if (strong && !alone) notes.push({ beat, dur: 1, midi: [li === 3 ? midi : up(midi)], vel: soft ? 0.2 : 0.3, inst: 'bell', part: 'melody', line: li, tune: true });

      if (has('voice', li) && li >= 3) {
        if (layerOf('voice') === 'keeper') {
          // The keeper sings the same words a third below, an octave down.
          notes.push({ beat, dur, midi: [step(midi, -2) - 12], vel: (strong ? 0.5 : 0.36) * (soft ? 0.7 : 1), inst: 'second', part: 'voice', vowel, line: li, syllable: k, tune: true });
        } else if (strong) {
          // The crystal rings above each stress like a far choir.
          notes.push({ beat, dur: 1.5, midi: [step(midi, 2) + (midi < 74 ? 12 : 0)], vel: soft ? 0.25 : 0.4, inst: 'choir', part: 'voice', vowel: 'a' });
        }
      }
      // On the last line an older voice sings with the traveler, an octave beneath, from the middle of the line.
      if (isLast && finished && k >= 4) notes.push({ beat, dur, midi: [midi - 12], vel: soft ? 0.34 : 0.46, inst: 'mother', part: 'bell', vowel, line: li, syllable: k, tune: true });
      if (has('rhythm', li) && li >= 2 && layerOf('rhythm') === 'echo' && strong && !(isLast && k === 7)) {
        // The bridge answers each stress three quarters of a beat later, softer and higher.
        notes.push({ beat: beat + 0.75, dur: 0.5, midi: [up(midi)], vel: 0.26, inst: 'bell', part: 'rhythm' });
      }
    });
    if (isLast) lastNoteBeat = sung[sung.length - 1]?.beat ?? lastNoteBeat;
    lines.push({ part: line.part, place: line.place, layer: line.layer, note: line.note, startBeat: L - 0.5, syllables: sung, vocalId, vocal });
    if (alone) return;

    for (let bar = 0; bar < 2; bar++) {
      const B = L + bar * 4;
      // The last bar of the last line is left open: the last note is sung into silence.
      if (isLast && finished && bar === 1) continue;
      const chord = CHORDS[Math.min(li, 4)][bar];
      // Melody bed: before the harmony arrives, a single low root keeps the line grounded.
      if (!has('harmony', li)) {
        notes.push({ beat: B, dur: 3.5, midi: [chord[0]], vel: 0.26, inst: 'pad', part: 'melody' });
      } else if (layerOf('harmony') === 'moth') {
        // High and airy: the top two chord tones, an octave up.
        notes.push({ beat: B, dur: 3.75, midi: [chord[1] + 12, chord[2] + 12], vel: soft ? 0.24 : 0.34, inst: 'pad', part: 'harmony' });
        notes.push({ beat: B + 2.5, dur: 0.5, midi: [up(chord[2] + 12)], vel: 0.2, inst: 'bell', part: 'harmony' });
      } else {
        // Warm and low: the full chord.
        notes.push({ beat: B, dur: 3.75, midi: chord.slice(0, 3), vel: soft ? 0.26 : 0.4, inst: 'pad', part: 'harmony' });
      }
      if (has('rhythm', li) && li >= 2 && !soft) {
        if (layerOf('rhythm') === 'pulse') {
          // A heartbeat on the same lilt the words use.
          for (const [o, v] of [[0, 0.6], [1.5, 0.36], [3, 0.45]] as const) notes.push({ beat: B + o, dur: 0.5, midi: [45], vel: v, inst: 'pulse', part: 'rhythm' });
        } else {
          notes.push({ beat: B, dur: 0.5, midi: [45], vel: 0.34, inst: 'pulse', part: 'rhythm' });
        }
      }
    }
  });

  let codaBeat: number | null = null, motherBeat: number | null = null;
  let totalBeats = lineStart(lastLine) + LINE_BEATS + 4;
  if (finished && breakBeats) {
    const chord = FINAL_CHORD[ending];
    const [b0] = breakBeats;
    // The storm's two bars: the music falls to a low drone and an uneven heartbeat.
    notes.push({ beat: b0, dur: 7.5, midi: [45, 52], vel: 0.22, inst: 'pad', part: 'melody' });
    for (const o of [0, 1.5, 2, 4.5, 5, 6.5]) notes.push({ beat: b0 + o, dur: 0.5, midi: [45], vel: 0.3 + (o % 2) * 0.12, inst: 'pulse', part: 'melody' });
    notes.push({ beat: b0 + 2.5, dur: 1.5, midi: [motif[3] - 12], vel: 0.18, inst: 'bell', part: 'melody' });
    notes.push({ beat: b0 + 5.5, dur: 1.5, midi: [motif[2] - 12], vel: 0.16, inst: 'bell', part: 'melody' });
    motherBeat = lines[lastLine].syllables[4]?.beat ?? lineStart(lastLine) + 2.5;

    // The last note is answered: the bell, and everything that has joined, on the ending's chord.
    const answer = lastNoteBeat + (lines[lastLine].vocal ? lines[lastLine].syllables[7].dur : 1);
    notes.push({ beat: answer, dur: 6, midi: [chord[0] - 12, chord[0]], vel: quiet ? 0.3 : 0.6, inst: 'bell', part: 'bell' });
    if (!quiet) notes.push({ beat: answer, dur: 6, midi: chord.map(up), vel: 0.4, inst: 'choir', part: 'bell', vowel: 'a' });

    // Home: the motif twice through with every part that was earned.
    codaBeat = Math.ceil(answer + 3);
    const C = codaBeat;
    const loud = quiet ? 0.6 : 1;
    for (let rep = 0; rep < 2; rep++) {
      motif.forEach((m, i) => notes.push({ beat: C + rep * 4 + i, dur: 1, midi: [rep === 1 && !quiet ? up(m) : m], vel: 0.46 * loud, inst: 'bell', part: 'bell' }));
      const bed = rep === 0 ? CHORDS[0][0] : CHORDS[0][1];
      notes.push({ beat: C + rep * 4, dur: 3.75, midi: has('harmony', lastLine) && layerOf('harmony') === 'moth' ? [bed[1] + 12, bed[2] + 12] : bed, vel: 0.36 * loud, inst: 'pad', part: 'harmony' });
      if (has('rhythm', lastLine) && !quiet) for (const [o, v] of [[0, 0.55], [1.5, 0.34], [3, 0.42]] as const) notes.push({ beat: C + rep * 4 + o, dur: 0.5, midi: [45], vel: v, inst: 'pulse', part: 'rhythm' });
    }
    notes.push({ beat: C + 8, dur: 4, midi: chord.slice(0, 3), vel: 0.4 * loud, inst: 'pad', part: 'harmony' });
    notes.push({ beat: C + 8, dur: 4, midi: [chord[0] - 12, chord[0], up(chord[0])], vel: 0.5 * loud, inst: 'bell', part: 'bell' });
    if (!quiet) notes.push({ beat: C + 8, dur: 4, midi: chord.map(up), vel: 0.36, inst: 'choir', part: 'bell', vowel: 'a' });
    if (ending === 'remix') [0, 0.5, 1, 1.5].forEach((o, i) => notes.push({ beat: C + 8 + o, dur: 0.5, midi: [[72, 76, 79, 84][i]], vel: 0.3, inst: 'bell', part: 'bell' }));
    totalBeats = C + CODA_BEATS + 3;
  }

  const partBeats: Record<PartId, number> = {
    melody: lineStart(0), harmony: lineStart(1), rhythm: lineStart(2), voice: lineStart(3),
    bell: finished ? lastNoteBeat + 0.5 : lineStart(4) + SYLLABLE_OFFSETS[7],
  };
  notes.sort((x, y) => x.beat - y.beat);
  return { title: input.title, motifId, ending, lines, notes, partBeats, lastNoteBeat, totalBeats, breakBeats, motherBeat, codaBeat,
    ritardFrom: quiet && codaBeat ? codaBeat + 4 : totalBeats, ritardFactor: quiet ? 1.3 : 1 };
}

/**
 * Just the newest line of an unfinished song, with every part earned so far: what the player
 * hears the moment a choice adds to it. A bar and a half long, starting on the pickup.
 */
export function buildPhrase(input: SongIn, motifId: MotifId, vocals: Record<string, VocalSpan> = {}): Song {
  const whole = buildSong({ ...input, complete: false }, motifId, vocals);
  const last = whole.lines[whole.lines.length - 1];
  const from = last.startBeat, shift = from - 0.5;
  const notes = whole.notes.filter((n) => n.beat >= from && n.beat < from + LINE_BEATS + 0.5).map((n) => ({ ...n, beat: n.beat - shift, line: n.line === undefined ? undefined : 0 }));
  const line: SungLine = { ...last, startBeat: 0.5, syllables: last.syllables.map((s) => ({ ...s, beat: s.beat - shift })) };
  return { ...whole, lines: [line], notes, partBeats: { melody: 0, harmony: 0, rhythm: 0, voice: 0, bell: 0 }, lastNoteBeat: line.syllables[7].beat, totalBeats: LINE_BEATS + 2, breakBeats: null, motherBeat: null, codaBeat: null, ritardFrom: LINE_BEATS + 2, ritardFactor: 1 };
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
