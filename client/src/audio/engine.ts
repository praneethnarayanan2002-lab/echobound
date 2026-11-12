import * as Tone from 'tone';
import { BPM, LIMITS, MOTIFS, SECONDS_PER_BEAT, validatePlan, type MotifId, type MusicPlan } from '../shared/music';
import { Arrangement, flattenPlan, type FlatNote } from './compiler';
import { createVoice } from './instruments';
import { Emitter, type NoteVisualEvent } from './events';
import { InstrumentRack } from './instruments';

/**
 * The one audio engine. Lives outside React; components call into it.
 *
 * Signal flow:
 *   instruments → track gains → arrangement fader → musicBus ┐
 *   weather synths ───────────────────────────→ weatherBus ──┼→ master → limiter → out
 *   ui / world sfx ───────────────────────────────→ sfxBus ──┘
 */
class AudioEngine {
  /** 'sound' after Begin with sound, 'quiet' after Begin in quiet mode. */
  mode: 'off' | 'sound' | 'quiet' = 'off';
  started = false;
  muted = false;
  paused = false;

  master!: Tone.Gain;
  limiter!: Tone.Limiter;
  musicBus!: Tone.Gain;
  /** Ducking stage on the music path, pulled down briefly under close thunder. */
  musicDuck!: Tone.Gain;
  voiceBus!: Tone.Gain;
  weatherBus!: Tone.Gain;
  sfxBus!: Tone.Gain;
  analyser!: Tone.Analyser;
  rack!: InstrumentRack;
  /** Large hall shared by every thunderclap; rendered once at start. */
  thunderVerb!: Tone.Reverb;

  readonly notes = new Emitter<NoteVisualEvent>();
  /** Fires on every quarter-note beat with the beat index 0..15 within the loop. */
  readonly beats = new Emitter<{ beat: number; bar: number; audioTime: number }>();

  private current: Arrangement | null = null;
  /** The arrangement `current` is replacing, while `current` has not started sounding yet. */
  private replaced: Arrangement | null = null;
  private outgoing = new Set<Arrangement>();
  private starting: Promise<void> | null = null;
  private volumes = { master: 0.8, music: 0.9, weather: 0.8, sfx: 0.8, voice: 1 };
  private disposeTimers = new Map<Arrangement, number>();
  /** Instruments in the plan that is playing (or, in quiet mode, being shown). */
  planLabel = '';

  /** Must be called from inside a user gesture ("Begin with sound"). */
  start(): Promise<void> {
    if (this.started) return Promise.resolve();
    if (!this.starting) this.starting = this.build();
    return this.starting;
  }

  private async build(): Promise<void> {
    await Tone.start();
    this.limiter = new Tone.Limiter(-1).toDestination();
    this.master = new Tone.Gain(this.volumes.master).connect(this.limiter);
    this.analyser = new Tone.Analyser('waveform', 256);
    this.master.connect(this.analyser);
    this.musicBus = new Tone.Gain(this.volumes.music).connect(this.master);
    this.musicDuck = new Tone.Gain(1).connect(this.musicBus);
    this.weatherBus = new Tone.Gain(this.volumes.weather).connect(this.master);
    this.sfxBus = new Tone.Gain(this.volumes.sfx).connect(this.master);
    // The singing has its own way to the master: it is never dipped with the music, and has its own level.
    this.voiceBus = new Tone.Gain(this.volumes.voice).connect(this.master);
    this.rack = new InstrumentRack(this.musicDuck);
    this.thunderVerb = new Tone.Reverb({ decay: 9, preDelay: 0.03, wet: 0.6 }).connect(this.weatherBus);
    // Render every impulse response now, inside the start gesture, so no scene change ever hitches.
    await Promise.all([this.rack.ready(), this.thunderVerb.ready]);

    const transport = Tone.getTransport();
    transport.bpm.value = BPM;
    transport.timeSignature = 4;
    transport.scheduleRepeat((time) => {
      const beatAbs = Math.round(transport.getTicksAtTime(time) / transport.PPQ);
      const beat = ((beatAbs % 16) + 16) % 16;
      Tone.getDraw().schedule(() => this.beats.emit({ beat, bar: Math.floor(beat / 4), audioTime: time }), time);
    }, '4n', 0);
    transport.start('+0.05');
    this.stopQuietClock();
    this.started = true;
    this.mode = 'sound';
  }

  // ---- quiet mode ---------------------------------------------------------
  // No audio context at all. A silent clock walks the same plan at 88 BPM and emits the
  // same note and beat events, so every sound event still has its visual equivalent.
  private quietNotes: FlatNote[] = [];
  private quietNext: FlatNote[] | null = null;
  private quietTimer: number | null = null;
  private quietPos = 0;
  private quietLast = 0;

  startQuiet() {
    if (this.started || this.mode === 'quiet') return;
    this.mode = 'quiet';
    this.quietPos = 0;
    this.quietLast = performance.now();
    this.quietTimer = window.setInterval(() => this.quietTick(), 30);
  }

  private stopQuietClock() {
    if (this.quietTimer !== null) window.clearInterval(this.quietTimer);
    this.quietTimer = null;
    this.quietNotes = [];
    this.quietNext = null;
  }

  private quietTick() {
    const now = performance.now();
    const dt = Math.min(0.25, (now - this.quietLast) / 1000);
    this.quietLast = now;
    if (this.paused || document.hidden) return;
    const from = this.quietPos;
    const to = from + dt / SECONDS_PER_BEAT;
    for (let b = Math.ceil(from); b < to; b++) {
      if (b % 4 === 0 && this.quietNext) { this.quietNotes = this.quietNext; this.quietNext = null; }
      const beat = b % 16;
      this.beats.emit({ beat, bar: Math.floor(beat / 4), audioTime: 0 });
    }
    const loopFrom = from % 16, loopTo = loopFrom + (to - from);
    for (const n of this.quietNotes) {
      const hit = (n.beat >= loopFrom && n.beat < loopTo) || (n.beat + 16 >= loopFrom && n.beat + 16 < loopTo);
      if (hit) {
        this.notes.emit({ instrument: n.instrument, midi: n.event.midiNotes, velocity: n.event.velocity,
          durationBeats: n.event.durationBeats, beat: n.beat, motifIndex: n.motifIndex, audioTime: 0 });
      }
    }
    this.quietPos = to;
  }

  /** Play the four motif notes once, outside the arrangement. Works in both modes. */
  previewMotif(motifId: MotifId, spacing = 0.36) {
    const midi = MOTIFS[motifId].midi;
    const emit = (i: number, audioTime: number) => this.notes.emit({
      instrument: 'bell', midi: [midi[i]], velocity: 0.5, durationBeats: 1, beat: i, motifIndex: i, audioTime, preview: true,
    });
    if (this.mode !== 'sound') {
      midi.forEach((_, i) => window.setTimeout(() => emit(i, 0), i * spacing * 1000));
      return;
    }
    const voice = createVoice('bell');
    const gain = new Tone.Gain(Tone.dbToGain(-13)).connect(this.rack.inputs.bell);
    voice.output.connect(gain);
    const t0 = Tone.now() + 0.03;
    midi.forEach((m, i) => {
      const t = t0 + i * spacing;
      voice.trigger([m], 0.6, t, 0.5);
      Tone.getDraw().schedule(() => emit(i, t), t);
    });
    window.setTimeout(() => { voice.dispose(); gain.dispose(); }, (4 * spacing + 5) * 1000);
  }

  /** Sound one bell note now, outside any arrangement. Silent in quiet mode. */
  chime(midi: number, velocity = 0.5) {
    if (this.mode !== 'sound') return;
    const voice = createVoice('bell');
    const gain = new Tone.Gain(Tone.dbToGain(-11)).connect(this.rack.inputs.bell);
    voice.output.connect(gain);
    voice.trigger([midi], 1.2, Tone.now() + 0.02, velocity);
    window.setTimeout(() => { voice.dispose(); gain.dispose(); }, 6000);
  }

  get isRunning(): boolean {
    return this.started && !this.paused;
  }

  /** Seconds until the next bar boundary, and that boundary's audio time. */
  nextBar(): { time: number; inSeconds: number } {
    const time = Tone.getTransport().nextSubdivision('1m');
    return { time, inSeconds: Math.max(0, time - Tone.now()) };
  }

  /**
   * Queue a plan. It is validated first; an invalid plan is rejected (caller supplies a fallback).
   * The new arrangement starts at the next bar and crossfades over one bar.
   * If the overlap would exceed the voice cap, the old one fades first, then the new starts.
   */
  playPlan(plan: MusicPlan, fallback?: MusicPlan): { ok: boolean; errors: string[]; usedFallback: boolean } {
    if (this.mode === 'off') return { ok: false, errors: ['engine not started'], usedFallback: false };
    let chosen = plan;
    let usedFallback = false;
    const res = validatePlan(plan);
    if (!res.ok) {
      if (fallback && validatePlan(fallback).ok) { chosen = fallback; usedFallback = true; }
      else return { ok: false, errors: res.errors, usedFallback: false };
    }
    this.planLabel = chosen.tracks.map((t) => t.instrumentId).join(' + ');
    if (this.mode === 'quiet') {
      const flat = flattenPlan(chosen);
      if (this.quietNotes.length === 0) this.quietNotes = flat; else this.quietNext = flat;
      return { ok: true, errors: usedFallback ? res.errors : [], usedFallback };
    }

    // A queued arrangement that has not started sounding yet is simply replaced, so rapid
    // changes within one bar never stack up. The loop it was replacing keeps its fade-out.
    let prev = this.current;
    if (prev && Tone.now() < prev.startsAt) {
      prev.dispose();
      prev = this.replaced;
      if (prev) this.cancelDispose(prev);
    }

    const next = new Arrangement(chosen, this.rack, this.notes);
    const { time: barTime } = this.nextBar();
    const barSeconds = Tone.Time('1m').toSeconds();
    const immediate = chosen.transition === 'immediate';

    if (!prev) {
      next.start(barTime);
      next.fadeIn(barTime, 0.4);
    } else {
      const overlapVoices = prev.voiceEstimate + next.voiceEstimate;
      this.outgoing.add(prev);
      if (immediate) {
        prev.fadeOut(barTime, 0.25);
        next.start(barTime);
        next.fadeIn(barTime, 0.25);
        this.disposeLater(prev, barTime + 0.4);
      } else if (overlapVoices > LIMITS.maxVoices * 2) {
        // Too dense to overlap: fade out over a bar, then start the new loop on the following bar.
        prev.fadeOut(barTime, barSeconds);
        next.start(barTime + barSeconds);
        next.fadeIn(barTime + barSeconds, 0.5);
        this.disposeLater(prev, barTime + barSeconds + 0.2);
      } else {
        prev.fadeOut(barTime, barSeconds);
        next.start(barTime);
        next.fadeIn(barTime, barSeconds);
        this.disposeLater(prev, barTime + barSeconds + 0.2);
      }
    }
    this.replaced = prev;
    this.current = next;
    return { ok: true, errors: usedFallback ? res.errors : [], usedFallback };
  }

  private disposeLater(arr: Arrangement, audioTime: number) {
    this.cancelDispose(arr);
    // Synth release tails need a moment after the fader reaches zero.
    const ms = Math.max(0, (audioTime - Tone.now()) * 1000) + 1500;
    const id = window.setTimeout(() => {
      this.disposeTimers.delete(arr);
      arr.dispose();
      this.outgoing.delete(arr);
      if (this.replaced === arr) this.replaced = null;
    }, ms);
    this.disposeTimers.set(arr, id);
  }

  private cancelDispose(arr: Arrangement) {
    const id = this.disposeTimers.get(arr);
    if (id !== undefined) { window.clearTimeout(id); this.disposeTimers.delete(arr); }
  }

  /** Stop all music cleanly. Transport keeps running so weather and sfx stay on the grid. */
  stopMusic(fadeSeconds = 0.3) {
    this.planLabel = '';
    this.quietNotes = [];
    this.quietNext = null;
    if (!this.started) return;
    const now = Tone.now();
    for (const arr of [this.current, ...this.outgoing]) {
      if (!arr) continue;
      this.outgoing.add(arr);
      arr.fadeOut(now, fadeSeconds);
      arr.stop(now + fadeSeconds);
      this.disposeLater(arr, now + fadeSeconds);
    }
    this.current = null;
    this.replaced = null;
  }

  /** Remove every schedule and node from the old run. */
  resetRun() {
    this.planLabel = '';
    this.quietNotes = [];
    this.quietNext = null;
    if (!this.started) return;
    for (const id of this.disposeTimers.values()) window.clearTimeout(id);
    this.disposeTimers.clear();
    this.current?.dispose();
    this.current = null;
    this.replaced = null;
    for (const a of this.outgoing) a.dispose();
    this.outgoing.clear();
  }

  /** Dip the music under a close thunderclap and recover. */
  duckMusic(depth = 0.45, attack = 0.05, hold = 0.35, release = 1.6, at = Tone.now()) {
    if (!this.started) return;
    const g = this.musicDuck.gain;
    g.cancelScheduledValues(at);
    g.setValueAtTime(g.value, at);
    g.linearRampToValueAtTime(depth, at + attack);
    g.setValueAtTime(depth, at + attack + hold);
    g.linearRampToValueAtTime(1, at + attack + hold + release);
  }

  /** Step the whole game's sound back while a film plays, without touching the player's settings. */
  private hushed = false;
  hush(on: boolean) {
    this.hushed = on;
    if (this.started) this.master.gain.rampTo(on || this.muted ? 0 : this.volumes.master, 0.4);
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.started) this.master.gain.rampTo(m || this.hushed ? 0 : this.volumes.master, 0.08);
  }

  setVolume(bus: 'master' | 'music' | 'weather' | 'sfx' | 'voice', v: number) {
    const value = Math.min(1, Math.max(0, v));
    this.volumes[bus] = value;
    if (!this.started) return;
    if (bus === 'master') { if (!this.muted && !this.hushed) this.master.gain.rampTo(value, 0.05); }
    else if (bus === 'music') this.musicBus.gain.rampTo(value, 0.05);
    else if (bus === 'weather') this.weatherBus.gain.rampTo(value, 0.05);
    else if (bus === 'voice') this.voiceBus.gain.rampTo(value, 0.05);
    else this.sfxBus.gain.rampTo(value, 0.05);
  }

  getVolume(bus: 'master' | 'music' | 'weather' | 'sfx' | 'voice') {
    return this.volumes[bus];
  }

  async pause() {
    if (this.paused) return;
    this.paused = true;
    if (!this.started) return;
    this.master.gain.rampTo(0, 0.08);
    await new Promise((r) => setTimeout(r, 100));
    Tone.getTransport().pause();
    await (Tone.getContext().rawContext as AudioContext).suspend();
  }

  async resume() {
    if (!this.paused) return;
    if (!this.started) { this.paused = false; this.quietLast = performance.now(); return; }
    await (Tone.getContext().rawContext as AudioContext).resume();
    Tone.getTransport().start();
    this.paused = false;
    this.master.gain.rampTo(this.muted ? 0 : this.volumes.master, 0.3);
  }

  /** True while the engine has been suspended because the tab went to the background. */
  backgrounded = false;

  /** The tab was hidden: fade out and suspend, so nothing plays to an empty room. */
  async background() {
    if (!this.started || this.paused || this.backgrounded) return;
    this.backgrounded = true;
    this.master.gain.rampTo(0, 0.1);
    await new Promise((r) => setTimeout(r, 120));
    if (this.backgrounded) await (Tone.getContext().rawContext as AudioContext).suspend();
  }

  /** The tab is back. Resume and fade in; it never returns at full volume in one step.
   *  Resolves false if the browser refused, in which case the player must press something. */
  async foreground(): Promise<boolean> {
    if (!this.started || !this.backgrounded) return true;
    const ctx = Tone.getContext().rawContext as AudioContext;
    try { await ctx.resume(); } catch { /* handled below */ }
    if (ctx.state !== 'running') return false;
    this.backgrounded = false;
    if (!this.paused) this.master.gain.rampTo(this.muted || this.hushed ? 0 : this.volumes.master, 0.9);
    return true;
  }

  /** RMS loudness 0..1 from the master analyser; cheap, no allocation beyond Tone's buffer. */
  loudness(): number {
    if (!this.started) return 0;
    const buf = this.analyser.getValue() as Float32Array;
    let sum = 0;
    for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
    return Math.min(1, Math.sqrt(sum / buf.length) * 4);
  }

  waveform(): Float32Array | null {
    if (!this.started) return null;
    return this.analyser.getValue() as Float32Array;
  }

  debug() {
    const cur = this.current;
    return {
      started: this.started,
      mode: this.mode,
      paused: this.paused,
      activeLoops: (cur ? cur.parts.length : 0) + [...this.outgoing].reduce((n, a) => n + a.parts.length, 0),
      arrangements: (cur ? 1 : 0) + this.outgoing.size,
      scheduledEvents: (cur ? cur.eventCount : 0) + [...this.outgoing].reduce((n, a) => n + a.eventCount, 0),
      voices: (cur ? cur.voiceEstimate : 0) + [...this.outgoing].reduce((n, a) => n + a.voiceEstimate, 0),
      position: this.started ? String(Tone.getTransport().position).split('.')[0] : '-',
    };
  }
}

/** Module-level singleton: survives React StrictMode double-mounts and hot reloads of components. */
export const audio = new AudioEngine();

// These modules hold live singletons (GPU objects, audio nodes). A hot swap would leave two
// copies running, so in development an edit reloads the page instead.
if (import.meta.hot) import.meta.hot.accept(() => window.location.reload());
