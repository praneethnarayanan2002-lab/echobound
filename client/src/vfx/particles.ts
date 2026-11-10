import { Particle, ParticleContainer, type Texture } from 'pixi.js';
import { CELL } from './atlas';

/**
 * Pooled particle system. Fixed capacity, struct-of-arrays state, zero allocation in
 * the hot loop. Live particles occupy slots [0, active); freeing swaps the last live
 * slot down. Every slot has one permanent Pixi Particle, so nothing is added to or
 * removed from the container while running.
 */

export interface SpawnParams {
  x: number; y: number;
  vx?: number; vy?: number;
  /** Acceleration, px/s² */
  ax?: number; ay?: number;
  /** Velocity damping per second, 0 = none */
  drag?: number;
  life: number;
  size: number;
  endSize?: number;
  color: number;
  alpha?: number;
  /** Fraction of life spent fading in (0..1) */
  fadeIn?: number;
  /** Sideways wander strength, px/s² */
  wander?: number;
  /** Twinkle rate in Hz; 0 = steady */
  twinkle?: number;
  rotation?: number;
  /** Stretch along Y for streaks */
  stretch?: number;
  /** Atlas cell (see TEX). Defaults to the soft glow. */
  tex?: number;
  /** Rotation speed, radians per second */
  spin?: number;
  /** Starts invisible for this many seconds (staggered effects without timers) */
  delay?: number;
}

export class ParticlePool {
  readonly container: ParticleContainer;
  readonly capacity: number;
  active = 0;

  private p: Particle[] = [];
  private x: Float32Array; private y: Float32Array;
  private px: Float32Array; private py: Float32Array;
  private vx: Float32Array; private vy: Float32Array;
  private ax: Float32Array; private ay: Float32Array;
  private drag: Float32Array;
  private life: Float32Array; private maxLife: Float32Array;
  private size: Float32Array; private endSize: Float32Array;
  private alpha: Float32Array; private fadeIn: Float32Array;
  private wander: Float32Array; private twinkle: Float32Array;
  private phase: Float32Array; private stretch: Float32Array;
  private rot: Float32Array; private spin: Float32Array; private delay: Float32Array;
  private color: Uint32Array;
  private tex: Uint8Array;
  private textures: Texture[];

  constructor(textures: Texture[], capacity: number, opts: { blend?: 'add' | 'normal' } = {}) {
    this.capacity = capacity;
    this.textures = textures;
    const texture = textures[0];
    const f = () => new Float32Array(capacity);
    this.x = f(); this.y = f(); this.px = f(); this.py = f();
    this.vx = f(); this.vy = f(); this.ax = f(); this.ay = f(); this.drag = f();
    this.life = f(); this.maxLife = f(); this.size = f(); this.endSize = f();
    this.alpha = f(); this.fadeIn = f(); this.wander = f(); this.twinkle = f();
    this.phase = f(); this.stretch = f(); this.rot = f(); this.spin = f(); this.delay = f();
    this.color = new Uint32Array(capacity);
    this.tex = new Uint8Array(capacity);

    this.container = new ParticleContainer({
      texture,
      dynamicProperties: { position: true, vertex: true, color: true, rotation: true, uvs: true },
    });
    this.container.blendMode = opts.blend ?? 'add';
    for (let i = 0; i < capacity; i++) {
      const part = new Particle({ texture, anchorX: 0.5, anchorY: 0.5, alpha: 0, scaleX: 0, scaleY: 0 });
      this.p.push(part);
      this.container.addParticle(part);
    }
  }

  spawn(s: SpawnParams): boolean {
    if (this.active >= this.capacity) return false;
    const i = this.active++;
    this.x[i] = this.px[i] = s.x; this.y[i] = this.py[i] = s.y;
    this.vx[i] = s.vx ?? 0; this.vy[i] = s.vy ?? 0;
    this.ax[i] = s.ax ?? 0; this.ay[i] = s.ay ?? 0;
    this.drag[i] = s.drag ?? 0;
    this.life[i] = this.maxLife[i] = s.life;
    this.size[i] = s.size; this.endSize[i] = s.endSize ?? s.size;
    this.alpha[i] = s.alpha ?? 1; this.fadeIn[i] = s.fadeIn ?? 0.1;
    this.wander[i] = s.wander ?? 0; this.twinkle[i] = s.twinkle ?? 0;
    this.phase[i] = Math.random() * 6.283;
    this.stretch[i] = s.stretch ?? 1;
    this.rot[i] = s.rotation ?? 0;
    this.spin[i] = s.spin ?? 0;
    this.delay[i] = s.delay ?? 0;
    this.color[i] = s.color;
    this.tex[i] = s.tex ?? 0;
    const part = this.p[i];
    part.tint = s.color;
    part.rotation = this.rot[i];
    part.texture = this.textures[this.tex[i]];
    return true;
  }

  private free(i: number) {
    const last = --this.active;
    if (i !== last) {
      this.x[i] = this.x[last]; this.y[i] = this.y[last]; this.px[i] = this.px[last]; this.py[i] = this.py[last];
      this.vx[i] = this.vx[last]; this.vy[i] = this.vy[last]; this.ax[i] = this.ax[last]; this.ay[i] = this.ay[last];
      this.drag[i] = this.drag[last]; this.life[i] = this.life[last]; this.maxLife[i] = this.maxLife[last];
      this.size[i] = this.size[last]; this.endSize[i] = this.endSize[last]; this.alpha[i] = this.alpha[last];
      this.fadeIn[i] = this.fadeIn[last]; this.wander[i] = this.wander[last]; this.twinkle[i] = this.twinkle[last];
      this.phase[i] = this.phase[last]; this.stretch[i] = this.stretch[last]; this.rot[i] = this.rot[last];
      this.spin[i] = this.spin[last]; this.delay[i] = this.delay[last];
      this.color[i] = this.color[last]; this.tex[i] = this.tex[last];
      this.p[i].tint = this.color[i];
      this.p[i].rotation = this.rot[i];
      this.p[i].texture = this.textures[this.tex[i]];
    }
    const dead = this.p[last];
    dead.alpha = 0; dead.scaleX = 0; dead.scaleY = 0;
  }

  /** Fixed-timestep simulation. windX/windY add a global push (px/s²). */
  step(dt: number, windX = 0, windY = 0) {
    for (let i = 0; i < this.active; i++) {
      if (this.delay[i] > 0) { this.delay[i] -= dt; continue; }
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.free(i); i--; continue; }
      this.px[i] = this.x[i]; this.py[i] = this.y[i];
      let vx = this.vx[i] + (this.ax[i] + windX) * dt;
      let vy = this.vy[i] + (this.ay[i] + windY) * dt;
      const w = this.wander[i];
      if (w !== 0) {
        this.phase[i] += dt * 1.7;
        vx += Math.cos(this.phase[i] * 1.3) * w * dt;
        vy += Math.sin(this.phase[i]) * w * dt;
      }
      const d = this.drag[i];
      if (d !== 0) { const k = Math.max(0, 1 - d * dt); vx *= k; vy *= k; }
      this.vx[i] = vx; this.vy[i] = vy;
      this.x[i] += vx * dt; this.y[i] += vy * dt;
      this.rot[i] += this.spin[i] * dt;
    }
  }

  /** Write interpolated state to the Pixi particles. alpha = fraction between sim steps. */
  render(interp: number, time: number, energy = 1) {
    const inv = 1 / CELL;
    for (let i = 0; i < this.active; i++) {
      const part = this.p[i];
      if (this.delay[i] > 0) { part.alpha = 0; continue; }
      part.rotation = this.rot[i];
      part.x = this.px[i] + (this.x[i] - this.px[i]) * interp;
      part.y = this.py[i] + (this.y[i] - this.py[i]) * interp;
      const t = 1 - this.life[i] / this.maxLife[i];
      const fi = this.fadeIn[i];
      let a = t < fi ? t / fi : 1 - (t - fi) / (1 - fi);
      const tw = this.twinkle[i];
      if (tw !== 0) a *= 0.55 + 0.45 * Math.sin(time * tw * 6.283 + this.phase[i] * 3);
      part.alpha = Math.max(0, Math.min(1, a * this.alpha[i] * energy));
      const s = (this.size[i] + (this.endSize[i] - this.size[i]) * t) * inv;
      part.scaleX = s;
      part.scaleY = s * this.stretch[i];
    }
  }

  clear() {
    while (this.active > 0) this.free(this.active - 1);
  }
}
