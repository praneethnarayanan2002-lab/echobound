import { Assets, Container, Sprite, type Texture } from 'pixi.js';
import { PROP_SPRITES, spriteUrl } from '../scene/scenes';
import { TEX } from '../vfx/atlas';
import { stage } from '../vfx/stage';

/**
 * Storm clouds: three layers of soft dark masses that churn slowly, sit lower and darker
 * as the storm builds, and light from within when lightning strikes.
 */
interface Puff { sprite: Sprite; x: number; y: number; size: number; layer: number; phase: number; speed: number; lit: number; flip: number; ratio: number }

class Clouds {
  private box = new Container();
  private puffs: Puff[] = [];
  private built = false;
  private painted = false;
  /** 0..1 how much of the sky is covered (per scene). */
  cover = 0;
  /** 0..1: the clouds draw apart from the middle (endings). */
  part = 0;
  /** 0..1 multiplier on the whole layer, lowered where the sky's storm is already painted. */
  thin = 1;
  private coverNow = 0;
  private partNow = 0;

  install() {
    if (this.built) return;
    this.built = true;
    stage.mid.addChild(this.box);
    // Painted cloud shapes from the art pack; soft procedural puffs stand in if they are missing.
    const names = [PROP_SPRITES.cloud1, PROP_SPRITES.cloud2, PROP_SPRITES.cloud3, PROP_SPRITES.cloud4];
    void Promise.all(names.map((n) => Assets.load<Texture>(spriteUrl(n)).catch(() => null))).then((loaded) => {
      const painted = loaded.filter((t): t is Texture => !!t);
      this.build(painted.length ? painted : [stage.atlas[TEX.puff]], painted.length > 0);
    });
  }

  private build(textures: Texture[], painted: boolean) {
    this.painted = painted;
    for (let layer = 0; layer < 3; layer++) {
      const n = painted ? 4 + layer : 7 + layer * 2;
      for (let i = 0; i < n; i++) {
        const tex = textures[(i + layer) % textures.length];
        const s = new Sprite(tex);
        s.anchor.set(0.5);
        if (painted && Math.random() < 0.5) s.scale.x = -1;
        this.box.addChild(s);
        this.puffs.push({
          // Uneven spacing leaves gaps, so the town's lights show between the clouds.
          sprite: s, x: (i + Math.random() * 1.2 - 0.1) / n, y: (painted ? 0.0 : -0.02) + layer * 0.045 + Math.random() * 0.05,
          size: (painted ? 0.46 : 0.3) + Math.random() * 0.26 + layer * 0.05, layer, phase: Math.random() * 6.283, speed: 0.004 + layer * 0.004 + Math.random() * 0.003, lit: 0,
          flip: s.scale.x < 0 ? -1 : 1, ratio: tex.height / tex.width,
        });
      }
    }
  }

  /** Light the clouds from inside near a strike. x is in screen pixels. */
  flash(x: number, strength: number) {
    for (const p of this.puffs) {
      const d = Math.abs(p.sprite.x - x) / stage.width;
      p.lit = Math.max(p.lit, strength * Math.max(0, 1 - d * 2.4));
    }
  }

  update(dt: number, time: number, intensity: number, wind: number) {
    if (!this.built) return;
    this.coverNow += (this.cover - this.coverNow) * Math.min(1, dt * 0.9);
    this.partNow += (this.part - this.partNow) * Math.min(1, dt * 0.5);
    const W = stage.width, H = stage.height;
    const on = this.coverNow > 0.01;
    this.box.visible = on;
    if (!on) return;
    for (const p of this.puffs) {
      p.x += (p.speed + wind * 0.012 * (1 + p.layer * 0.5)) * dt;
      if (p.x > 1.2) p.x -= 1.4;
      if (p.x < -0.2) p.x += 1.4;
      p.lit *= Math.max(0, 1 - dt * 7);
      // Darker and lower as intensity rises; they draw apart from the middle when `part` is set.
      const away = (p.x - 0.5) * this.partNow * 1.6;
      const churn = Math.sin(time * 0.23 + p.phase);
      const s = p.sprite;
      s.position.set((p.x + away) * W, (p.y + intensity * 0.055 * (1 + p.layer * 0.4) + churn * 0.008 - this.partNow * 0.12) * H);
      const size = p.size * W * (1 + churn * 0.05);
      const tw = s.texture.width, th = s.texture.height;
      if (this.painted) s.scale.set((size / tw) * p.flip, (size * p.ratio) / th);
      else s.scale.set(size / 64, (size * (0.36 + p.layer * 0.05)) / 64);
      s.rotation = churn * (this.painted ? 0.015 : 0.05);
      const dark = (this.painted ? 0.5 : 0.3) + intensity * 0.42;
      s.alpha = Math.min(0.95, this.coverNow * dark * (1 - this.partNow * 0.85) + p.lit * 0.3) * this.thin;
      const l = Math.min(1, p.lit);
      if (this.painted) {
        // Painted clouds are tinted down as the storm deepens and flare toward white when lit from within.
        const k = (0.78 - intensity * 0.36) * (1 - p.layer * 0.08);
        const v = Math.min(255, Math.round(255 * (k + (1 - k) * l)));
        s.tint = (v << 16) | (v << 8) | Math.min(255, v + 18);
      } else {
        const shade = 1 + p.layer * 0.35;
        const r = Math.round(26 * shade + l * 170), g = Math.round(22 * shade + l * 190), b = Math.round(58 * shade + l * 190);
        s.tint = (r << 16) | (g << 8) | b;
      }
    }
  }
}

export const clouds = new Clouds();

if (import.meta.hot) import.meta.hot.accept(() => window.location.reload());
