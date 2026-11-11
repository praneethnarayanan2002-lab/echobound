import * as Tone from 'tone';
import { audio } from '../audio/engine';
import { sfx } from '../audio/sfx';
import { backdrop } from '../scene/backdrop';
import { NOTE_COLORS } from '../shared/music';
import { clouds } from '../weather/clouds';
import { rain } from '../weather/rain';
import { storm } from '../weather/storm';
import { TEX } from './atlas';
import { GOLD, WHITE, aurora, dustPuff, flash, glyphRise, prismRays, ringPulse, shockwave, sparkBurst } from './magic';
import { stage } from './stage';

/**
 * The three finale sequences. Each plays once, when its ending scene is entered. They take
 * the storm from its peak to its resolution and land their key moment on a bar line.
 */
type Finale = 'E_RESTORE' | 'E_REMIX' | 'E_QUIET';
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const PALE = 0xe8e0ff;

let timers: number[] = [];
let active: Finale | null = null;
let clock = 0;
let acc = 0;

const later = (ms: number, fn: () => void) => { timers.push(window.setTimeout(fn, ms)); };
const anchor = (n: string) => backdrop.anchor(n);

export function stopFinale() {
  for (const t of timers) window.clearTimeout(t);
  timers = [];
  active = null;
}

/** Milliseconds until the key moment, placed on a bar line when there is music to place it on. */
function toTheBar(minMs: number): { ms: number; at?: number } {
  if (!audio.started) return { ms: minMs };
  const bar = Tone.Time('1m').toSeconds();
  let at = audio.nextBar().time;
  while ((at - Tone.now()) * 1000 < minMs) at += bar;
  return { ms: (at - Tone.now()) * 1000, at };
}

/** Hold the storm at its height for the opening seconds of a finale. */
function holdTheStorm() {
  storm.target = 1;
  storm.intensity = Math.max(storm.intensity, 0.9);
  clouds.cover = 0.9;
  clouds.part = 0;
  rain.mode = 'open';
}

function restore() {
  // Dark, at the storm's height. Then lightning finds the bell.
  holdTheStorm();
  backdrop.setLightLevel(0.12);
  aurora.target = 0;
  const { ms, at } = toTheBar(stage.calm ? 300 : 1500);
  later(ms, () => {
    const bell = anchor('bell');
    storm.strike({ target: bell, close: true, tint: 0xffe2a0, silent: true });
    sfx.greatBell(at);
    stage.hitPause(90);
    stage.shake(11);
    flash(bell.x, bell.y, WHITE, 900, 0.5, 0.75);
    flash(bell.x, bell.y, GOLD, 1300, 1.4, 0.6);
    prismRays(bell.x, bell.y, [GOLD, 0xfff0c8, 0xffb86b], 24, stage.height * 1.1);
    shockwave(bell.x, bell.y, 1.4, GOLD);
    sparkBurst(bell.x, bell.y, GOLD, 110, 1.7);
    backdrop.punch(0.06);
    // The shockwave of light tears the clouds open and the storm lets go.
    clouds.part = 1;
    clouds.cover = 0;
    storm.target = 0.06;
    rain.mode = 'none';
    aurora.target = 0.9;
    // Windows ignite across town, one by one.
    const lights = backdrop.lightPoints(34);
    lights.forEach((p, i) => {
      const d = 0.35 + i * 0.1;
      flash(p.x, p.y, GOLD, 90, 0.7, 0.8, d);
      if (i % 3 === 0) sparkBurst(p.x, p.y, GOLD, 6, 0.4, d);
    });
    for (let step = 1; step <= 10; step++) later(step * 380, () => backdrop.setLightLevel(0.12 + step * 0.17));
    for (let r = 1; r <= 4; r++) ringPulse(bell.x, bell.y, GOLD, 520 + r * 240, 1.4, r * 0.5);
  });
}

function remix() {
  // The storm shatters into colored fragments that rain down as notes.
  holdTheStorm();
  const { ms } = toTheBar(stage.calm ? 300 : 1300);
  later(ms, () => {
    const sky = anchor('sky'), W = stage.width;
    stage.hitPause(70);
    stage.shake(8);
    sfx.shimmer(16);
    flash(sky.x, sky.y, WHITE, 1100, 0.45, 0.6);
    shockwave(sky.x, sky.y, 1.1, NOTE_COLORS[2]);
    const n = Math.round(150 * stage.density);
    for (let i = 0; i < n; i++) {
      const color = NOTE_COLORS[i % 4];
      stage.glow.spawn({
        x: rand(0.1, 1) * W, y: rand(-0.05, 0.3) * stage.height, vx: rand(-160, 160), vy: rand(-120, 80), ay: rand(260, 420), drag: 0.5,
        life: rand(1.6, 3.2), size: rand(14, 30), endSize: 8, color, alpha: 0.9, fadeIn: 0.03, tex: TEX.shard, rotation: rand(0, 6.28), spin: rand(-7, 7), delay: rand(0, 0.25),
      });
    }
    clouds.part = 1;
    clouds.cover = 0;
    storm.target = 0.3;
    rain.palette = NOTE_COLORS;
    aurora.target = 0.7;
    backdrop.setLightLevel(1.3);
  });
}

function quiet() {
  // No strike, no shockwave. The wind simply dies.
  storm.target = 0.03;
  storm.intensity = Math.min(storm.intensity, 0.5);
  clouds.part = 1;
  later(900, () => { clouds.cover = 0; });
  aurora.target = 0.08;
  backdrop.setLightLevel(0.5);
  const sun = anchor('sun');
  later(stage.calm ? 200 : 1600, () => { flash(sun.x, sun.y, 0xffe6c8, 900, 3.2, 0.3); for (let s = 1; s <= 6; s++) later(s * 500, () => backdrop.setLightLevel(0.5 + s * 0.05)); });
}

/** Begin a finale. `fresh` is false when the ending is being resumed after a reload: it is then shown resolved. */
export function playFinale(id: Finale, fresh: boolean) {
  stopFinale();
  active = id;
  clock = 0;
  acc = 0;
  if (!fresh) {
    clouds.part = 1;
    aurora.target = id === 'E_RESTORE' ? 0.9 : id === 'E_REMIX' ? 0.7 : 0.08;
    return;
  }
  // The traveler holds the lantern high through the finale's key moment.
  if (id !== 'E_QUIET') later(600, () => backdrop.pose('traveler', 'playing', 7));
  if (id === 'E_RESTORE') restore();
  else if (id === 'E_REMIX') remix();
  else quiet();
}

/** Per-step ambience that belongs to an ending for as long as it is on screen. */
export function stepFinale(dt: number) {
  if (!active) return;
  clock += dt;
  const W = stage.width, H = stage.height, d = stage.density;
  if (active === 'E_QUIET') {
    // Particles settle like snow, and now and then a window wakes.
    acc += 7 * dt * d;
    while (acc >= 1) {
      acc -= 1;
      stage.glow.spawn({
        x: rand(0, W), y: -10, vx: rand(-10, 10), vy: rand(18, 40), wander: 9, life: rand(9, 14), size: rand(4, 9), endSize: 3,
        color: Math.random() < 0.3 ? 0xffd9e6 : 0xffffff, alpha: 0.6, fadeIn: 0.1, tex: TEX.flake, twinkle: rand(0.2, 0.6),
      });
    }
    if (Math.random() < dt * 0.7) {
      const pts = backdrop.lightPoints(40);
      const p = pts[Math.floor(Math.random() * pts.length)];
      if (p) flash(p.x, p.y, 0xffe6b0, 70, 2.2, 0.5);
    }
  } else if (active === 'E_REMIX' && clock > 1.5) {
    // Falling drops land as notes.
    acc += 2.2 * dt * d;
    while (acc >= 1) {
      acc -= 1;
      const p = backdrop.project(rand(0.25, 0.98), rand(0.72, 0.95));
      const color = NOTE_COLORS[Math.floor(Math.random() * 4)];
      glyphRise(p.x, p.y, color, 22);
      ringPulse(p.x, p.y, color, 70, 0.6);
    }
  } else if (active === 'E_RESTORE' && clock > 2.5) {
    acc += 1.4 * dt * d;
    while (acc >= 1) {
      acc -= 1;
      const t = anchor('town');
      dustPuff(t.x + rand(-0.12, 0.12) * W, t.y + rand(-0.05, 0.08) * H, GOLD, 5, 40);
    }
  }
}

/** A beat of the music, as an ending hears it. */
export function finaleBeat(beat: number) {
  if (active === 'E_REMIX' && clock > 1.2) {
    // The town re-colors itself as each note lands, and the rain keeps time.
    const color = NOTE_COLORS[beat % 4];
    backdrop.tint(color, 0.22);
    const f = anchor('floor');
    ringPulse(f.x, f.y, color, 320, 0.6);
    rain.push(f.x, f.y, 420);
  } else if (active === 'E_RESTORE' && clock > 2 && beat % 4 === 0) {
    const b = anchor('bell');
    ringPulse(b.x, b.y, GOLD, 620, 1.3);
    ringPulse(b.x, b.y, PALE, 380, 1.0, 0.12);
  }
}

if (import.meta.hot) import.meta.hot.accept(() => window.location.reload());
