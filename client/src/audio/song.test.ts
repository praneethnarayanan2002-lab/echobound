import { describe, expect, it } from 'vitest';
import songs from '../shared/fixtures/server-songs.json';
import { MOTIFS, SCALE_PITCH_CLASSES, type MotifId } from '../shared/music';
import { WAKE_BEATS } from '../shared/townWake';
import { buildPhrase, buildSong, songBeat, songDuration, songSeconds, splitSyllables, vowelOf, type SongIn } from './song';

const ALL = (songs as { motifId: MotifId; song: SongIn }[]).map((s) => ({ ...s, built: buildSong(s.song, s.motifId) }));

describe('the song builder', () => {
  it('builds every finished song the server can send', () => {
    expect(ALL.length).toBe(57); // per motif: 8 routes each to Remix and Quiet, and the 3 that can reach Restore
    for (const { built } of ALL) {
      expect(built.lines).toHaveLength(5);
      expect(built.notes.length).toBeGreaterThan(60);
    }
  });

  it('stays in A minor pentatonic, on a sixteenth-note grid, in a comfortable range', () => {
    for (const { built } of ALL) {
      for (const n of built.notes) {
        for (const m of n.midi) {
          expect(SCALE_PITCH_CLASSES.has(m % 12)).toBe(true);
          expect(m).toBeGreaterThanOrEqual(33);   // the timpani's low A
          expect(m).toBeLessThanOrEqual(88);
        }
        expect(Math.abs(n.beat * 4 - Math.round(n.beat * 4))).toBeLessThan(1e-9);
        expect(n.dur).toBeGreaterThan(0);
        expect(n.vel).toBeGreaterThan(0);
        expect(n.vel).toBeLessThanOrEqual(0.75);
      }
    }
  });

  it('sings one note per syllable, and the first line is the motif itself', () => {
    for (const { built, motifId } of ALL) {
      for (const [li, line] of built.lines.entries()) {
        expect(line.syllables).toHaveLength(8);
        const sung = built.notes.filter((n) => n.inst === 'lead' && n.line === li);
        expect(sung).toHaveLength(8);
        sung.forEach((n, k) => expect(n.beat).toBe(line.syllables[k].beat));
      }
      const first = built.notes.filter((n) => n.inst === 'lead' && n.line === 0 && (n.syllable ?? 0) % 2 === 1).map((n) => n.midi[0]);
      expect(first).toEqual([...MOTIFS[motifId].midi]);
    }
  });

  it('brings each part in on the line where it was earned, never before', () => {
    for (const { built } of ALL) {
      // Harmony, rhythm, and the second voice never sound before the line that earned them.
      for (const n of built.notes) if (n.part !== 'melody' && n.part !== 'bell') expect(n.beat).toBeGreaterThanOrEqual(built.partBeats[n.part] - 0.5);
      expect(built.partBeats.melody).toBeLessThan(built.partBeats.harmony);
      expect(built.partBeats.harmony).toBeLessThan(built.partBeats.rhythm);
      expect(built.partBeats.rhythm).toBeLessThan(built.partBeats.voice);
      expect(built.partBeats.voice).toBeLessThan(built.partBeats.bell);
    }
  });

  it('gives each choice its own sound', () => {
    const by = (pred: (s: (typeof ALL)[number]) => boolean) => ALL.filter(pred).map((s) => s.built);
    for (const b of by((s) => s.song.lines[3].layer === 'keeper')) expect(b.notes.some((n) => n.inst === 'second')).toBe(true);
    for (const b of by((s) => s.song.lines[3].layer === 'crystal')) expect(b.notes.some((n) => n.inst === 'second')).toBe(false);
    for (const b of by((s) => s.song.lines[2].layer === 'pulse')) expect(b.notes.filter((n) => n.inst === 'pulse').length).toBeGreaterThan(8);
    for (const b of by((s) => s.song.lines[2].layer === 'echo')) expect(b.notes.some((n) => n.part === 'rhythm' && n.inst === 'bell')).toBe(true);
  });

  it('ends each future differently: home, somewhere new, or a slowed lullaby', () => {
    for (const { built } of ALL) {
      const last = built.notes.filter((n) => n.inst === 'lead').at(-1)!;
      expect(last.beat).toBe(built.lastNoteBeat);
      expect(last.midi[0]).toBe(built.ending === 'remix' ? 76 : 69);
      expect(built.ritardFactor).toBe(built.ending === 'quiet' ? 1.3 : 1);
      const seconds = songDuration(built);
      expect(seconds).toBeGreaterThan(40);
      expect(seconds).toBeLessThan(58);
    }
  });

  it('tells the finale in order: silence, one voice alone, the storm, her voice, the answer, home', () => {
    for (const { built } of ALL) {
      const first = built.lines[0], last = built.lines[4];
      // Nothing sounds before the first line, and the first line is the lead voice and nothing else.
      expect(built.notes[0].beat).toBeGreaterThanOrEqual(first.startBeat);
      expect(built.notes.filter((n) => n.beat < built.lines[1].startBeat).every((n) => n.inst === 'lead')).toBe(true);
      // The storm's half bar sits between the fourth line and the last, with no singing in it.
      const [b0, b1] = built.breakBeats!;
      expect(b1 - b0).toBe(2);
      expect(b1).toBeCloseTo(last.startBeat + 0.5);
      expect(built.notes.some((n) => n.beat >= b0 && n.beat < b1 - 0.5 && (n.inst === 'lead' || n.inst === 'second' || n.inst === 'mother'))).toBe(false);
      // The older voice joins partway through the last line, an octave under the lead.
      const mother = built.notes.filter((n) => n.inst === 'mother');
      expect(mother.length).toBe(3);   // she leaves the last note to the traveler
      expect(mother[0].beat).toBe(built.motherBeat);
      const lead = built.notes.filter((n) => n.inst === 'lead' && n.line === 4);
      mother.forEach((m) => expect(lead.find((l) => l.beat === m.beat)!.midi[0] - m.midi[0]).toBe(12));
      // The bell answers after the last note, and the way home comes after that.
      expect(built.partBeats.bell).toBeGreaterThan(built.lastNoteBeat);
      expect(built.codaBeat!).toBeGreaterThan(built.partBeats.bell);
      expect(built.totalBeats).toBeGreaterThan(built.codaBeat! + 16);
      // It grows: nothing but a voice, then harp and strings, then drums, then everything on the answer.
      const forces = (from: number, to: number) => new Set(built.notes.filter((n) => n.beat >= from && n.beat < to).map((n) => n.inst));
      expect(forces(built.lines[1].startBeat, built.lines[2].startBeat).has('harp')).toBe(true);
      expect(forces(built.lines[1].startBeat, built.lines[2].startBeat).has('strings')).toBe(true);
      expect(forces(built.lines[1].startBeat, built.lines[2].startBeat).has('timpani')).toBe(false);
      const loud = built.ending !== 'quiet';
      expect(forces(built.lines[3].startBeat, b0).has('timpani')).toBe(true);   // the fourth line is the same in every ending
      const answer = forces(built.answerBeat, built.answerBeat + 0.25);
      for (const inst of ['strings', 'harp']) expect(answer.has(inst as never)).toBe(true);
      expect(answer.has('timpani')).toBe(loud);
      // Only Restore answers on the bell; after the last note, Remix and Quiet never touch it.
      expect(answer.has('bell')).toBe(built.ending === 'restore');
      if (built.ending !== 'restore') expect(built.notes.some((n) => n.inst === 'bell' && n.beat >= built.answerBeat)).toBe(false);
      // Remix: the storm answers with a rhythm, and notes falling high like rain.
      if (built.ending === 'remix') {
        expect(forces(built.answerBeat, built.answerBeat + 4).has('pulse')).toBe(true);
        expect(built.notes.filter((n) => n.inst === 'harp' && n.beat > built.answerBeat && n.beat < built.answerBeat + 4 && n.midi[0] >= 76).length).toBeGreaterThan(10);
      }
      expect(answer.has('choir')).toBe(loud);
      // The last note itself is sung with nothing sounding against it.
      expect(built.notes.some((n) => n.beat === built.lastNoteBeat && n.inst !== 'lead' && n.inst !== 'mother')).toBe(false);
    }
  });

  it('keeps a steady meter: two bars a line, and about a second of rest between lines', () => {
    for (const { built } of ALL) {
      for (let li = 1; li < built.lines.length; li++) {
        const before = built.lines[li - 1], next = built.lines[li];
        const storm = li === built.lines.length - 1 ? 2 : 0;
        // Every line is eight beats, and the next begins a beat and a half after the last word ends.
        expect(next.startBeat - before.startBeat - storm).toBe(8);
        const last = before.syllables[7];
        expect(songSeconds(built, next.syllables[0].beat - (last.beat + last.dur) - storm)).toBeCloseTo(1.02, 1);
      }
      // And the song itself starts within three seconds.
      expect(songSeconds(built, built.lines[0].syllables[0].beat)).toBeLessThan(3);
    }
  });

  it('scores the town, street, doors, and people on their shared cues in every ending', () => {
    for (const { built } of ALL) {
      const C = built.codaBeat!;
      const at = (beat: number, inst: string) => built.notes.filter((n) => n.inst === inst && Math.abs(n.beat - C - beat) < 1e-9);
      expect(at(WAKE_BEATS.townLight, 'harp').length).toBeGreaterThan(0);
      expect(at(WAKE_BEATS.streetLight, built.ending === 'restore' ? 'bell' : 'harp').some((n) => n.vel <= 0.28)).toBe(true);
      expect(at(WAKE_BEATS.doors[0], 'strings').some((n) => n.dur >= WAKE_BEATS.people[0] - WAKE_BEATS.doors[0])).toBe(true);
      expect(at(WAKE_BEATS.people[0], 'harp').length).toBeGreaterThan(0);
      expect(at(WAKE_BEATS.people[0], 'choir').length > 0).toBe(built.ending !== 'quiet');
      expect(C + WAKE_BEATS.town).toBeGreaterThan(built.answerBeat);
      expect(built.totalBeats).toBe(C + WAKE_BEATS.end);
      // The existing orchestration carries the title; its visual cue creates no off-grid note.
      expect(built.notes.some((n) => Math.abs(n.beat - C - WAKE_BEATS.title) < 1e-9)).toBe(false);
      for (let b = WAKE_BEATS.title; b < WAKE_BEATS.street; b += 0.25) {
        expect(built.notes.some((n) => n.inst === 'strings' && n.beat <= C + b && n.beat + n.dur >= C + b)).toBe(true);
      }
      // Strings remain audible through the end even when recorded vocals mute the choir.
      expect(at(WAKE_BEATS.doors[0], 'strings').some((n) => n.beat + n.dur >= built.totalBeats)).toBe(true);
      const lastPersonAt = C + WAKE_BEATS.people.at(-1)!;
      expect(songDuration(built) - songSeconds(built, lastPersonAt)).toBeGreaterThanOrEqual(3.5);
      expect(built.notes.every((n) => n.dur > 0)).toBe(true);
      expect(built.notes.every((n) => n.beat < built.totalBeats && n.beat + n.dur <= built.totalBeats)).toBe(true);
    }
  });

  it('starts a recording on the downbeat and gives it the same two bars', () => {
    const one = ALL[0];
    const ids = one.song.lines.map((l) => `${l.part}-${l.layer.replace(/_/g, '-')}`);
    // A clip fitted by tools/vocals.py: a short lead-in, then six and a half beats of singing.
    const fitted = buildSong(one.song, one.motifId, { [ids[1]]: { onset: 0.06, end: 0.06 + 6.5 * 60 / 88, gain: 1 } });
    expect(fitted.lines[1].beats).toBe(8);
    expect(fitted.lines[1].syllables[0].beat).toBe(fitted.lines[1].startBeat + 0.5);
    expect(fitted.lines[2].startBeat - fitted.lines[1].startBeat).toBe(8);
    const sung = fitted.lines[1].syllables[7];
    expect(sung.beat + sung.dur).toBeLessThanOrEqual(fitted.lines[1].startBeat + 0.5 + 6.5);
    // A longer take, used as supplied, gets whole extra beats so its rest is never cut short.
    const long = buildSong(one.song, one.motifId, { [ids[1]]: { onset: 0.1, end: 5.9, gain: 1 } });
    expect(long.lines[1].beats).toBe(10);
    expect(long.lines[0].beats).toBe(8);   // the built-in voice's line
  });

  it('lets a recorded clip set the timing of its line', () => {
    const one = ALL[0];
    const id = `melody-${one.motifId.replace(/_/g, '-')}`;
    const recorded = buildSong(one.song, one.motifId, { [id]: { onset: 0.4, end: 5.2, gain: 1 } });
    expect(recorded.lines[0].vocalId).toBe(id);
    expect(recorded.lines[0].vocal).not.toBeNull();
    expect(recorded.lines[1].vocal).toBeNull();
    const syl = recorded.lines[0].syllables;
    // The words start when the singing starts and stay inside it, in order.
    expect(syl[0].beat).toBe(recorded.lines[0].startBeat + 0.5);
    for (let k = 1; k < 8; k++) expect(syl[k].beat).toBeGreaterThan(syl[k - 1].beat);
    expect(songSeconds(recorded, syl[7].beat - recorded.lines[0].startBeat)).toBeLessThan(5.2);
    // Its tune is marked, so the recording can replace it.
    expect(recorded.notes.filter((n) => n.line === 0 && n.inst === 'lead').every((n) => n.tune)).toBe(true);
  });

  it('builds the single line sung when a choice adds to the song', () => {
    const one = ALL.find((s) => s.song.lines[1].layer === 'moth')!;
    const soFar = { ...one.song, complete: false, lines: one.song.lines.slice(0, 2) };
    const phrase = buildPhrase(soFar, one.motifId);
    expect(phrase.lines).toHaveLength(1);
    expect(phrase.lines[0].part).toBe('harmony');
    expect(phrase.lines[0].syllables[0].beat).toBe(0.5);
    expect(phrase.totalBeats).toBe(9);
    expect(phrase.breakBeats).toBeNull();
    expect(phrase.notes.every((n) => n.beat >= 0.5 && n.beat < 9.5)).toBe(true);
    expect(phrase.notes.some((n) => n.part === 'harmony')).toBe(true);
  });

  it('maps beats to seconds and back, through the slow ending too', () => {
    const quiet = ALL.find((s) => s.built.ending === 'quiet')!.built;
    expect(quiet.ritardFrom).toBeLessThan(quiet.totalBeats);
    for (const beat of [0, 7.5, 20, quiet.ritardFrom, quiet.ritardFrom + 3, quiet.totalBeats]) {
      expect(songBeat(quiet, songSeconds(quiet, beat))).toBeCloseTo(beat, 9);
    }
  });

  it('splits words into syllables and finds a vowel for each', () => {
    expect(splitSyllables('A lit-tle lan-tern lights my way').map((s) => s.text)).toEqual(['A', 'lit', 'tle', 'lan', 'tern', 'lights', 'my', 'way']);
    expect(splitSyllables('lit-tle lan-tern').map((s) => s.wordStart)).toEqual([true, false, true, false]);
    expect(vowelOf('night')).toBe('a');
    expect(vowelOf('free')).toBe('i');
    expect(vowelOf('rests,')).toBe('e');
    expect(vowelOf('tune')).toBe('u');
    for (const { song } of ALL) for (const l of song.lines) for (const s of splitSyllables(l.text)) expect('aeiou').toContain(vowelOf(s.text));
  });
});
