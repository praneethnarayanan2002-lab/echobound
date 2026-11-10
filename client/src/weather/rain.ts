import { Graphics, Particle, ParticleContainer } from 'pixi.js';
import { CELL, TEX } from '../vfx/atlas';
import { stage } from '../vfx/stage';

/**
 * Rain: thousands of pooled streaks at an angle set by the wind, in three depth layers.
 * Every drop has one permanent Pixi particle. Drops that are not needed are parked off
 * screen, so changing intensity never allocates.
 */
const CAPACITY = 3200;
// Near drops are long, fast, and bright; far drops are short, slow, and faint.
const LAYERS = [
  { share: 0.45, speed: 620, len: 34, width: 0.7, alpha: 0.22 },
  { share: 0.35, speed: 980, len: 62, width: 0.9, alpha: 0.36 },
  { share: 0.2, speed: 1450, len: 110, width: 1.2, alpha: 0.5 },
] as const;

export type RainMode = 'open' | 'glass' | 'none';

class Rain {
  private container!: ParticleContainer;
  private mask = new Graphics();
  private parts: Particle[] = [];
  private x = new Float32Array(CAPACITY);
  private y = new Float32Array(CAPACITY);
  private endY = new Float32Array(CAPACITY);
  private layer = new Uint8Array(CAPACITY);
  private jitter = new Float32Array(CAPACITY);
  private live = 0;
  private built = false;
  mode: RainMode = 'none';
  /** Screen rectangle the rain is clipped to (windows, arches), or null for the whole screen. */
  region: { x: number; y: number; w: number; h: number } | null = null;
  /** Rain color. The Remix ending turns the drops into colored notes. */
  tint = 0xcfe6ff;
  /** When set, each drop takes a color from this list. */
  palette: readonly number[] | null = null;
  /** Called when a drop lands, with its position. The storm uses a share of these for splashes. */
  onLand: ((x: number, y: number, layer: number) => void) | null = null;
  /** Shockwave push: drops inside this ring are flung outward for a moment. */
  private pushX = 0; private pushY = 0; private pushR = 0; private pushT = -1;

  install() {
    if (this.built) return;
    this.built = true;
    const tex = stage.atlas[TEX.streak];
    this.container = new ParticleContainer({ texture: tex, dynamicProperties: { position: true, vertex: true, color: true, rotation: true } });
    this.container.blendMode = 'add';
    let i = 0;
    LAYERS.forEach((L, li) => {
      const n = Math.round(CAPACITY * L.share);
      for (let k = 0; k < n && i < CAPACITY; k++, i++) {
        const p = new Particle({ texture: tex, anchorX: 0.5, anchorY: 1, alpha: 0, scaleX: L.width, scaleY: L.len / CELL });
        this.layer[i] = li;
        this.jitter[i] = 0.75 + Math.random() * 0.5;
        this.parts.push(p);
        this.container.addParticle(p);
      }
    });
    // Interleave layers so any prefix of the pool has the right mix of depths.
    stage.mid.addChild(this.container);
    stage.mid.addChild(this.mask);
    this.mask.visible = false;
  }

  /** Each beat of a steady pulse pushes the rain back in a visible ring. */
  push(x: number, y: number, radius = 520) { this.pushX = x; this.pushY = y; this.pushR = radius; this.pushT = 0; }

  private respawn(i: number, W: number, H: number, angle: number, anywhere: boolean) {
    const r = this.region;
    const top = r ? r.y : 0, bottom = r ? r.y + r.h : H, left = r ? r.x : 0, width = r ? r.w : W;
    const drift = Math.tan(angle) * (bottom - top);
    this.x[i] = left - Math.max(0, drift) + Math.random() * (width + Math.abs(drift));
    this.y[i] = anywhere ? top + Math.random() * (bottom - top) : top - Math.random() * 80;
    // Far drops land higher up the picture (distant ground); near drops fall to the bottom edge.
    const depth = this.layer[i];
    this.endY[i] = r ? bottom - Math.random() * 6 : H * (depth === 0 ? 0.5 + Math.random() * 0.25 : depth === 1 ? 0.62 + Math.random() * 0.3 : 0.8 + Math.random() * 0.25);
  }

  /**
   * @param amount 0..1 share of the pool that is falling
   * @param angle  radians from vertical; positive leans right
   */
  update(dt: number, amount: number, angle: number, gust: number) {
    if (!this.built) return;
    const W = stage.width, H = stage.height;
    const want = this.mode === 'none' ? 0 : Math.round(CAPACITY * Math.min(1, amount) * stage.density);
    const glass = this.mode === 'glass';
    const tan = Math.tan(angle), rot = -angle;
    if (this.pushT >= 0) { this.pushT += dt; if (this.pushT > 0.5) this.pushT = -1; }
    const ring = this.pushT >= 0 ? this.pushR * (this.pushT / 0.5) : 0;

    // Grow or shrink the falling set by stepping through the pool in a fixed stride, so layers stay mixed.
    while (this.live < want) { this.respawn(this.slot(this.live), W, H, angle, true); this.live++; }
    while (this.live > want) { this.live--; const p = this.parts[this.slot(this.live)]; p.alpha = 0; }

    if (this.region && this.mode !== 'none') {
      const r = this.region;
      this.mask.clear().rect(r.x, r.y, r.w, r.h).fill(0xffffff);
      this.container.mask = this.mask;
    } else this.container.mask = null;

    for (let n = 0; n < this.live; n++) {
      const i = this.slot(n), L = LAYERS[this.layer[i]], p = this.parts[i];
      // On glass the water streams: slower, shorter, wandering a little.
      const speed = (glass ? 230 + this.layer[i] * 90 : L.speed) * this.jitter[i] * (1 + gust * 0.25);
      this.y[i] += speed * dt;
      this.x[i] += (glass ? Math.sin(this.y[i] * 0.05 + i) * 14 : speed * tan) * dt;
      if (ring > 0) {
        const dx = this.x[i] - this.pushX, dy = this.y[i] - this.pushY, d = Math.hypot(dx, dy) || 1;
        if (Math.abs(d - ring) < 70) { this.x[i] += (dx / d) * 900 * dt; this.y[i] += (dy / d) * 900 * dt - speed * dt * 0.9; }
      }
      if (this.y[i] > this.endY[i]) {
        if (!glass) this.onLand?.(this.x[i], this.endY[i], this.layer[i]);
        this.respawn(i, W, H, angle, false);
      }
      p.x = this.x[i]; p.y = this.y[i];
      p.rotation = glass ? 0 : rot;
      p.scaleY = ((glass ? L.len * 0.7 : L.len) * (1 + gust * 0.3)) / CELL;
      p.alpha = (glass ? L.alpha * 1.25 : L.alpha) * this.jitter[i];
      p.tint = this.palette ? this.palette[i % this.palette.length] : this.tint;
    }
  }

  /** Map a running index to a pool slot with a stride co-prime to the capacity. */
  private slot(n: number): number { return (n * 1217) % CAPACITY; }

  get count() { return this.live; }
}

export const rain = new Rain();

if (import.meta.hot) import.meta.hot.accept(() => window.location.reload());
