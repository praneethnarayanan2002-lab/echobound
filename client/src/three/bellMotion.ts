import { songSeconds, type Song } from '../audio/song';

/** The bell answers the held last syllable; the audio player uses this same beat. */
export function crossedBellStrike(song: Song, previousBeat: number, beat: number): boolean {
  return song.lines.some((line) => line.part === 'bell') && previousBeat < song.answerBeat && beat >= song.answerBeat;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const ease = (t: number) => t * t * (3 - 2 * t);

/** A clapper with its own counter-swing, driven by the song clock rather than wall time. */
export class BellMotion {
  private previousBeat = -Infinity;
  private seconds = 0;
  private angle = 0;

  advance(song: Song, beat: number, dt: number, bodyAngle: number, still: boolean) {
    if (dt <= 0) return { strike: false, angle: still ? 0 : this.angle };
    const strike = crossedBellStrike(song, this.previousBeat, beat);
    if (beat > this.previousBeat) this.seconds += dt;
    this.previousBeat = beat;

    const counterSwing = clamp(-bodyAngle * 0.7 + Math.sin(this.seconds * 2.3) * 0.012, -0.09, 0.09);
    const since = songSeconds(song, beat) - songSeconds(song, song.answerBeat);
    const sounds = song.ending !== 'quiet' && song.lines.some((line) => line.part === 'bell');
    let impact = 0;
    if (sounds && since >= -0.65 && since < 3.5) {
      // Draw back before the answer, meet the bell on its sound, then rebound and settle.
      impact = since < 0 ? 0.38 * ease(1 + since / 0.65) : 0.38 * Math.exp(-since * 1.7) * Math.cos(since * 7);
    }
    const rest = sounds && since >= -0.65 && since < 3.5 ? clamp(Math.abs(since) / 0.65, 0, 1) : 1;
    this.angle = still ? 0 : impact + counterSwing * rest * (song.ending === 'quiet' ? 0.35 : 1);
    return { strike, angle: this.angle };
  }
}
