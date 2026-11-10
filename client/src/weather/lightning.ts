import { Graphics } from 'pixi.js';
import { stage } from '../vfx/stage';

/**
 * Lightning: procedurally generated branching bolts. Each bolt is built by midpoint
 * displacement with forks, drawn with a white core inside a cyan sheath, and shown for
 * 100-200 ms with one or two flickers.
 */
type Pt = { x: number; y: number };
interface Bolt { main: Pt[]; forks: Pt[][] }

function jagged(a: Pt, b: Pt, sway: number, depth: number, out: Pt[]) {
  if (depth === 0) { out.push(b); return; }
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
  const off = (Math.random() - 0.5) * sway;
  const m = { x: mx - (dy / len) * off, y: my + (dx / len) * off };
  jagged(a, m, sway * 0.55, depth - 1, out);
  jagged(m, b, sway * 0.55, depth - 1, out);
}

function build(from: Pt, to: Pt): Bolt {
  const len = Math.hypot(to.x - from.x, to.y - from.y);
  const main: Pt[] = [from];
  jagged(from, to, len * 0.26, 6, main);
  const forks: Pt[][] = [];
  const count = 2 + Math.floor(Math.random() * 3);
  for (let f = 0; f < count; f++) {
    const at = main[Math.floor(main.length * (0.15 + Math.random() * 0.6))];
    const dir = Math.atan2(to.y - from.y, to.x - from.x) + (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.6);
    const fl = len * (0.18 + Math.random() * 0.28);
    const end = { x: at.x + Math.cos(dir) * fl, y: at.y + Math.sin(dir) * fl };
    const fork: Pt[] = [at];
    jagged(at, end, fl * 0.3, 4, fork);
    forks.push(fork);
    if (Math.random() < 0.4) {
      const at2 = fork[Math.floor(fork.length * 0.5)];
      const end2 = { x: at2.x + Math.cos(dir + 0.5) * fl * 0.5, y: at2.y + Math.sin(dir + 0.5) * fl * 0.5 };
      const twig: Pt[] = [at2];
      jagged(at2, end2, fl * 0.15, 3, twig);
      forks.push(twig);
    }
  }
  return { main, forks };
}

class Lightning {
  private g = new Graphics();
  private bolt: Bolt | null = null;
  private t = -1;
  private life = 0.16;
  private gaps: [number, number][] = [];
  private power = 1;
  private tint = 0x9fe6ff;
  private built = false;

  install() {
    if (this.built) return;
    this.built = true;
    this.g.blendMode = 'add';
    stage.fx.addChild(this.g);
  }

  /** Is the bolt lit right now? Used to drive the scene relight in step with the flicker. */
  get lit(): number {
    if (this.t < 0 || !this.bolt) return 0;
    for (const [a, b] of this.gaps) if (this.t >= a && this.t < b) return 0;
    return this.power * Math.max(0, 1 - (this.t / this.life) * 0.5);
  }

  strike(from: Pt, to: Pt, power = 1, tint = 0x9fe6ff) {
    this.bolt = build(from, to);
    this.power = power;
    this.tint = tint;
    this.t = 0;
    this.life = 0.11 + Math.random() * 0.09;
    // One or two dark gaps make the flicker. Three flashes at most, all inside 200 ms.
    this.gaps = Math.random() < 0.5 ? [[0.045, 0.075]] : [[0.035, 0.06], [0.095, 0.115]];
  }

  update(dt: number) {
    if (this.t < 0 || !this.bolt) { if (this.g.visible) { this.g.clear(); this.g.visible = false; } return; }
    this.t += dt;
    if (this.t > this.life) { this.t = -1; this.g.clear(); this.g.visible = false; return; }
    const lit = this.lit;
    this.g.visible = true;
    this.g.clear();
    if (lit <= 0) return;
    const path = (pts: Pt[], scale: number) => {
      this.g.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) this.g.lineTo(pts[i].x, pts[i].y);
      this.g.stroke({ width: 13 * scale, color: this.tint, alpha: 0.22 * lit, cap: 'round', join: 'round' });
      this.g.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) this.g.lineTo(pts[i].x, pts[i].y);
      this.g.stroke({ width: 5 * scale, color: 0xd6f4ff, alpha: 0.6 * lit, cap: 'round', join: 'round' });
      this.g.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) this.g.lineTo(pts[i].x, pts[i].y);
      this.g.stroke({ width: 1.8 * scale, color: 0xffffff, alpha: lit, cap: 'round', join: 'round' });
    };
    path(this.bolt.main, this.power);
    for (const f of this.bolt.forks) path(f, this.power * 0.5);
  }
}

export const lightning = new Lightning();

if (import.meta.hot) import.meta.hot.accept(() => window.location.reload());
