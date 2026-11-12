import * as Tone from 'tone';
import type { Vowel } from './song';

/**
 * A synthesized singing voice. Free, offline, and exact: it sings whatever pitch it is given.
 *
 * It works the way a throat does. A bright buzzing source (two slightly detuned saws with a
 * little vibrato) is shaped by three resonances, the formants. Moving the formants changes
 * the vowel, so each syllable is sung on the vowel of its word. Consonants are not made;
 * the words themselves are shown on screen.
 */
const FORMANTS: Record<Vowel, [number, number, number]> = {
  a: [800, 1150, 2900],
  e: [400, 1900, 2700],
  i: [300, 2250, 3000],
  o: [450, 800, 2830],
  u: [325, 700, 2700],
};
const FORMANT_GAIN = [1, 0.55, 0.28];
const FORMANT_Q = [7, 9, 11];
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export interface VoiceShape {
  /** Scales every formant: below 1 for a larger, deeper throat. */
  throat: number;
  detuneCents: number;
  vibratoHz: number;
  vibratoCents: number;
  attack: number;
  release: number;
  /** Extra detuned sources for a choir. */
  width: number;
  volumeDb: number;
}

// Levels were set by measurement: narrow formant bands pass little of the source, so the singers
// need far more gain than an instrument to sit in front of the band.
export const LEAD_VOICE: VoiceShape = { throat: 1.0, detuneCents: 4, vibratoHz: 5.2, vibratoCents: 14, attack: 0.06, release: 0.26, width: 0, volumeDb: -2 };
export const KEEPER_VOICE: VoiceShape = { throat: 0.82, detuneCents: 5, vibratoHz: 4.6, vibratoCents: 11, attack: 0.07, release: 0.28, width: 0, volumeDb: -3 };
export const MOTHER_VOICE: VoiceShape = { throat: 0.93, detuneCents: 5, vibratoHz: 4.8, vibratoCents: 13, attack: 0.09, release: 0.4, width: 0, volumeDb: -4 };
export const CHOIR_VOICE: VoiceShape = { throat: 1.08, detuneCents: 9, vibratoHz: 4.9, vibratoCents: 8, attack: 0.4, release: 1.1, width: 1, volumeDb: -14 };

/** One monophonic singer. */
class Singer {
  private oscs: Tone.Oscillator[] = [];
  private vibrato: Tone.LFO;
  private filters: Tone.Filter[] = [];
  private env: Tone.AmplitudeEnvelope;
  private nodes: Tone.ToneAudioNode[] = [];
  private shape: VoiceShape;

  constructor(shape: VoiceShape, destination: Tone.ToneAudioNode) {
    this.shape = shape;
    const out = new Tone.Gain(Tone.dbToGain(shape.volumeDb)).connect(destination);
    // Rounded off well below the top: the source is a saw, and its upper buzz is what reads as noise.
    const air = new Tone.Filter({ type: 'lowpass', frequency: 3300, rolloff: -24 }).connect(out);
    this.env = new Tone.AmplitudeEnvelope({ attack: shape.attack, decay: 0.12, sustain: 0.85, release: shape.release }).connect(air);
    const source = new Tone.Gain(1.6);
    FORMANTS.a.forEach((f, i) => {
      const band = new Tone.Filter({ type: 'bandpass', frequency: f * shape.throat, Q: FORMANT_Q[i] });
      const level = new Tone.Gain(FORMANT_GAIN[i]).connect(this.env);
      source.connect(band);
      band.connect(level);
      this.filters.push(band);
      this.nodes.push(band, level);
    });
    this.vibrato = new Tone.LFO({ frequency: shape.vibratoHz, min: -shape.vibratoCents, max: shape.vibratoCents }).start();
    const spread = [-shape.detuneCents, shape.detuneCents, ...Array.from({ length: shape.width }, (_, i) => (i % 2 ? 1 : -1) * shape.detuneCents * (1.7 + i * 0.6))];
    for (const cents of spread) {
      const o = new Tone.Oscillator({ type: 'sawtooth', frequency: 440, detune: cents }).connect(source);
      this.vibrato.connect(o.detune);
      o.start();
      this.oscs.push(o);
    }
    this.nodes.push(out, air, source);
  }

  /** Sing one note. Pitch glides a little into each new note, as a voice does. */
  sing(midi: number, vowel: Vowel, time: number, seconds: number, velocity: number) {
    const hz = mtof(midi);
    // An exponential approach starting exactly at the note: a short glide, never a slow slide.
    for (const o of this.oscs) o.frequency.setTargetAtTime(hz, time, 0.012);
    FORMANTS[vowel].forEach((f, i) => this.filters[i].frequency.setTargetAtTime(f * this.shape.throat, time, 0.02));
    this.env.triggerAttackRelease(Math.max(0.08, seconds - this.shape.release * 0.5), time, velocity);
  }

  dispose() {
    this.vibrato.dispose();
    for (const o of this.oscs) o.dispose();
    this.env.dispose();
    for (const n of this.nodes) n.dispose();
  }
}

/** A voice that can hold several notes at once (the choir), or one (a soloist). */
export class SingingVoice {
  private singers: Singer[];
  private next = 0;

  constructor(shape: VoiceShape, destination: Tone.ToneAudioNode, voices = 1) {
    this.singers = Array.from({ length: voices }, () => new Singer(shape, destination));
  }

  sing(midi: number[], vowel: Vowel, time: number, seconds: number, velocity: number) {
    for (const m of midi) {
      this.singers[this.next % this.singers.length].sing(m, vowel, time, seconds, velocity);
      this.next++;
    }
  }

  dispose() { for (const s of this.singers) s.dispose(); }
}
