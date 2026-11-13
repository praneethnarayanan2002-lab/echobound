import { MOTIFS, SECONDS_PER_BEAT, type MotifId } from '../shared/music';
import { WAKE_BEATS } from '../shared/townWake';

/**
 * The player's song, as notes. Pure: no audio objects here, so it can be tested and drawn
 * without sound. The words and the list of parts come from the server; this turns them into
 * a fixed 13-bar piece at 88 BPM in A minor pentatonic.
 *
 * Shape, as the finale tells it: a breath of silence; the first line sung alone; then one
 * line per place, each part joining on the line it was earned. Before the last line
 * the storm pushes back for one bar. On the last line a second, older voice joins. The
 * last syllable is the town's last note, and the great bell answers it. Then everything that
 * was earned plays the motif home.
 *
 * When recorded vocal clips exist, a line is sung by its clip. The clip's own timing then
 * decides when each word lights and when the bell answers.
 *
 * Lines follow one another at once: there is a breath before the song and a bar of storm
 * before the last line, and no other waiting.
 */
export type PartId = 'melody' | 'harmony' | 'rhythm' | 'voice' | 'bell';
export type Vowel = 'a' | 'e' | 'i' | 'o' | 'u';
export type SongInstrument = 'bell' | 'pad' | 'pulse' | 'lead' | 'second' | 'choir' | 'mother' | 'strings' | 'harp' | 'timpani' | 'swell';
/** Where the singing sits inside a recorded clip, in seconds, and its level. */
export interface VocalSpan { onset: number; end: number; gain: number; ext?: string }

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
export interface SungLine { part: PartId; place: string; layer: string; note: string; startBeat: number; /** How many beats the line takes before the next one begins. */ beats: number; syllables: SungSyllable[]; /** The recorded clip for this line, by name. */ vocalId: string; /** Set when that clip is in use. */ vocal: VocalSpan | null }

export interface Song {
  title: string;
  motifId: MotifId;
  ending: 'restore' | 'remix' | 'quiet';
  lines: SungLine[];
  notes: SongNote[];
  /** The beat each part joins on. */
  partBeats: Record<PartId, number>;
  /** The beat of the last note, sung alone. */
  lastNoteBeat: number;
  /** The beat the bell and everyone answer it on. Equal to the last note until the song is finished. */
  answerBeat: number;
  totalBeats: number;
  /** The bar where the storm pushes back, or null when the song is not finished. */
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

/** The breath of silence before the first line: one bar. */
const INTRO_BEATS = 4;
/** The storm's break before the last line: half a bar on top of the usual rest. */
const BREAK_BEATS = 2;
/** Every line is two bars of four: about six beats of singing, then a rest of about a second. */
const LINE_BEATS = 8;
/** The rest a recorded line is given after its singing, in seconds, before the next line's downbeat. */
const REST_SECONDS = 0.95;
/** One note per syllable: unstressed pickups on the off-beat, stresses on a lilting three-beat step. */
const SYLLABLE_OFFSETS = [-0.5, 0, 1, 1.5, 2.5, 3, 4, 4.5];
const SYLLABLE_DURS = [0.5, 1, 0.5, 1, 0.5, 1, 0.5, 1.5];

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
/** The harp's figure through a chord, in eighth notes: [chord tone, octave shift]. Up and back down. */
const HARP_RUN: [number, number][] = [[0, 0], [1, 0], [2, 0], [0, 12], [1, 12], [2, 12], [1, 12], [2, 0]];
/** A harp run straight up the scale, for the great arrivals. */
const RISE = [57, 60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84];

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
  // Every line is two bars: sung from the downbeat for six and a half beats, then about a second's
  // rest before the next. Fitted recordings are exactly that long (tools/vocals.py); a longer take
  // gets whole extra beats, so the rest never shrinks.
  const lineBeats = input.lines.map((l) => {
    const vocal = vocals[vocalIdOf(l)];
    if (!vocal) return LINE_BEATS;
    return Math.max(LINE_BEATS, Math.ceil((vocal.end - vocal.onset + REST_SECONDS) / SECONDS_PER_BEAT - 0.05));
  });
  // The storm's bar sits just before the last line of a finished song.
  const starts: number[] = [];
  lineBeats.forEach((_, i) => starts.push(i === 0 ? INTRO_BEATS : starts[i - 1] + lineBeats[i - 1] + (finished && i === lastLine ? BREAK_BEATS : 0)));
  const lineStart = (i: number) => starts[i] ?? INTRO_BEATS + i * LINE_BEATS;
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
        // The singing itself starts on the line's downbeat; the player starts the clip early by its lead-in.
        beat = Math.round((L + (span * k) / 8.7) * 4) / 4;
        dur = k === 7 ? Math.max(1, Math.round(span * (1.7 / 8.7) * 4) / 4) : 0.5;
      } else if (isLast && k === 7 && finished) dur = 3;
      const vowel = vowelOf(s.text);
      // The very last syllable is the last note: one voice, and nothing else begins with it.
      const solo = isLast && finished && k === 7;
      sung.push({ text: s.text, beat, dur, wordStart: s.wordStart, vowel });
      notes.push({ beat, dur, midi: [midi], vel: (strong ? 0.6 : 0.42) * (soft ? 0.7 : 1), inst: 'lead', part: 'melody', vowel, line: li, syllable: k, tune: true });
      // The bell doubles the stresses quietly, so the tune is always clear.
      if (strong && !alone && !solo) notes.push({ beat, dur: 1, midi: [li === 3 ? midi : up(midi)], vel: soft ? 0.2 : 0.3, inst: 'bell', part: 'melody', line: li, tune: true });

      if (has('voice', li) && li >= 3 && !solo) {
        if (layerOf('voice') === 'keeper') {
          // The keeper sings the same words a third below, an octave down.
          notes.push({ beat, dur, midi: [step(midi, -2) - 12], vel: (strong ? 0.5 : 0.36) * (soft ? 0.7 : 1), inst: 'second', part: 'voice', vowel, line: li, syllable: k, tune: true });
        } else if (strong) {
          // The crystal rings above each stress like a far choir.
          notes.push({ beat, dur: 1.5, midi: [step(midi, 2) + (midi < 74 ? 12 : 0)], vel: soft ? 0.25 : 0.4, inst: 'choir', part: 'voice', vowel: 'a' });
        }
      }
      // On the last line an older voice sings with the traveler, an octave beneath, from the middle of the line.
      if (isLast && finished && k >= 4 && !solo) notes.push({ beat, dur, midi: [midi - 12], vel: soft ? 0.34 : 0.46, inst: 'mother', part: 'bell', vowel, line: li, syllable: k, tune: true });
      if (has('rhythm', li) && li >= 2 && layerOf('rhythm') === 'echo' && strong && !(isLast && k === 7)) {
        // The bridge answers each stress three quarters of a beat later, softer and higher.
        notes.push({ beat: beat + 0.75, dur: 0.5, midi: [up(midi)], vel: 0.26, inst: 'bell', part: 'rhythm' });
      }
    });
    if (isLast) lastNoteBeat = sung[sung.length - 1]?.beat ?? lastNoteBeat;
    lines.push({ part: line.part, place: line.place, layer: line.layer, note: line.note, startBeat: L - 0.5, beats: lineBeats[li], syllables: sung, vocalId, vocal });
    if (alone) return;

    // The accompaniment divides the line in two halves, one chord each, however long the line is.
    const half = lineBeats[li] / 2;
    for (let bar = 0; bar < 2; bar++) {
      const B = L + bar * half;
      // The second half of the last line is left open: the last note is sung into silence.
      if (isLast && finished && bar === 1) continue;
      const chord = CHORDS[Math.min(li, 4)][bar];
      if (li >= 1) {
        // The song grows line by line: a harp runs through each chord and the strings swell under it.
        const grow = soft ? 0.6 : 1;
        HARP_RUN.slice(0, Math.floor(half * 2)).forEach(([tone, octave], k) => notes.push({ beat: B + k * 0.5, dur: 1, midi: [chord[tone] + octave], vel: (0.2 + li * 0.035) * grow, inst: 'harp', part: 'harmony' }));
        notes.push({ beat: B, dur: half - 0.25, midi: [chord[0] - 12, chord[0], chord[1], chord[2]], vel: (0.14 + li * 0.075) * grow, inst: 'strings', part: 'harmony' });
        if (li >= 3 && !soft) notes.push({ beat: B, dur: 2, midi: [chord[0] - 24], vel: 0.42 + (li - 3) * 0.14, inst: 'timpani', part: 'rhythm' });
        if (isLast && finished && !soft) {
          // The last line climbs: the strings rise a step on every beat.
          [69, 72, 74, 76].forEach((m, k) => notes.push({ beat: B + k * 0.75, dur: 0.75, midi: [m, m + 12], vel: 0.3 + k * 0.05, inst: 'strings', part: 'bell' }));
          notes.push({ beat: B + 1.5, dur: 1.5, midi: [chord[0] - 24], vel: 0.5, inst: 'timpani', part: 'rhythm' });
        }
      }
      // Melody bed: before the harmony arrives, a single low root keeps the line grounded.
      if (!has('harmony', li)) {
        notes.push({ beat: B, dur: half - 0.5, midi: [chord[0]], vel: 0.26, inst: 'pad', part: 'melody' });
      } else if (layerOf('harmony') === 'moth') {
        // High and airy: the top two chord tones, an octave up.
        notes.push({ beat: B, dur: half - 0.25, midi: [chord[1] + 12, chord[2] + 12], vel: soft ? 0.24 : 0.34, inst: 'pad', part: 'harmony' });
        notes.push({ beat: B + 2.5, dur: 0.5, midi: [up(chord[2] + 12)], vel: 0.2, inst: 'bell', part: 'harmony' });
      } else {
        // Warm and low: the full chord.
        notes.push({ beat: B, dur: half - 0.25, midi: chord.slice(0, 3), vel: soft ? 0.26 : 0.4, inst: 'pad', part: 'harmony' });
      }
      if (has('rhythm', li) && li >= 2 && !soft) {
        if (layerOf('rhythm') === 'pulse') {
          // A heartbeat on the same lilt the words use.
          for (const [o, v] of [[0, 0.6], [1.5, 0.36], [3, 0.45]] as const) if (o < half) notes.push({ beat: B + o, dur: 0.5, midi: [45], vel: v, inst: 'pulse', part: 'rhythm' });
        } else {
          notes.push({ beat: B, dur: 0.5, midi: [45], vel: 0.34, inst: 'pulse', part: 'rhythm' });
        }
      }
    }
  });

  let codaBeat: number | null = null, motherBeat: number | null = null;
  let answerBeat = lastNoteBeat;
  let totalBeats = lineStart(lastLine) + (lineBeats[lastLine] ?? LINE_BEATS) + 4;
  if (finished && breakBeats) {
    const chord = FINAL_CHORD[ending];
    const [b0] = breakBeats;
    // The storm's bar: a low drone, strings shivering on it, an uneven heartbeat, drums closing in.
    notes.push({ beat: b0, dur: BREAK_BEATS - 0.5, midi: [45, 52], vel: 0.22, inst: 'pad', part: 'melody' });
    for (let k = 0; k < BREAK_BEATS * 2 - 1; k++) notes.push({ beat: b0 + k * 0.5, dur: 0.4, midi: k % 2 ? [45, 57] : [45, 52], vel: 0.14 + (k / (BREAK_BEATS * 2)) * 0.18, inst: 'strings', part: 'melody' });
    for (const o of [0, 1.5]) notes.push({ beat: b0 + o, dur: 0.5, midi: [45], vel: 0.3 + (o % 2) * 0.12, inst: 'pulse', part: 'melody' });
    for (const [o, v] of [[0, 0.5], [1, 0.42], [1.5, 0.56]] as const) notes.push({ beat: b0 + o, dur: 0.5, midi: [33], vel: v, inst: 'timpani', part: 'melody' });
    notes.push({ beat: b0 + 0.5, dur: 1, midi: [motif[3] - 12], vel: 0.18, inst: 'bell', part: 'melody' });
    if (!quiet) notes.push({ beat: b0 + 0.25, dur: BREAK_BEATS - 0.5, midi: [45], vel: 0.5, inst: 'swell', part: 'melody' });
    motherBeat = lines[lastLine].syllables[4]?.beat ?? lineStart(lastLine) + 2.5;

    // Into the last note: a drum roll and a rising shimmer, cut off the moment it is sung.
    if (!quiet) {
      for (let k = 0; k < 8; k++) notes.push({ beat: lastNoteBeat - 2 + k * 0.25, dur: 0.25, midi: [33], vel: 0.18 + k * 0.055, inst: 'timpani', part: 'bell' });
      notes.push({ beat: lastNoteBeat - 3.5, dur: 3.4, midi: [45], vel: 0.6, inst: 'swell', part: 'bell' });
    }

    // The last note is answered by everything at once: the bell, strings across four octaves, choir, drums, a harp running up.
    answerBeat = lastNoteBeat + (lines[lastLine].vocal ? lines[lastLine].syllables[7].dur : 1.5);
    const A = answerBeat, big = quiet ? 0.5 : 1;
    notes.push({ beat: A, dur: 6, midi: [chord[0] - 12, chord[0]], vel: 0.6 * big, inst: 'bell', part: 'bell' });
    notes.push({ beat: A, dur: 5.5, midi: [chord[0] - 24, chord[0] - 12, chord[0], chord[1], chord[2], up(chord[0]), up(chord[1])], vel: 0.6 * big, inst: 'strings', part: 'bell' });
    if (!quiet) {
      notes.push({ beat: A, dur: 5.5, midi: chord.map(up), vel: 0.5, inst: 'choir', part: 'bell', vowel: 'a' });
      notes.push({ beat: A, dur: 3, midi: [chord[0] - 24], vel: 0.6, inst: 'timpani', part: 'bell' });
      notes.push({ beat: A + 2, dur: 3, midi: [chord[0] - 24], vel: 0.42, inst: 'timpani', part: 'bell' });
    }
    RISE.forEach((m, k) => notes.push({ beat: A + k * 0.25, dur: 1.2, midi: [m], vel: (0.22 + k * 0.012) * big, inst: 'harp', part: 'bell' }));
    if (ending === 'remix') {
      // Where the old bell would have answered, the storm does: thunder breaking into a rhythm, and
      // notes falling like coloured rain, each one high and new. (The story: "rain falls as coloured
      // fragments, each one a note the town has never heard".)
      for (const [o, v] of [[0, 0.62], [0.75, 0.4], [1.5, 0.5], [2, 0.36], [2.75, 0.46], [3.5, 0.4]] as const) notes.push({ beat: A + o, dur: 0.5, midi: [33], vel: v, inst: 'timpani', part: 'rhythm' });
      for (const o of [0, 1, 1.5, 2, 3, 3.5]) notes.push({ beat: A + o, dur: 0.5, midi: [45], vel: 0.42, inst: 'pulse', part: 'rhythm' });
      [88, 84, 86, 81, 84, 79, 86, 81, 76, 84, 79, 81, 88, 86].forEach((m, k) => notes.push({ beat: A + 0.5 + k * 0.25, dur: 0.6, midi: [m], vel: 0.16 + (k % 3) * 0.04, inst: 'harp', part: 'bell' }));
    }

    // Home: the motif as a full theme, twice, then lifted an octave, then one long chord.
    codaBeat = Math.ceil(A + 4);
    const C = codaBeat;
    const loud = quiet ? 0.5 : 1;
    const beds = [CHORDS[0][0], CHORDS[0][1], CHORDS[2][0], chord.slice(0, 3)];
    for (let bar = 0; bar < 3; bar++) {
      const B = C + bar * 4, bed = beds[bar], lift = bar === 2 && !quiet;
      // The theme: bell and strings together, the strings an octave under.
      motif.forEach((m, i) => {
        const note = lift ? up(m) : m;
        notes.push({ beat: B + i, dur: 1, midi: [note], vel: (0.44 + bar * 0.05) * loud, inst: 'bell', part: 'bell' });
        notes.push({ beat: B + i, dur: 1.05, midi: [note - 12, note], vel: (0.4 + bar * 0.07) * loud, inst: 'strings', part: 'bell' });
      });
      HARP_RUN.forEach(([tone, octave], k) => notes.push({ beat: B + k * 0.5, dur: 1, midi: [bed[tone] + octave], vel: 0.3 * loud, inst: 'harp', part: 'harmony' }));
      notes.push({ beat: B, dur: 3.9, midi: [bed[0] - 12, bed[0], bed[1], bed[2]], vel: (0.34 + bar * 0.05) * loud, inst: 'strings', part: 'harmony' });
      if (!quiet) {
        notes.push({ beat: B, dur: 3.9, midi: [bed[1] + 12, bed[2] + 12], vel: 0.34 + bar * 0.04, inst: 'choir', part: 'voice', vowel: bar === 2 ? 'a' : 'o' });
        notes.push({ beat: B, dur: 2, midi: [bed[0] - 24], vel: 0.5 + bar * 0.06, inst: 'timpani', part: 'rhythm' });
        notes.push({ beat: B + 2.5, dur: 1.5, midi: [bed[0] - 24], vel: 0.34, inst: 'timpani', part: 'rhythm' });
        if (has('rhythm', lastLine)) for (const [o, v] of [[0, 0.5], [1.5, 0.32], [3, 0.4]] as const) notes.push({ beat: B + o, dur: 0.5, midi: [45], vel: v, inst: 'pulse', part: 'rhythm' });
      }
    }
    if (!quiet) notes.push({ beat: C + 8.5, dur: 3.4, midi: [45], vel: 0.7, inst: 'swell', part: 'bell' });
    // The last chord, held: everything, and the bell tolling through it.
    const F = C + 12;
    notes.push({ beat: F, dur: 7, midi: [chord[0] - 24, chord[0] - 12, chord[0], chord[1], chord[2], up(chord[0]), up(chord[1]), up(chord[2])], vel: 0.66 * loud, inst: 'strings', part: 'bell' });
    notes.push({ beat: F, dur: 7, midi: [chord[0] - 12, chord[0], up(chord[0])], vel: 0.58 * loud, inst: 'bell', part: 'bell' });
    notes.push({ beat: F + 2, dur: 5, midi: [chord[0] - 12, chord[0]], vel: 0.4 * loud, inst: 'bell', part: 'bell' });
    RISE.forEach((m, k) => notes.push({ beat: F + k * 0.25, dur: 1.4, midi: [m], vel: (0.24 + k * 0.012) * loud, inst: 'harp', part: 'bell' }));
    if (!quiet) {
      notes.push({ beat: F, dur: 7, midi: chord.map(up), vel: 0.5, inst: 'choir', part: 'bell', vowel: 'a' });
      notes.push({ beat: F, dur: 4, midi: [chord[0] - 24], vel: 0.7, inst: 'timpani', part: 'bell' });
    }
    if (ending === 'remix') [0, 0.5, 1, 1.5].forEach((o, i) => notes.push({ beat: F + 3 + o, dur: 0.5, midi: [[72, 76, 79, 84][i]], vel: 0.3, inst: 'harp', part: 'bell' }));
    // Small answers follow the same beats as the light, doors, and people. The great bell
    // has already sounded; these are soft echoes within the continuous orchestration.
    [76, 79, 81, 84, 81, 79, 84, 88].forEach((m, k) => notes.push({ beat: C + WAKE_BEATS.townLight + k, dur: 0.8, midi: [m], vel: (0.13 + k * 0.012) * loud, inst: 'harp', part: 'bell' }));
    notes.push({ beat: C + WAKE_BEATS.streetLight, dur: 3, midi: [chord[0], up(chord[0])], vel: 0.28 * loud, inst: 'bell', part: 'bell' });
    // The original coda already carries the film and title. These quieter sustains begin
    // later, with the doors, and hold until the inhabited street has settled.
    notes.push({ beat: C + WAKE_BEATS.doors[0], dur: WAKE_BEATS.end - WAKE_BEATS.doors[0], midi: [chord[0] - 12, chord[0], chord[1], chord[2]], vel: 0.3 * loud, inst: 'strings', part: 'bell' });
    RISE.forEach((m, k) => notes.push({ beat: C + WAKE_BEATS.people[0] + k * 0.25, dur: 1.2, midi: [m], vel: (0.13 + k * 0.008) * loud, inst: 'harp', part: 'bell' }));
    if (!quiet) notes.push({ beat: C + WAKE_BEATS.people[0], dur: WAKE_BEATS.end - WAKE_BEATS.people[0], midi: chord.map(up), vel: 0.26, inst: 'choir', part: 'bell', vowel: 'a' });
    totalBeats = C + WAKE_BEATS.end;
  }

  const partBeats: Record<PartId, number> = {
    melody: lineStart(0), harmony: lineStart(1), rhythm: lineStart(2), voice: lineStart(3),
    bell: finished ? answerBeat : lineStart(4) + SYLLABLE_OFFSETS[7],
  };
  // Only the Restore ending rings a bell after the last note. In Remix the old bell stays silent and in
  // Quiet it is left to rest, so whatever the song would have played on it there is played on the harp.
  if (finished && ending !== 'restore') for (const n of notes) if (n.inst === 'bell' && n.beat >= answerBeat) n.inst = 'harp';
  notes.sort((x, y) => x.beat - y.beat);
  return { title: input.title, motifId, ending, lines, notes, partBeats, lastNoteBeat, answerBeat, totalBeats, breakBeats, motherBeat, codaBeat,
    ritardFrom: quiet && codaBeat ? codaBeat + 8 : totalBeats, ritardFactor: quiet ? 1.3 : 1 };
}

/**
 * Just the newest line of an unfinished song, with every part earned so far: what the player
 * hears the moment a choice adds to it. A bar and a half long, starting on the pickup.
 */
export function buildPhrase(input: SongIn, motifId: MotifId, vocals: Record<string, VocalSpan> = {}): Song {
  const whole = buildSong({ ...input, complete: false }, motifId, vocals);
  const last = whole.lines[whole.lines.length - 1];
  const from = last.startBeat, shift = from - 0.5;
  const notes = whole.notes.filter((n) => n.beat >= from && n.beat < from + last.beats + 0.5).map((n) => ({ ...n, beat: n.beat - shift, line: n.line === undefined ? undefined : 0 }));
  const line: SungLine = { ...last, startBeat: 0.5, syllables: last.syllables.map((s) => ({ ...s, beat: s.beat - shift })) };
  return { ...whole, lines: [line], notes, partBeats: { melody: 0, harmony: 0, rhythm: 0, voice: 0, bell: 0 }, lastNoteBeat: line.syllables[7].beat, answerBeat: line.syllables[7].beat, totalBeats: last.beats + 1, breakBeats: null, motherBeat: null, codaBeat: null, ritardFrom: last.beats + 1, ritardFactor: 1 };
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
