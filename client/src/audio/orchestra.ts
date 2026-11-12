import * as Tone from 'tone';

/**
 * The larger forces of the finale: strings that swell, a harp that runs, timpani, and a rising
 * shimmer of cymbal. They join the bell, pad, and pulse the scenes use, so the song can grow
 * from one voice alone to the whole town's worth of sound. All synthesized, like everything else.
 */
export type OrchestraId = 'strings' | 'harp' | 'timpani' | 'swell';

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export class Orchestra {
  private strings: Tone.PolySynth;
  private harp: Tone.PolySynth;
  private timpani: Tone.MembraneSynth;
  private swell: Tone.NoiseSynth;
  private nodes: Tone.ToneAudioNode[] = [];
  /** One fader per section, so the whole orchestra can be brought down together. */
  readonly gains: Tone.Gain[] = [];

  constructor(destination: Tone.ToneAudioNode, meter?: Tone.ToneAudioNode) {
    const out = (db: number) => {
      const g = new Tone.Gain(Tone.dbToGain(db)).connect(destination);
      if (meter) g.connect(meter);
      this.gains.push(g);
      return g;
    };

    // Strings: a section of detuned saws, slow to speak, rounded off on top, widened.
    this.strings = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'fatsawtooth', count: 3, spread: 28 },
      envelope: { attack: 0.42, decay: 0.5, sustain: 0.88, release: 2.4 },
    });
    this.strings.maxPolyphony = 14;
    const stringTone = new Tone.Filter({ type: 'lowpass', frequency: 2500, rolloff: -12, Q: 0.6 });
    const stringWidth = new Tone.Chorus({ frequency: 0.35, delayTime: 5, depth: 0.5, wet: 0.45 }).start();
    this.strings.chain(stringTone, stringWidth, out(-18));

    // Harp: a clean pluck with a long ring and a little answer from a delay. This is the whimsy.
    this.harp = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.003, decay: 1.3, sustain: 0, release: 1.4 },
    });
    this.harp.maxPolyphony = 16;
    const harpEcho = new Tone.FeedbackDelay({ delayTime: '8n.', feedback: 0.22, wet: 0.18 });
    this.harp.chain(harpEcho, out(-15));

    // Timpani: a deep drum with a real pitch and a long tail.
    this.timpani = new Tone.MembraneSynth({
      pitchDecay: 0.07, octaves: 1.6, oscillator: { type: 'sine' },
      envelope: { attack: 0.002, decay: 1.5, sustain: 0, release: 1.3 },
    });
    const drumTone = new Tone.Filter({ type: 'lowpass', frequency: 520, rolloff: -12 });
    this.timpani.chain(drumTone, out(-7));

    // A cymbal swell: bright noise that takes two seconds to arrive.
    this.swell = new Tone.NoiseSynth({ noise: { type: 'pink' }, envelope: { attack: 2.3, decay: 0.2, sustain: 1, release: 1.6 } });
    const swellTone = new Tone.Filter({ type: 'highpass', frequency: 3200, rolloff: -12 });
    this.swell.chain(swellTone, out(-17));

    this.nodes.push(stringTone, stringWidth, harpEcho, drumTone, swellTone);
  }

  play(id: OrchestraId, midi: number[], seconds: number, time: number, velocity: number) {
    if (id === 'strings') this.strings.triggerAttackRelease(midi.map(mtof), seconds, time, velocity);
    else if (id === 'harp') this.harp.triggerAttackRelease(midi.map(mtof), Math.max(0.2, seconds), time, velocity);
    else if (id === 'timpani') this.timpani.triggerAttackRelease(mtof(Math.min(...midi)), seconds, time, velocity);
    else this.swell.triggerAttackRelease(seconds, time, velocity);
  }

  dispose() {
    this.strings.dispose(); this.harp.dispose(); this.timpani.dispose(); this.swell.dispose();
    for (const n of this.nodes) n.dispose();
    for (const g of this.gains) g.dispose();
  }
}
