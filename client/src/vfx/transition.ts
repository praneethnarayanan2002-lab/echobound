import { Container, Rectangle, Sprite, Texture } from 'pixi.js';
import { backdrop } from '../scene/backdrop';
import { TEX } from './atlas';
import { stage } from './stage';

/**
 * Scenes fold away like paper. The outgoing picture is captured once, cut into vertical
 * strips, and each strip folds flat on alternating hinges like a paper fan closing, with
 * light swept along every fold line. The next scene is already underneath.
 */
const STRIPS = 8;
const FOLD_SECONDS = 0.7;
const STAGGER = 0.075;

interface Strip { sprite: Sprite; hinge: number; x0: number; w: number }

class FoldTransition {
  private box = new Container();
  private strips: Strip[] = [];
  private snapshot: Texture | null = null;
  private t = -1;
  /** Called when a fold starts; the audio layer plays the page-fold whoosh from here. */
  onFold: (() => void) | null = null;

  install() {
    stage.mid.addChild(this.box);
    backdrop.onBeforeSwap = () => this.begin();
    stage.onRender((_i, _time, frameMs) => this.update(frameMs / 1000));
  }

  get active() { return this.t >= 0; }

  private cleanup() {
    for (const s of this.strips) { s.sprite.texture.destroy(false); s.sprite.destroy(); }
    this.strips = [];
    this.snapshot?.destroy(true);
    this.snapshot = null;
    this.t = -1;
  }

  /** Capture the outgoing scene. Returns false when the plain crossfade should run instead. */
  private begin(): boolean {
    if (stage.calm || !stage.app || document.hidden && !stage.keepAlive) return false;
    this.cleanup();
    const W = stage.width, H = stage.height;
    try {
      this.snapshot = stage.app.renderer.generateTexture({ target: stage.bg, frame: new Rectangle(0, 0, W, H), resolution: 1 });
    } catch {
      return false;
    }
    const w = W / STRIPS;
    for (let i = 0; i < STRIPS; i++) {
      const tex = new Texture({ source: this.snapshot.source, frame: new Rectangle(i * w, 0, w, H) });
      const sprite = new Sprite(tex);
      const hinge = i % 2; // alternate left and right hinges: a fan fold
      sprite.anchor.set(hinge, 0);
      sprite.position.set(i * w + hinge * w, 0);
      this.box.addChild(sprite);
      this.strips.push({ sprite, hinge, x0: i * w, w });
    }
    this.t = 0;
    this.onFold?.();
    return true;
  }

  private update(dt: number) {
    if (this.t < 0) return;
    this.t += dt;
    const H = stage.height;
    let done = true;
    this.strips.forEach((s, i) => {
      const local = Math.min(1, Math.max(0, (this.t - i * STAGGER) / FOLD_SECONDS));
      if (local < 1) done = false;
      const e = local < 0.5 ? 4 * local * local * local : 1 - Math.pow(-2 * local + 2, 3) / 2;
      s.sprite.scale.x = Math.max(0.0001, 1 - e);
      // A hint of perspective, and the paper darkens as it turns away from the light.
      s.sprite.skew.y = (s.hinge ? -1 : 1) * Math.sin(e * Math.PI) * 0.1;
      const v = Math.round(255 - e * 130);
      s.sprite.tint = (v << 16) | (v << 8) | Math.min(255, v + 24);
      s.sprite.visible = local < 1;
      if (local > 0.02 && local < 1) {
        // Particles swept along the moving fold line.
        const edge = s.hinge ? s.x0 + s.w * e : s.x0 + s.w * (1 - e);
        const n = Math.ceil(3 * stage.density);
        for (let k = 0; k < n; k++) {
          stage.glow.spawn({
            x: edge + (Math.random() - 0.5) * 6, y: Math.random() * H, vx: (s.hinge ? 1 : -1) * (40 + Math.random() * 140), vy: (Math.random() - 0.5) * 60,
            drag: 1.4, life: 0.5 + Math.random() * 0.7, size: 4 + Math.random() * 9, endSize: 1,
            color: k % 3 === 0 ? 0xffffff : 0xffd98a, alpha: 0.85, tex: k % 2 ? TEX.spark : TEX.glow,
          });
        }
      }
    });
    if (done) this.cleanup();
  }
}

export const fold = new FoldTransition();

// These modules hold live singletons (GPU objects, audio nodes). A hot swap would leave two
// copies running, so in development an edit reloads the page instead.
if (import.meta.hot) import.meta.hot.accept(() => window.location.reload());
