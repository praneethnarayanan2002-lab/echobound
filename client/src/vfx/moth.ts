import { Container, Sprite, type Texture } from 'pixi.js';
import { backdrop } from '../scene/backdrop';
import { MOTH_SPRITES } from '../scene/scenes';
import { TEX } from './atlas';
import { stage } from './stage';

/**
 * The lantern moth. It flutters near the cursor, sheds glittering dust, and loops
 * excitedly when a choice is made. Once rescued it glows brighter for the rest of the game.
 */
/** 'wisp' is a faint mote of light with no body: a hint, not the companion. The painted moth
 *  only appears ('bright') once it has actually been rescued. */
export type MothMode = 'hidden' | 'wisp' | 'bright';

class Moth {
  readonly root = new Container();
  private glow!: Sprite;
  private body: Sprite | null = null;
  private bodyScale = 1;
  /** Wing frames: up and down for the flutter, a glide for calm moments. */
  private frames: { up: Texture; down: Texture; glide: Texture } | null = null;
  mode: MothMode = 'hidden';
  x = -100; y = -100;
  vx = 0; vy = 0;
  private squash = 0;
  private target = { x: 0, y: 0 };
  private home: (() => { x: number; y: number }) | null = null;
  private lastPointer = 0;
  private loopT = -1;
  private level = 0;
  private dust = 0;
  private built = false;

  install() {
    if (this.built) return;
    this.built = true;
    this.glow = new Sprite(stage.atlas[TEX.glow]);
    this.glow.anchor.set(0.5); this.glow.tint = 0xffe2a0; this.glow.blendMode = 'add';
    this.root.addChild(this.glow);
    // The moth's sprites arrive with the rest of the art, after the title is up.
    if (!backdrop.tex.get(MOTH_SPRITES.glide)) { void backdrop.allLoaded.then(() => this.attachBody()); return; }
    this.attachBody();
  }

  private attachBody() {
    if (this.body) return;
    const glide = backdrop.tex.get(MOTH_SPRITES.glide);
    if (glide) {
      this.frames = { glide, up: backdrop.tex.get(MOTH_SPRITES.up) ?? glide, down: backdrop.tex.get(MOTH_SPRITES.down) ?? glide };
      this.body = new Sprite(glide);
      this.body.anchor.set(0.5, 0.55);
      this.bodyScale = 62 / glide.height;
      this.body.visible = false;
      // The painted body sits above the bloom layer so its detail is not blown out by its own light.
      stage.top.addChild(this.body);
    }
    this.root.visible = false;
    stage.fx.addChild(this.root);

    window.addEventListener('pointermove', (e) => { this.target.x = e.clientX; this.target.y = e.clientY; this.lastPointer = performance.now(); });
    stage.onStep((dt, time) => this.step(dt, time));
    stage.onRender((_i, time) => this.render(time));
  }

  /** Where the moth idles when the pointer has been still (or there is none, on touch). */
  setHome(fn: (() => { x: number; y: number }) | null) { this.home = fn; }

  setMode(mode: MothMode, at?: { x: number; y: number }) {
    if (mode !== 'hidden' && this.mode === 'hidden') {
      const p = at ?? this.home?.() ?? { x: stage.width / 2, y: stage.height / 2 };
      this.x = p.x; this.y = p.y; this.vx = 0; this.vy = 0;
    }
    this.mode = mode;
  }

  /** An excited loop-the-loop. */
  loop() { if (this.mode !== 'hidden') this.loopT = 0; }

  private step(dt: number, time: number) {
    const want = this.mode === 'bright' ? 1 : this.mode === 'wisp' ? 0.3 : 0;
    this.level += (want - this.level) * Math.min(1, dt * 2.5);
    if (this.level < 0.01) return;

    // Follow the pointer loosely; after a few idle seconds drift back toward the lantern.
    const idle = performance.now() - this.lastPointer > 3500;
    const base = idle && this.home ? this.home() : this.target;
    let tx = base.x + Math.cos(time * 1.3) * 46 + Math.cos(time * 3.1) * 12 + (idle ? 0 : 44);
    let ty = base.y + Math.sin(time * 1.7) * 30 + Math.sin(time * 2.6) * 10 - (idle ? 70 : 38);
    if (this.loopT >= 0) {
      this.loopT += dt;
      const a = this.loopT * 15;
      tx = this.x + Math.cos(a) * 70; ty = this.y + Math.sin(a) * 70;
      if (this.loopT > 0.95) this.loopT = -1;
    }
    const k = this.loopT >= 0 ? 60 : 9;
    this.vx += (tx - this.x) * k * dt; this.vy += (ty - this.y) * k * dt;
    const damp = Math.max(0, 1 - (this.loopT >= 0 ? 7 : 3.4) * dt);
    this.vx *= damp; this.vy *= damp;
    this.x += this.vx * dt; this.y += this.vy * dt;

    // Glittering dust, more of it when rescued or excited.
    this.dust += dt * (this.mode === 'bright' ? 26 : 5) * (this.loopT >= 0 ? 3 : 1) * stage.density;
    while (this.dust >= 1) {
      this.dust -= 1;
      stage.glow.spawn({
        x: this.x + (Math.random() - 0.5) * 10, y: this.y + 6, vx: -this.vx * 0.12 + (Math.random() - 0.5) * 18, vy: 12 + Math.random() * 22,
        ay: 30, drag: 0.8, wander: 14, life: 0.9 + Math.random() * 1.3, size: 3 + Math.random() * 5, endSize: 1,
        color: Math.random() < 0.25 ? 0xffffff : 0xffd27a, alpha: 0.9 * this.level, twinkle: 2 + Math.random() * 4,
        tex: Math.random() < 0.4 ? TEX.spark : TEX.glow,
      });
    }
  }

  private render(time: number) {
    const on = this.level > 0.01;
    this.root.visible = on;
    if (!on) { if (this.body) this.body.visible = false; return; }
    this.root.position.set(this.x, this.y);
    if (this.body) {
      // The painted moth faces left; mirror it when it flies right. Two frames make the wingbeat.
      const dir = this.vx > 12 ? -1 : 1;
      if (this.frames) {
        const beat = stage.calm ? 0 : Math.floor(time * (this.loopT >= 0 ? 22 : 13)) % 2;
        const tex = stage.calm ? this.frames.glide : beat === 0 ? this.frames.up : this.frames.down;
        if (this.body.texture !== tex) this.body.texture = tex;
      }
      // Squash & stretch: compress on fast direction change, elongate on fast upward movement
      const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
      // Eased by speed, not stepped: a body that changes shape at a threshold pops.
      const stretch = Math.min(1, Math.max(0, (speed - 40) / 140));
      this.squash += (stretch - this.squash) * 0.12;
      const squashX = 1 - this.squash * 0.16;
      const squashY = 1 + this.squash * 0.13;
      this.body.position.set(this.x, this.y);
      this.body.scale.set(this.bodyScale * dir * squashX, this.bodyScale * squashY);
      this.body.rotation = Math.max(-0.4, Math.min(0.4, this.vx * 0.0015)) + Math.sin(time * 2.1) * 0.06;
      this.body.alpha = this.mode === 'bright' ? Math.min(1, this.level * 1.4) : 0;
      this.body.visible = this.body.alpha > 0.01;
    }
    this.glow.scale.set(0.9 + this.level * 1.1 + Math.sin(time * 3) * 0.1);
    this.glow.alpha = 0.2 + this.level * 0.22;
  }
}

export const moth = new Moth();

// These modules hold live singletons (GPU objects, audio nodes). A hot swap would leave two
// copies running, so in development an edit reloads the page instead.
if (import.meta.hot) import.meta.hot.accept(() => window.location.reload());
