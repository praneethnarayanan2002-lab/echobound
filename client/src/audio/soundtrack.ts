import * as Tone from 'tone';
import { audio } from './engine';
import tracks from './music.generated.json';

interface Track { url: string; seconds: number; handoff?: number }
const TRACKS = tracks as Record<string, Track>;

/** How far the soundtrack sits under the game's own music (which is built from the player's theme). */
const BED_DB = -15;
/** While a line of the song is sung, the soundtrack steps back this far. */
const DIP_DB = -12;

/**
 * The background soundtrack: two licensed orchestral tracks, retuned into A minor (tools/music.py),
 * under every place of the journey. The intro plays once as the story begins and hands over to a
 * seamless loop that carries on through every place. It runs on the music path (the Music slider),
 * steps back while a line of the song is sung, and is silent during the finale's song and in quiet
 * mode. Credits: Echobound_Art/music/CREDITS.md, shown on the journey card.
 */
class Soundtrack {
  private gain: Tone.Gain | null = null;
  private intro: Tone.Player | null = null;
  private loop: Tone.Player | null = null;
  private loading: Promise<void> | null = null;
  private playing = false;
  private dipped = false;
  private silenced = false;

  get available(): boolean { return !!TRACKS['journey-loop']; }

  private load(): Promise<void> {
    if (this.loading) return this.loading;
    this.gain = new Tone.Gain(0).connect(audio.musicDuck);
    const intro = TRACKS['journey-intro'], loop = TRACKS['journey-loop'];
    this.loading = Promise.all([
      intro ? new Promise<void>((done) => { this.intro = new Tone.Player({ url: intro.url, onload: () => done(), onerror: () => done() }).connect(this.gain!); }) : Promise.resolve(),
      new Promise<void>((done) => { this.loop = new Tone.Player({ url: loop.url, loop: true, onload: () => done(), onerror: () => done() }).connect(this.gain!); }),
    ]).then(() => undefined);
    return this.loading;
  }

  /** Begin the journey's soundtrack, if it is not already playing. Sound mode only. */
  async start(): Promise<void> {
    if (!this.available || this.playing || audio.mode !== 'sound' || !audio.started) return;
    this.playing = true;
    await this.load();
    if (!this.playing) return;
    for (const p of [this.intro, this.loop]) { try { p?.stop(); } catch { /* not started */ } }
    const now = Tone.now() + 0.1;
    const intro = TRACKS['journey-intro'];
    if (this.intro?.loaded && intro?.handoff) {
      // The intro once, then the loop takes over as its last swell fades.
      this.intro.start(now);
      this.intro.volume.setValueAtTime(0, now);
      const at = now + intro.handoff;
      this.loop?.loaded && this.loop.start(at);
      this.loop?.volume.setValueAtTime(-24, at);
      this.loop?.volume.linearRampToValueAtTime(0, at + 3.5);
      this.intro.volume.setValueAtTime(0, at + 0.5);
      this.intro.volume.linearRampToValueAtTime(-40, at + 4);
    } else if (this.loop?.loaded) {
      this.loop.start(now);
    }
    this.apply(2.5);
  }

  /** Step back while a line of the song is being sung. */
  dip(on: boolean) { this.dipped = on; this.apply(on ? 0.6 : 1.5); }

  /** Silent while the finale's song plays (and back afterwards). */
  silence(on: boolean) { this.silenced = on; this.apply(on ? 1.2 : 3); }

  /** Stop and forget everything (a new run starts it again from the intro). */
  stop() {
    this.playing = false;
    if (this.gain) this.gain.gain.rampTo(0, 0.6);
    const players = [this.intro, this.loop];
    // Unless it was started again meanwhile, stop the players once the fade is done.
    window.setTimeout(() => { if (!this.playing) players.forEach((p) => { try { p?.stop(); } catch { /* not started */ } }); }, 700);
  }

  private apply(seconds: number) {
    if (!this.gain) return;
    const db = this.silenced || !this.playing ? -Infinity : BED_DB + (this.dipped ? DIP_DB : 0);
    this.gain.gain.rampTo(db === -Infinity ? 0 : Tone.dbToGain(db), seconds);
  }
}

export const soundtrack = new Soundtrack();
