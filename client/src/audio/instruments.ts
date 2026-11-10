import * as Tone from 'tone';
import type { InstrumentId } from '../shared/music';

/**
 * Application-owned synth presets. The model never touches these; it only picks
 * instrument IDs and bounded score data. Tuned by ear, not by defaults.
 *
 * Split in two so scene changes never hitch:
 *  - InstrumentRack: the expensive effect chains (reverbs render impulse responses).
 *    Built once when audio starts and shared by every arrangement.
 *  - Voice: the cheap per-arrangement synth. Created and disposed with each scene.
 */

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export class InstrumentRack {
  readonly inputs: Record<InstrumentId, Tone.Gain>;
  /** Slow filter sweep on the pad bus. Visuals read this for sky movement. */
  readonly padFilter: Tone.Filter;
  private nodes: Tone.ToneAudioNode[] = [];
  private reverbs: Tone.Reverb[] = [];

  constructor(destination: Tone.ToneAudioNode) {
    // Bell: shimmer (chorus) → dotted-eighth ping-pong → long hall.
    const bellIn = new Tone.Gain(1);
    const bellChorus = new Tone.Chorus({ frequency: 0.6, delayTime: 3.5, depth: 0.35, wet: 0.3 }).start();
    const bellDelay = new Tone.PingPongDelay({ delayTime: '8n.', feedback: 0.28, wet: 0.24 });
    const bellVerb = new Tone.Reverb({ decay: 5.5, preDelay: 0.02, wet: 0.45 });
    bellIn.chain(bellChorus, bellDelay, bellVerb, destination);

    // Pad: slow low-pass movement → wide chorus → very long hall.
    const padIn = new Tone.Gain(1);
    this.padFilter = new Tone.Filter({ frequency: 900, type: 'lowpass', rolloff: -24, Q: 0.7 });
    const padLfo = new Tone.LFO({ frequency: 0.07, min: 520, max: 1500 }).start();
    padLfo.connect(this.padFilter.frequency);
    const padChorus = new Tone.Chorus({ frequency: 0.25, delayTime: 6, depth: 0.6, wet: 0.5 }).start();
    const padVerb = new Tone.Reverb({ decay: 7, preDelay: 0.05, wet: 0.5 });
    padIn.chain(this.padFilter, padChorus, padVerb, destination);

    // Pulse: rounded off with a low-pass and a short room.
    const pulseIn = new Tone.Gain(1);
    const pulseFilter = new Tone.Filter({ frequency: 420, type: 'lowpass', rolloff: -12 });
    const pulseVerb = new Tone.Reverb({ decay: 1.6, preDelay: 0.01, wet: 0.18 });
    pulseIn.chain(pulseFilter, pulseVerb, destination);

    this.inputs = { bell: bellIn, pad: padIn, pulse: pulseIn };
    this.reverbs = [bellVerb, padVerb, pulseVerb];
    this.nodes = [bellIn, bellChorus, bellDelay, bellVerb, padIn, this.padFilter, padLfo, padChorus, padVerb, pulseIn, pulseFilter, pulseVerb];
  }

  /** Resolves when every impulse response has been rendered. */
  async ready(): Promise<void> {
    await Promise.all(this.reverbs.map((r) => r.ready));
  }

  dispose() {
    for (const n of this.nodes) n.dispose();
  }
}

export interface Voice {
  id: InstrumentId;
  trigger: (midi: number[], durationSec: number, time: number, velocity: number) => void;
  output: Tone.ToneAudioNode;
  dispose: () => void;
}

function createBell(): Voice {
  // Shimmering FM bell with a long tail: slightly inharmonic ratio, fast modulator decay.
  const synth = new Tone.PolySynth(Tone.FMSynth, {
    harmonicity: 3.01,
    modulationIndex: 11,
    oscillator: { type: 'sine' },
    envelope: { attack: 0.004, decay: 1.4, sustain: 0.05, release: 3.2 },
    modulation: { type: 'triangle' },
    modulationEnvelope: { attack: 0.002, decay: 0.35, sustain: 0.0, release: 0.6 },
    volume: -6,
  });
  synth.maxPolyphony = 8;
  return {
    id: 'bell',
    output: synth,
    trigger: (midi, dur, time, vel) => synth.triggerAttackRelease(midi.map(mtof), dur, time, vel),
    dispose: () => synth.dispose(),
  };
}

function createPad(): Voice {
  // Warm and wide: three detuned saws per voice, slow attack and release.
  const synth = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: 'fatsawtooth', count: 3, spread: 22 },
    envelope: { attack: 0.9, decay: 1.2, sustain: 0.75, release: 2.6 },
    volume: -14,
  });
  synth.maxPolyphony = 8;
  return {
    id: 'pad',
    output: synth,
    trigger: (midi, dur, time, vel) => synth.triggerAttackRelease(midi.map(mtof), dur, time, vel),
    dispose: () => synth.dispose(),
  };
}

function createPulse(): Voice {
  // Soft, round low pulse. Short pitch sweep, no click.
  const synth = new Tone.MembraneSynth({
    pitchDecay: 0.04,
    octaves: 2.5,
    oscillator: { type: 'sine' },
    envelope: { attack: 0.004, decay: 0.32, sustain: 0.0, release: 0.35 },
    volume: -4,
  });
  return {
    id: 'pulse',
    output: synth,
    // Monophonic: play the lowest note of a chord.
    trigger: (midi, dur, time, vel) => synth.triggerAttackRelease(mtof(Math.min(...midi)), dur, time, vel),
    dispose: () => synth.dispose(),
  };
}

export function createVoice(id: InstrumentId): Voice {
  switch (id) {
    case 'bell': return createBell();
    case 'pad': return createPad();
    case 'pulse': return createPulse();
  }
}
