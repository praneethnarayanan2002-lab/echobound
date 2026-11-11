import * as Tone from 'tone';
import { MOTIFS, type MotifId } from '../shared/music';
import { audio } from './engine';

/**
 * UI and world sounds. All synthesized, all on the sfx bus, all built once and reused.
 * Every function is a no-op until audio has started, so quiet mode costs nothing.
 */
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const rand = (a: number, b: number) => a + Math.random() * (b - a);

class Sfx {
  private built = false;
  private room!: Tone.Reverb;
  private tick!: Tone.Synth;
  private chime!: Tone.PolySynth<Tone.FMSynth>;
  private sparkle!: Tone.PolySynth;
  private tap!: Tone.MembraneSynth;
  private sub!: Tone.MembraneSynth;
  private bigBell!: Tone.PolySynth<Tone.FMSynth>;
  private noise!: Tone.Noise;
  private sweepFilter!: Tone.Filter;
  private sweepGain!: Tone.Gain;
  private flutterGain!: Tone.Gain;
  private flutterFilter!: Tone.Filter;
  private lastTick = 0;
  /** The motif the chimes are voiced from, so interface sounds are in the player's key. */
  motif: MotifId = 'little_lantern';

  private ready(): boolean {
    if (!audio.started) return false;
    if (this.built) return true;
    this.built = true;
    const out = audio.sfxBus;
    this.room = new Tone.Reverb({ decay: 2.4, preDelay: 0.01, wet: 0.35 }).connect(out);

    this.tick = new Tone.Synth({ oscillator: { type: 'sine' }, envelope: { attack: 0.001, decay: 0.04, sustain: 0, release: 0.03 }, volume: -30 }).connect(out);
    this.chime = new Tone.PolySynth(Tone.FMSynth, {
      harmonicity: 3.5, modulationIndex: 6, envelope: { attack: 0.002, decay: 0.7, sustain: 0, release: 1.4 },
      modulationEnvelope: { attack: 0.002, decay: 0.2, sustain: 0, release: 0.3 }, volume: -17,
    }).connect(this.room);
    this.sparkle = new Tone.PolySynth(Tone.Synth, { oscillator: { type: 'triangle' }, envelope: { attack: 0.002, decay: 0.16, sustain: 0, release: 0.3 }, volume: -22 }).connect(this.room);
    this.tap = new Tone.MembraneSynth({ pitchDecay: 0.02, octaves: 2, envelope: { attack: 0.001, decay: 0.18, sustain: 0, release: 0.1 }, volume: -15 }).connect(this.room);
    this.sub = new Tone.MembraneSynth({ pitchDecay: 0.5, octaves: 2.2, oscillator: { type: 'sine' }, envelope: { attack: 0.004, decay: 1.1, sustain: 0, release: 0.6 }, volume: -7 }).connect(out);
    this.bigBell = new Tone.PolySynth(Tone.FMSynth, {
      harmonicity: 1.4, modulationIndex: 9, envelope: { attack: 0.004, decay: 4.5, sustain: 0.05, release: 6 },
      modulationEnvelope: { attack: 0.004, decay: 1.6, sustain: 0.1, release: 2 }, volume: -9,
    }).connect(this.room);

    // One noise source feeds the whooshes and the moth's flutter.
    this.noise = new Tone.Noise('pink').start();
    this.sweepFilter = new Tone.Filter({ type: 'bandpass', frequency: 600, Q: 1.8 });
    this.sweepGain = new Tone.Gain(0);
    this.noise.chain(this.sweepFilter, this.sweepGain, this.room);
    this.flutterFilter = new Tone.Filter({ type: 'bandpass', frequency: 2600, Q: 2 });
    this.flutterGain = new Tone.Gain(0);
    this.noise.chain(this.flutterFilter, this.flutterGain, out);
    return true;
  }

  private sweep(from: number, peak: number, to: number, seconds: number, level: number) {
    const t = Tone.now(), f = this.sweepFilter.frequency, g = this.sweepGain.gain;
    f.cancelScheduledValues(t); g.cancelScheduledValues(t);
    f.setValueAtTime(from, t); f.exponentialRampToValueAtTime(peak, t + seconds * 0.45); f.exponentialRampToValueAtTime(to, t + seconds);
    g.setValueAtTime(0.0001, t); g.linearRampToValueAtTime(level, t + seconds * 0.35); g.exponentialRampToValueAtTime(0.0001, t + seconds);
  }

  /** A tiny tick when a control is hovered. Rate-limited so sweeping the mouse stays quiet. */
  hover() {
    if (!this.ready()) return;
    const now = performance.now();
    if (now - this.lastTick < 70) return;
    this.lastTick = now;
    this.tick.triggerAttackRelease(rand(1500, 1900), 0.03);
  }

  /** The confirm chime, voiced from the player's own motif. */
  confirm(kind: 'trust' | 'resonance' | 'plain' | 'ending') {
    if (!this.ready()) return;
    const m = MOTIFS[this.motif].midi, t = Tone.now();
    const notes = kind === 'trust' ? [m[0], m[1], m[2]] : kind === 'resonance' ? [m[0], m[2], m[0] + 12] : kind === 'ending' ? [m[0], m[1], m[2], m[3]] : [m[0], m[2]];
    notes.forEach((n, i) => this.chime.triggerAttackRelease(mtof(n), 0.5, t + i * 0.07, 0.5 - i * 0.05));
  }

  /** A quick rising sparkle as a score vessel fills. */
  meter(kind: 'trust' | 'resonance') {
    if (!this.ready()) return;
    const t = Tone.now(), base = kind === 'trust' ? [84, 88, 91, 93] : [81, 88, 93, 96];
    base.forEach((n, i) => this.sparkle.triggerAttackRelease(mtof(n), 0.12, t + i * 0.055, 0.4));
  }

  /** Paper folding away. */
  fold() { if (this.ready()) this.sweep(420, 2600, 520, 0.85, 0.16); }

  /** The rush of a rune circle drawing itself. */
  whoosh() {
    if (!this.ready()) return;
    this.sweep(300, 3400, 1400, 0.6, 0.12);
    const t = Tone.now();
    this.sparkle.triggerAttackRelease(mtof(93), 0.2, t + 0.25, 0.25);
  }

  /** The deep sub-boom under the resonance shockwave. */
  boom(power = 1) {
    if (!this.ready()) return;
    this.sub.triggerAttackRelease(46, 0.9, Tone.now(), Math.min(1, 0.6 * power));
    this.sweep(160, 90, 50, 0.7, 0.2 * power);
  }

  /** The moth's wings. */
  flutter() {
    if (!this.ready()) return;
    const t = Tone.now(), g = this.flutterGain.gain;
    g.cancelScheduledValues(t);
    for (let i = 0; i < 9; i++) {
      g.setValueAtTime(0.0001, t + i * 0.036);
      g.linearRampToValueAtTime(0.05 * (1 - i / 11), t + i * 0.036 + 0.008);
      g.exponentialRampToValueAtTime(0.0001, t + i * 0.036 + 0.03);
    }
  }

  /** One tap of a steady pulse on the railing. `at` is an audio time on the beat. */
  pulseTap(at?: number, accent = false) {
    if (!this.ready()) return;
    this.tap.triggerAttackRelease(accent ? 110 : 98, 0.12, at ?? Tone.now(), accent ? 0.9 : 0.6);
  }

  /** A returning echo note: the chime, softer and a little late. */
  echoNote(midi: number, at?: number) {
    if (!this.ready()) return;
    this.chime.triggerAttackRelease(mtof(midi), 0.4, at ?? Tone.now(), 0.28);
  }

  /** The great bell of Lumen. */
  greatBell(at?: number) {
    if (!this.ready()) return;
    const t = at ?? Tone.now(), m = MOTIFS[this.motif].midi;
    this.bigBell.triggerAttackRelease([mtof(45), mtof(57), mtof(m[0] - 12)], 5, t, 0.95);
    this.bigBell.triggerAttackRelease(mtof(m[2] - 12), 4, t + 0.02, 0.4);
    this.sub.triggerAttackRelease(40, 1.4, t, 0.9);
  }

  /** Glass and light: the crystal rising, the storm shattering. */
  shimmer(count = 8) {
    if (!this.ready()) return;
    const t = Tone.now(), scale = [81, 84, 86, 88, 91, 93, 96];
    for (let i = 0; i < count; i++) this.sparkle.triggerAttackRelease(mtof(scale[Math.floor(Math.random() * scale.length)]), 0.1, t + i * 0.05 + Math.random() * 0.03, 0.2 + Math.random() * 0.2);
  }
}

export const sfx = new Sfx();
