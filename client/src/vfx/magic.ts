import { Container, Filter, GlProgram, Graphics, Sprite, Texture } from 'pixi.js';
import { ShockwaveFilter, vertex } from 'pixi-filters';
import { sfx } from '../audio/sfx';
import { backdrop } from '../scene/backdrop';
import { NOTE_COLORS } from '../shared/music';
import { TEX } from './atlas';
import { stage } from './stage';

/**
 * The magic effects. Each is a named, parameterized function any scene can call.
 * Everything is pooled: orbs, rune circles, and threads are fixed arrays reused forever.
 */

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;
export const GOLD = 0xffd27a;
export const CYAN = 0x7df3ff;
export const MINT = 0x8dffc8;
export const LILAC = 0xcbb0ff;
export const ROSE = 0xff8fc0;
export const WHITE = 0xffffff;

// ---------------------------------------------------------------- simple bursts

/** Radial sparks: fast, light, pulled down a little, with a few four-point glints. */
export function sparkBurst(x: number, y: number, color: number, count = 40, power = 1, delay = 0) {
  const n = Math.round(count * stage.density);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, sp = rand(60, 360) * power;
    stage.glow.spawn({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40 * power, ay: 170, drag: 1.7,
      life: rand(0.5, 1.3), size: rand(7, 15), endSize: 1, color: i % 5 === 0 ? WHITE : color, fadeIn: 0.03,
      tex: i % 4 === 0 ? TEX.spark : TEX.glow, spin: rand(-4, 4), delay,
    });
  }
}

/** A soft, slow puff of glitter that hangs and drifts (moth dust, crystal light). */
export function dustPuff(x: number, y: number, color: number, count = 30, spread = 60) {
  const n = Math.round(count * stage.density);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, r = Math.random() * spread;
    stage.glow.spawn({
      x: x + Math.cos(a) * r * 0.3, y: y + Math.sin(a) * r * 0.3, vx: Math.cos(a) * r * 1.2, vy: Math.sin(a) * r * 1.2 - 20,
      ay: 26, drag: 1.3, wander: 30, life: rand(1.2, 2.8), size: rand(4, 10), endSize: 1, color, twinkle: rand(1.5, 4),
      tex: i % 3 === 0 ? TEX.spark : TEX.glow, alpha: 0.9,
    });
  }
}

/** A single large bloom of light. */
export function flash(x: number, y: number, color: number, size = 300, life = 0.5, alpha = 0.6, delay = 0) {
  stage.glow.spawn({ x, y, life, size: size * 0.5, endSize: size, color, alpha, fadeIn: 0.06, delay });
}

/** A thin expanding ring. */
export function ringPulse(x: number, y: number, color: number, size = 220, life = 0.7, delay = 0) {
  stage.glow.spawn({ x, y, life, size: 20, endSize: size, color, alpha: 0.9, fadeIn: 0.05, tex: TEX.ring, delay });
}

/** Thin rays of colored light thrown outward (the crystal's refracted light, the bell's first ring). */
export function prismRays(x: number, y: number, colors: readonly number[], count = 18, length = 420) {
  const n = Math.round(count * Math.max(0.5, stage.density));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + rand(-0.1, 0.1);
    stage.glow.spawn({
      x: x + Math.cos(a) * length * 0.5, y: y + Math.sin(a) * length * 0.5, vx: Math.cos(a) * 60, vy: Math.sin(a) * 60,
      life: rand(0.9, 1.6), size: length, endSize: length * 1.25, stretch: 1, color: colors[i % colors.length], alpha: 0.5, fadeIn: 0.15,
      tex: TEX.streak, rotation: a - Math.PI / 2, spin: 0.25, delay: i * 0.012,
    });
  }
}

/** A note glyph that rises and dissolves. */
export function glyphRise(x: number, y: number, color: number, size = 26) {
  stage.glow.spawn({
    x, y, vx: rand(-14, 14), vy: rand(-55, -30), wander: 22, life: rand(2.4, 4), size, endSize: size * 0.7, color,
    fadeIn: 0.15, tex: TEX.note1 + Math.floor(Math.random() * 3), rotation: rand(-0.3, 0.3), spin: rand(-0.4, 0.4), alpha: 0.95,
  });
}

// ---------------------------------------------------------------- orbs with ribbon trails

interface Orb {
  active: boolean; delay: number; t: number; dur: number;
  x0: number; y0: number; cx: number; cy: number; x1: number; y1: number;
  x: number; y: number; color: number; size: number; burst: number; glyph: boolean;
  onArrive: (() => void) | null;
}
const ORBS: Orb[] = Array.from({ length: 40 }, () => ({
  active: false, delay: 0, t: 0, dur: 1, x0: 0, y0: 0, cx: 0, cy: 0, x1: 0, y1: 0, x: 0, y: 0, color: 0, size: 14, burst: 0, glyph: false, onArrive: null,
}));

export interface OrbOptions {
  from: { x: number; y: number }; to: { x: number; y: number };
  color: number; dur?: number; delay?: number; size?: number;
  /** Sideways bow of the path as a fraction of its length. Negative bows the other way. */
  arc?: number;
  /** Sparks released on arrival; 0 for none. */
  burst?: number;
  glyph?: boolean;
  onArrive?: () => void;
}

/** Launch a glowing orb along a curved path. It sheds a ribbon of light and can burst on arrival. */
export function launchOrb(o: OrbOptions) {
  const orb = ORBS.find((q) => !q.active);
  if (!orb) return;
  const dx = o.to.x - o.from.x, dy = o.to.y - o.from.y, arc = o.arc ?? 0.25;
  orb.active = true; orb.delay = o.delay ?? 0; orb.t = 0; orb.dur = o.dur ?? 1;
  orb.x0 = o.from.x; orb.y0 = o.from.y; orb.x1 = o.to.x; orb.y1 = o.to.y;
  orb.cx = o.from.x + dx / 2 - dy * arc; orb.cy = o.from.y + dy / 2 + dx * arc;
  orb.x = o.from.x; orb.y = o.from.y; orb.color = o.color; orb.size = o.size ?? 16; orb.burst = o.burst ?? 30;
  orb.glyph = !!o.glyph; orb.onArrive = o.onArrive ?? null;
}

function stepOrbs(dt: number) {
  for (const o of ORBS) {
    if (!o.active) continue;
    if (o.delay > 0) { o.delay -= dt; continue; }
    const px = o.x, py = o.y;
    o.t = Math.min(1, o.t + dt / o.dur);
    // Ease out so the orb decelerates into its peak, then bursts.
    const e = 1 - Math.pow(1 - o.t, 2.2), u = 1 - e;
    o.x = u * u * o.x0 + 2 * u * e * o.cx + e * e * o.x1;
    o.y = u * u * o.y0 + 2 * u * e * o.cy + e * e * o.y1;
    // Ribbon: overlapping soft beads laid along the segment just travelled.
    const segs = Math.max(1, Math.min(5, Math.round(Math.hypot(o.x - px, o.y - py) / 7)));
    for (let i = 0; i < segs; i++) {
      const k = i / segs;
      stage.glow.spawn({ x: px + (o.x - px) * k, y: py + (o.y - py) * k, life: 0.7, size: o.size * 0.72, endSize: 1.5, color: o.color, alpha: 0.6, fadeIn: 0.01 });
    }
    stage.glow.spawn({ x: o.x, y: o.y, life: 0.09, size: o.size * 1.9, color: WHITE, alpha: 0.9, fadeIn: 0.01 });
    if (Math.random() < 0.35) {
      stage.glow.spawn({ x: o.x, y: o.y, vx: rand(-30, 30), vy: rand(-30, 30), ay: 60, life: rand(0.4, 0.9), size: rand(4, 8), endSize: 1, color: o.color, tex: TEX.spark, spin: rand(-5, 5) });
    }
    if (o.t >= 1) {
      o.active = false;
      if (o.burst > 0) {
        sparkBurst(o.x, o.y, o.color, o.burst, 0.8);
        flash(o.x, o.y, o.color, 150, 0.4, 0.5);
        ringPulse(o.x, o.y, o.color, 130, 0.55);
      }
      if (o.glyph) glyphRise(o.x, o.y, o.color, 30);
      const cb = o.onArrive; o.onArrive = null; cb?.();
    }
  }
}

/** A motif note as light: a colored orb rises from the lantern, trails a ribbon, and bursts at its peak. */
export function noteBurst(motifIndex: number, from: { x: number; y: number }, strength = 1) {
  const color = NOTE_COLORS[((motifIndex % 4) + 4) % 4];
  const spread = (motifIndex - 1.5) * 86;
  const to = { x: from.x + spread + rand(-14, 14), y: from.y - rand(190, 250) * strength };
  flash(from.x, from.y, color, 70 * strength, 0.3, 0.3);
  launchOrb({ from, to, color, dur: 0.62, arc: (motifIndex % 2 ? 0.22 : -0.22), size: 13, burst: Math.round(18 * strength), glyph: true });
}

// ---------------------------------------------------------------- resonance shockwave

const shock = new ShockwaveFilter({ amplitude: 22, wavelength: 150, speed: 780, brightness: 1.12, radius: -1 });
let shockLeft = 0;

/** An expanding ring of force. The filter bends the painted scenery as the wave passes. */
export function shockwave(x: number, y: number, power = 1, color = CYAN) {
  sfx.boom(power);
  ringPulse(x, y, color, 900 * power, 1.0);
  ringPulse(x, y, WHITE, 620 * power, 0.75, 0.06);
  flash(x, y, color, 420 * power, 0.5, 0.55);
  sparkBurst(x, y, color, Math.round(46 * power), 1.3);
  if (stage.calm || stage.density < 0.5) return; // no distortion at the lowest tier or with reduced motion
  shock.center = { x, y };
  shock.amplitude = 22 * power;
  shock.time = 0;
  if (shockLeft <= 0) backdrop.setExtraFilters([shock]);
  shockLeft = 1.7;
}

// ---------------------------------------------------------------- rune circles

class RuneCircle {
  readonly root = new Container();
  private g = new Graphics();
  private runes: Sprite[] = [];
  age = -1; life = 2.8; radius = 90; color = GOLD; x = 0; y = 0;

  constructor() {
    this.root.addChild(this.g);
    for (let i = 0; i < 6; i++) {
      const s = new Sprite(stage.atlas[TEX.runeA + (i % 3)]);
      s.anchor.set(0.5); s.blendMode = 'add';
      this.runes.push(s); this.root.addChild(s);
    }
    this.root.blendMode = 'add';
    this.root.visible = false;
  }

  start(x: number, y: number, color: number, radius: number, life: number) {
    this.x = x; this.y = y; this.color = color; this.radius = radius; this.life = life; this.age = 0;
    this.root.visible = true;
    this.root.position.set(x, y);
    // Seen from above and tilted away: a circle on the ground under the action point.
    this.root.scale.set(1, 0.36);
  }

  update(dt: number) {
    if (this.age < 0) return;
    this.age += dt;
    if (this.age >= this.life) { this.age = -1; this.root.visible = false; return; }
    const draw = Math.min(1, this.age / 0.75);
    const fade = Math.min(1, (this.life - this.age) / 0.7);
    const R = this.radius, c = this.color, g = this.g, spin = this.age * 0.9;
    g.clear();
    // The rings draw themselves, in opposite directions.
    g.arc(0, 0, R, spin, spin + TAU * draw).stroke({ width: 3, color: c, alpha: 0.95 * fade });
    g.arc(0, 0, R * 0.74, -spin * 1.4, -spin * 1.4 - TAU * draw, true).stroke({ width: 2, color: WHITE, alpha: 0.7 * fade });
    g.arc(0, 0, R * 1.16, spin * 0.5, spin * 0.5 + TAU * draw * 0.85).stroke({ width: 1.2, color: c, alpha: 0.5 * fade });
    // An inscribed star, stroked edge by edge.
    const pts = 5, edges = Math.floor(draw * pts + 0.001);
    for (let i = 0; i < edges; i++) {
      const a0 = spin + (i * 2 * TAU) / pts, a1 = spin + ((i + 1) * 2 * TAU) / pts;
      g.moveTo(Math.cos(a0) * R * 0.74, Math.sin(a0) * R * 0.74).lineTo(Math.cos(a1) * R * 0.74, Math.sin(a1) * R * 0.74).stroke({ width: 1.5, color: c, alpha: 0.6 * fade });
    }
    for (let i = 0; i < 12; i++) {
      const a = -spin * 0.6 + (i / 12) * TAU;
      if (i / 12 > draw) break;
      g.moveTo(Math.cos(a) * R * 0.96, Math.sin(a) * R * 0.96).lineTo(Math.cos(a) * R * 1.07, Math.sin(a) * R * 1.07).stroke({ width: 2, color: c, alpha: 0.8 * fade });
    }
    this.runes.forEach((s, i) => {
      const a = spin + (i / this.runes.length) * TAU;
      s.position.set(Math.cos(a) * R * 0.87, Math.sin(a) * R * 0.87);
      s.rotation = a + Math.PI / 2;
      s.scale.set((R / 90) * 0.42, (R / 90) * 0.42 * 2.4); // counter the tilt so glyphs stay legible
      s.tint = c;
      s.alpha = Math.max(0, Math.min(1, draw * this.runes.length - i)) * fade;
    });
    if (Math.random() < 0.5 * stage.density) {
      const a = Math.random() * TAU;
      stage.glow.spawn({ x: this.x + Math.cos(a) * R, y: this.y + Math.sin(a) * R * 0.36, vy: rand(-90, -40), life: rand(0.6, 1.3), size: rand(4, 9), endSize: 1, color: c, tex: TEX.spark, alpha: fade });
    }
  }
}

let runeCircles: RuneCircle[] = [];

/** A rotating glyph ring that draws itself under the action point when a musical gesture is performed. */
export function runeCircle(x: number, y: number, color = GOLD, radius = 96, life = 2.8) {
  const rc = runeCircles.find((r) => r.age < 0) ?? runeCircles[0];
  rc?.start(x, y, color, radius, life);
}

// ---------------------------------------------------------------- trust threads

type Point = { x: number; y: number };
class Thread {
  readonly g = new Graphics();
  age = -1; from: (() => Point) | null = null; to: (() => Point) | null = null; color = GOLD;

  constructor() { this.g.blendMode = 'add'; this.g.visible = false; }

  start(from: () => Point, to: () => Point, color: number) {
    this.from = from; this.to = to; this.color = color; this.age = 0; this.g.visible = true;
  }
  stop() { this.age = -1; this.g.visible = false; this.g.clear(); }

  update(dt: number, time: number) {
    if (this.age < 0 || !this.from || !this.to) return;
    this.age += dt;
    const a = this.from(), b = this.to();
    const draw = Math.min(1, this.age / 0.9);
    // Blazes when it forms, then stays faintly visible for the rest of the scene.
    const level = this.age < 2.6 ? 1 : Math.max(0.24, 1 - (this.age - 2.6) / 2.2);
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
    const sag = Math.min(90, len * 0.22), nx = -dy / len, ny = dx / len;
    this.g.clear();
    for (let strand = 0; strand < 3; strand++) {
      const sway = Math.sin(time * 1.6 + strand * 2.1) * (10 + strand * 7), off = (strand - 1) * 5;
      const c1x = a.x + dx * 0.33 + nx * (sway + off), c1y = a.y + dy * 0.33 + ny * (sway + off) + sag;
      const c2x = a.x + dx * 0.66 - nx * (sway - off), c2y = a.y + dy * 0.66 - ny * (sway - off) + sag;
      const ex = a.x + dx * draw, ey = a.y + dy * draw;
      this.g.moveTo(a.x, a.y).bezierCurveTo(c1x, c1y, c2x, c2y, ex, ey)
        .stroke({ width: strand === 1 ? 2.4 : 1.2, color: strand === 1 ? 0xfff0c0 : this.color, alpha: (strand === 1 ? 0.9 : 0.5) * level });
      if (strand === 1 && Math.random() < 0.6 * level * stage.density) {
        // Motes of light travel along the middle strand.
        const t = Math.random() * draw, u = 1 - t;
        const x = u * u * u * a.x + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t * t * t * ex;
        const y = u * u * u * a.y + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t * t * t * ey;
        stage.glow.spawn({ x, y, vy: -12, life: rand(0.5, 1.1), size: rand(4, 9), endSize: 1, color: this.color, alpha: level, tex: Math.random() < 0.3 ? TEX.spark : TEX.glow });
      }
    }
  }
}

let threads: Thread[] = [];

/** Golden strands of light joining two points. They blaze, then stay faintly visible. */
export function trustThread(from: () => Point, to: () => Point, color = GOLD) {
  const t = threads.find((q) => q.age < 0) ?? threads[0];
  t?.start(from, to, color);
}

export function clearThreads() { for (const t of threads) t.stop(); }

// ---------------------------------------------------------------- aurora

const AURORA_FRAG = `precision highp float;
in vec2 vTextureCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform float uTime;
uniform float uIntensity;
uniform vec3 uColorA;
uniform vec3 uColorB;

float hash(float n) { return fract(sin(n) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n = i.x + i.y * 57.0;
  return mix(mix(hash(n), hash(n + 1.0), f.x), mix(hash(n + 57.0), hash(n + 58.0), f.x), f.y);
}

void main() {
  vec2 uv = vTextureCoord * uInputSize.xy / uOutputFrame.zw;
  float t = uTime * 0.14;
  vec3 col = vec3(0.0);
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    // Each ribbon is a wandering line; light hangs above it like a curtain.
    float crest = 0.52 - 0.14 * fi
      + 0.06 * sin(uv.x * 3.1 + t * 2.1 + fi * 1.7)
      + 0.035 * sin(uv.x * 7.3 - t * 3.3 + fi * 4.1)
      + 0.05 * (noise(vec2(uv.x * 3.6 + t * 1.4, fi * 3.3)) - 0.5);
    float d = crest - uv.y;
    // A sharp lower hem with light hanging above it, broken into fine vertical rays.
    float curtain = smoothstep(0.0, 0.012, d) * exp(-d * (10.0 + fi * 2.0));
    float rays = 0.3 + 0.7 * pow(noise(vec2(uv.x * 54.0 + fi * 11.0, t * 5.0 + fi)), 1.4);
    vec3 tone = mix(uColorA, uColorB, clamp(0.5 + 0.5 * sin(t * 1.3 + uv.x * 2.4 + fi * 1.9), 0.0, 1.0));
    col += tone * curtain * rays * (1.0 - 0.22 * fi);
  }
  float edge = smoothstep(0.0, 0.14, uv.x) * smoothstep(1.0, 0.86, uv.x) * smoothstep(0.0, 0.1, uv.y);
  col *= uIntensity * edge * 0.6;
  finalColor = vec4(col, max(col.r, max(col.g, col.b)) * 0.0);
}`;

class Aurora {
  readonly sprite = new Sprite(Texture.WHITE);
  private filter: Filter;
  private uniforms: { uTime: number; uIntensity: number; uColorA: Float32Array; uColorB: Float32Array };
  /** Where the brightness is heading; eased so it never pops. */
  target = 0;
  level = 0;
  /** A pad note swells the aurora for a moment. */
  boost = 0;

  constructor() {
    this.filter = new Filter({
      glProgram: GlProgram.from({ vertex, fragment: AURORA_FRAG, name: 'aurora-filter' }),
      resources: {
        auroraUniforms: {
          uTime: { value: 0, type: 'f32' },
          uIntensity: { value: 0, type: 'f32' },
          uColorA: { value: new Float32Array([0.25, 1.0, 0.72]), type: 'vec3<f32>' },
          uColorB: { value: new Float32Array([0.62, 0.42, 1.0]), type: 'vec3<f32>' },
        },
      },
    });
    this.uniforms = (this.filter.resources.auroraUniforms as { uniforms: Aurora['uniforms'] }).uniforms;
    this.sprite.filters = [this.filter];
    this.sprite.blendMode = 'add';
    this.sprite.alpha = 1;
    this.sprite.visible = false;
  }

  setColors(a: [number, number, number], b: [number, number, number]) {
    this.uniforms.uColorA.set(a); this.uniforms.uColorB.set(b);
  }

  update(dt: number, time: number) {
    this.level += (this.target - this.level) * Math.min(1, dt * 1.2);
    this.boost *= Math.max(0, 1 - dt * 0.9);
    const shown = this.level * (1 + this.boost * 0.7) + this.boost * 0.08;
    const on = shown > 0.01 && stage.density >= 0.5;
    this.sprite.visible = on;
    if (!on) return;
    this.sprite.width = stage.width;
    this.sprite.height = stage.height * 0.62;
    this.uniforms.uTime = stage.calm ? 20 : time;
    this.uniforms.uIntensity = shown;
  }
}

export let aurora: Aurora;

// ---------------------------------------------------------------- a painted prop in flight

interface PropFlight { sprite: Sprite; t: number; dur: number; from: Point; to: Point; size: number; spin: boolean; done: (() => void) | null; hold: number }
const flights: PropFlight[] = [];

/** Lift a painted prop (the crystal) from one point to another. It turns in the air and sheds light. */
export function flyProp(texture: Texture, from: Point, to: Point, opts: { dur?: number; size?: number; spin?: boolean; hold?: number; onDone?: () => void } = {}) {
  const sprite = new Sprite(texture);
  sprite.anchor.set(0.5);
  stage.top.addChild(sprite);
  flights.push({ sprite, t: 0, dur: opts.dur ?? 1, from, to, size: opts.size ?? 80, spin: opts.spin ?? true, done: opts.onDone ?? null, hold: opts.hold ?? 0 });
}

function stepFlights(dt: number, time: number) {
  for (let i = flights.length - 1; i >= 0; i--) {
    const f = flights[i];
    f.t += dt;
    const k = Math.min(1, f.t / f.dur), e = 1 - Math.pow(1 - k, 3);
    const x = f.from.x + (f.to.x - f.from.x) * e, y = f.from.y + (f.to.y - f.from.y) * e + Math.sin(time * 3) * 4;
    const s = f.size / f.sprite.texture.height;
    f.sprite.position.set(x, y);
    // Turning on its axis: the width closes and opens.
    f.sprite.scale.set(f.spin ? s * (0.3 + 0.7 * Math.abs(Math.cos(time * 5))) : s, s);
    f.sprite.alpha = f.t > f.dur + f.hold - 0.25 ? Math.max(0, (f.dur + f.hold - f.t) / 0.25) : Math.min(1, f.t * 6);
    if (Math.random() < 0.6 * stage.density) {
      stage.glow.spawn({ x: x + rand(-14, 14), y: y + rand(-20, 20), vy: rand(10, 40), life: rand(0.4, 0.9), size: rand(4, 9), endSize: 1, color: CYAN, tex: TEX.spark, twinkle: 3 });
    }
    if (f.t >= f.dur + f.hold) {
      const cb = f.done;
      f.sprite.destroy();
      flights.splice(i, 1);
      cb?.();
    }
  }
}

// ---------------------------------------------------------------- choice impact

/** The moment a choice is confirmed: a brief time-slow, a radial flash, sparks in its color, a camera push. */
export function choiceImpact(x: number, y: number, color: number, big = false) {
  stage.slowMo(0.22, big ? 420 : 260);
  flash(x, y, WHITE, big ? 520 : 360, 0.35, 0.7);
  flash(x, y, color, big ? 760 : 520, 0.6, 0.5);
  ringPulse(x, y, color, big ? 560 : 380, 0.6);
  sparkBurst(x, y, color, big ? 80 : 54, big ? 1.5 : 1.15);
  backdrop.punch(big ? 0.05 : 0.03);
}

/** A few sparks from a hovered control. */
export function hoverSparks(x: number, y: number, color: number) {
  for (let i = 0; i < 5; i++) {
    stage.glow.spawn({ x: x + rand(-40, 40), y: y + rand(-8, 8), vx: rand(-30, 30), vy: rand(-90, -40), ay: 90, life: rand(0.4, 0.8), size: rand(4, 8), endSize: 1, color, tex: TEX.spark, spin: rand(-4, 4) });
  }
}

// ---------------------------------------------------------------- wiring

let installed = false;

/** Create the pooled effect objects and hook them into the stage loop. Call once, after stage.init. */
export function installMagic() {
  if (installed) return;
  installed = true;
  aurora = new Aurora();
  stage.fx.addChildAt(aurora.sprite, 0);
  runeCircles = [new RuneCircle(), new RuneCircle(), new RuneCircle()];
  for (const r of runeCircles) stage.fx.addChild(r.root);
  threads = [new Thread(), new Thread(), new Thread()];
  for (const t of threads) stage.fx.addChild(t.g);

  stage.onStep((dt) => {
    stepOrbs(dt);
    for (const r of runeCircles) r.update(dt);
  });
  stage.onRender((_i, time, frameMs) => {
    const dt = frameMs / 1000;
    stepFlights(dt, time);
    for (const t of threads) t.update(dt, time);
    aurora.update(dt, time);
    if (shockLeft > 0) {
      shock.time += dt;
      shockLeft -= dt;
      if (shockLeft <= 0) backdrop.setExtraFilters([]);
    }
  });
}

// These modules hold live singletons (GPU objects, audio nodes). A hot swap would leave two
// copies running, so in development an edit reloads the page instead.
if (import.meta.hot) import.meta.hot.accept(() => window.location.reload());
