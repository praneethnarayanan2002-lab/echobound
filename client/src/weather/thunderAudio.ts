import * as Tone from 'tone';
import { audio } from '../audio/engine';

export interface ThunderOptions {
  /** 0 = directly overhead, 1 = far away */
  distance: number;
  /** -1 (left) .. 1 (right), toward the bolt */
  pan: number;
  /** Audio time to sound at. Defaults to now. */
  at?: number;
  /** Overall strength 0..1 */
  power?: number;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

let activeThunder = 0;

export function activeThunderCount() {
  return activeThunder;
}

/**
 * One synthesized thunderclap. Brown-noise rumble through a falling low-pass with a long
 * decay, plus a sharp white-noise crack for close strikes. Every parameter is jittered so
 * no two claps are identical. Nodes are disposed when the tail has finished.
 */
export function playThunder(opts: ThunderOptions): { duration: number } {
  if (!audio.started) return { duration: 0 };
  const distance = Math.min(1, Math.max(0, opts.distance));
  const power = opts.power ?? 1;
  const at = opts.at ?? Tone.now() + 0.02;
  const close = 1 - distance;

  const rumbleLen = rand(3.2, 5.2) + close * rand(0.5, 1.5);
  const panner = new Tone.Panner(Math.max(-1, Math.min(1, opts.pan * (0.4 + 0.6 * close)))).connect(audio.thunderVerb);
  const out = new Tone.Gain(Tone.dbToGain(-3 - distance * 12) * power).connect(panner);
  const nodes: Tone.ToneAudioNode[] = [panner, out];

  // Rumble body.
  const rumble = new Tone.Noise('brown');
  const lp = new Tone.Filter({ type: 'lowpass', frequency: 60, rolloff: -24, Q: 0.5 });
  const env = new Tone.Gain(0);
  rumble.chain(lp, env, out);
  const startFreq = rand(220, 420) * (0.35 + 0.65 * close);
  lp.frequency.setValueAtTime(startFreq, at);
  lp.frequency.exponentialRampToValueAtTime(rand(38, 60), at + rumbleLen);
  env.gain.setValueAtTime(0, at);
  env.gain.linearRampToValueAtTime(1, at + rand(0.015, 0.05) + distance * 0.25);
  // Rolling tail: a few random swells so the decay is not a straight line.
  let t = at + rand(0.2, 0.4);
  let level = 1;
  const swells = 2 + Math.floor(rand(0, 4));
  for (let i = 0; i < swells; i++) {
    level *= rand(0.45, 0.8);
    env.gain.linearRampToValueAtTime(level * rand(0.5, 0.75), t);
    t += rand(0.15, 0.4);
    env.gain.linearRampToValueAtTime(level, t);
    t += rand(0.2, 0.5);
  }
  env.gain.exponentialRampToValueAtTime(0.0008, Math.max(t + 0.5, at + rumbleLen));
  rumble.start(at).stop(at + rumbleLen + 0.5);
  nodes.push(rumble, lp, env);

  // Sub thump for weight.
  const sub = new Tone.Oscillator({ type: 'sine', frequency: rand(42, 58) });
  const subEnv = new Tone.Gain(0);
  sub.chain(subEnv, out);
  subEnv.gain.setValueAtTime(0, at);
  subEnv.gain.linearRampToValueAtTime(0.7 * close + 0.15, at + 0.03);
  subEnv.gain.exponentialRampToValueAtTime(0.0008, at + rand(1.0, 1.8));
  sub.frequency.setValueAtTime(sub.frequency.value as number, at);
  sub.frequency.exponentialRampToValueAtTime(30, at + 1.2);
  sub.start(at).stop(at + 2);
  nodes.push(sub, subEnv);

  // Crack layer only for nearer strikes: a tearing burst of filtered white noise, 2-3 hits.
  if (distance < 0.6) {
    const crack = new Tone.Noise('white');
    const hp = new Tone.Filter({ type: 'bandpass', frequency: rand(1800, 3600), Q: 0.6 });
    const cEnv = new Tone.Gain(0);
    crack.chain(hp, cEnv, out);
    const hits = 2 + Math.floor(rand(0, 2.5));
    let ct = at;
    for (let i = 0; i < hits; i++) {
      const peak = (0.9 - i * 0.22) * close;
      cEnv.gain.setValueAtTime(0.0001, ct);
      cEnv.gain.linearRampToValueAtTime(Math.max(0.02, peak), ct + 0.004);
      cEnv.gain.exponentialRampToValueAtTime(0.001, ct + rand(0.05, 0.14));
      ct += rand(0.035, 0.11);
    }
    hp.frequency.setValueAtTime(hp.frequency.value as number, at);
    hp.frequency.exponentialRampToValueAtTime(500, at + 0.5);
    crack.start(at).stop(at + 0.8);
    nodes.push(crack, hp, cEnv);
  }

  activeThunder++;
  const total = rumbleLen + 9; // reverb tail
  window.setTimeout(() => {
    for (const n of nodes) n.dispose();
    activeThunder--;
  }, Math.max(0, at - Tone.now()) * 1000 + total * 1000);

  if (distance < 0.45) audio.duckMusic(0.5 + distance * 0.5, 0.04, 0.3, 1.8, at);
  return { duration: rumbleLen };
}
