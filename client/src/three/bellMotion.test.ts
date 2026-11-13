import { describe, expect, it } from 'vitest';
import fixtures from '../shared/fixtures/server-songs.json';
import { buildSong, songSeconds, type SongIn } from '../audio/song';
import type { MotifId } from '../shared/music';
import { BellMotion } from './bellMotion';

const songs = (fixtures as { motifId: MotifId; song: SongIn }[]).map(({ song, motifId }) => buildSong(song, motifId));
const restored = songs.find((song) => song.ending === 'restore')!;

describe('painted bell motion', () => {
  it('answers after the held syllable, exactly once, including when a frame crosses the cue', () => {
    for (const song of songs) {
      const motion = new BellMotion();
      // Only Restore strikes the great bell. Every ending marks its answer, once.
      const rings = song.ending === 'restore';
      expect(song.answerBeat).toBeGreaterThan(song.lastNoteBeat);
      expect(motion.advance(song, song.lastNoteBeat, 1 / 60, 0, false).answer).toBe(false);
      expect(motion.advance(song, song.answerBeat - 0.001, 1 / 60, 0, false).answer).toBe(false);
      const at = motion.advance(song, song.answerBeat + 0.001, 1 / 60, 0, false);
      expect(at.answer).toBe(true);
      expect(at.strike).toBe(rings);
      const next = motion.advance(song, song.answerBeat + 0.001, 1 / 60, 0, false);
      expect(next.answer || next.strike).toBe(false);
    }
  });

  it('leaves the old bell silent and still in Remix', () => {
    const remix = songs.find((song) => song.ending === 'remix')!;
    const motion = new BellMotion();
    for (const beat of [remix.answerBeat - 0.4, remix.answerBeat, remix.answerBeat + 0.7]) {
      const frame = motion.advance(remix, beat, 1 / 60, 0, false);
      expect(frame.strike).toBe(false);
      expect(Math.abs(frame.angle)).toBeLessThan(0.01);
    }
  });

  it('reaches its contact pose on the audio cue, then rebounds independently of the bell', () => {
    const motion = new BellMotion();
    const before = motion.advance(restored, restored.answerBeat - 0.4, 1 / 60, 0, false);
    const hit = motion.advance(restored, restored.answerBeat, 1 / 60, 0, false);
    const after = motion.advance(restored, restored.answerBeat + 0.7, 1 / 60, 0, false);
    expect(before.angle).toBeGreaterThan(0);
    expect(before.angle).toBeLessThan(hit.angle);
    expect(hit.angle).toBeCloseTo(0.38);
    expect(hit.strike).toBe(true);
    expect(after.angle).toBeLessThan(0);
  });

  it('freezes when paused and keeps reduced-motion mode still', () => {
    const motion = new BellMotion();
    const before = motion.advance(restored, restored.answerBeat - 0.2, 1 / 60, 0.1, false);
    expect(motion.advance(restored, restored.answerBeat - 0.2, 0, 0.1, false)).toEqual({ strike: false, answer: false, angle: before.angle });
    expect(motion.advance(restored, restored.answerBeat, 1 / 60, 0.1, true)).toEqual({ strike: true, answer: true, angle: 0 });
  });

  it('leaves the clapper gentle when the ending lets the great bell rest', () => {
    const quiet = songs.find((song) => song.ending === 'quiet')!;
    const motion = new BellMotion();
    expect(Math.abs(motion.advance(quiet, quiet.answerBeat, 1 / 60, 0, false).angle)).toBeLessThan(0.01);
  });

  it('waits for a recorded last syllable to finish before making contact', () => {
    const input = (fixtures as { motifId: MotifId; song: SongIn }[]).find(({ song }) => song.lines.some((l) => l.layer === 'restore'))!;
    const recorded = buildSong(input.song, input.motifId, { 'bell-restore': { onset: 0.3, end: 8.5, gain: 1 } });
    const last = recorded.lines.at(-1)!.syllables.at(-1)!;
    expect(recorded.answerBeat).toBeCloseTo(last.beat + last.dur);
    expect(songSeconds(recorded, recorded.answerBeat)).toBeGreaterThan(songSeconds(recorded, recorded.lastNoteBeat));
    const motion = new BellMotion();
    expect(motion.advance(recorded, last.beat, 1 / 60, 0, false).strike).toBe(false);
    expect(motion.advance(recorded, recorded.answerBeat, 1 / 60, 0, false)).toEqual({ strike: true, answer: true, angle: 0.38 });
  });
});
