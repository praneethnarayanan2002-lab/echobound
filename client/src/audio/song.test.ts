import { describe, expect, it } from 'vitest';
import songs from '../shared/fixtures/server-songs.json';
import { MOTIFS, SCALE_PITCH_CLASSES, type MotifId } from '../shared/music';
import { buildSong, songBeat, songDuration, songSeconds, splitSyllables, vowelOf, type SongIn } from './song';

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
          expect(m).toBeGreaterThanOrEqual(45);
          expect(m).toBeLessThanOrEqual(88);
        }
        expect(Math.abs(n.beat * 4 - Math.round(n.beat * 4))).toBeLessThan(1e-9);
        expect(n.dur).toBeGreaterThan(0);
        expect(n.vel).toBeGreaterThan(0);
        expect(n.vel).toBeLessThanOrEqual(0.6);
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
      for (const n of built.notes) expect(n.beat).toBeGreaterThanOrEqual(built.partBeats[n.part] - 0.5);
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
      expect(seconds).toBeGreaterThan(34);
      expect(seconds).toBeLessThan(42);
    }
  });

  it('maps beats to seconds and back, through the slow ending too', () => {
    const quiet = ALL.find((s) => s.built.ending === 'quiet')!.built;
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
