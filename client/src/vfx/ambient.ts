import { backdrop } from '../scene/backdrop';
import type { Ambient } from '../scene/scenes';
import { NOTE_COLORS } from '../shared/music';
import { TEX } from './atlas';
import { launchOrb } from './magic';
import { stage } from './stage';

/**
 * Ambient emitters: the things that make sure the world is never still. Always running,
 * tuned per scene from config. Each one tops itself up toward a steady count or rate.
 */
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const OFF: Ambient = { fireflies: 0, glyphs: 0, embers: 0, motes: 0, stars: 0, sky: null, shooting: false, aurora: 0 };

class AmbientRunner {
  cfg: Ambient = OFF;
  /** Where glyphs and embers rise from (the player's lantern). */
  source: () => { x: number; y: number } = () => ({ x: stage.width / 2, y: stage.height * 0.7 });
  /** 0..1 loudness from the audio analyser; lifts glow and spawn energy. */
  energy = 0;
  /** Horizontal push on light particles, set by the storm. */
  wind = 0;
  private acc = { fly: 0, glyph: 0, ember: 0, mote: 0, star: 0 };
  private nextShoot = 6;

  set(cfg: Ambient, prewarm = true) {
    this.cfg = cfg;
    if (!prewarm) return;
    // Seed part of the steady state at once so a new scene never opens empty.
    for (let i = 0; i < cfg.fireflies * 0.6; i++) this.firefly(rand(0, 1.6));
    for (let i = 0; i < cfg.motes * 0.6; i++) this.mote(rand(0, 1.6));
    for (let i = 0; i < cfg.stars * 0.8; i++) this.star(rand(0, 1.2));
  }

  private firefly(delay = 0) {
    const W = stage.width, H = stage.height;
    stage.glow.spawn({
      x: rand(0, W), y: rand(H * 0.28, H * 0.94), vx: rand(-12, 12), vy: rand(-10, 6), wander: 46, drag: 0.5,
      life: rand(6, 10), size: rand(7, 13), color: Math.random() < 0.6 ? 0xdcff9a : 0xffe9a0, alpha: 0.85,
      twinkle: rand(0.5, 1.3), fadeIn: 0.15, delay,
    });
  }

  private mote(delay = 0) {
    stage.glow.spawn({
      x: rand(0, stage.width), y: rand(0, stage.height), vx: rand(-8, 8) + this.wind * 0.2, vy: rand(-9, 5), wander: 10,
      life: rand(8, 12), size: rand(2.5, 5), color: 0xfff0d0, alpha: 0.4, twinkle: rand(0.2, 0.7), fadeIn: 0.2, delay,
    });
  }

  private star(delay = 0) {
    const sky = this.cfg.sky;
    if (!sky) return;
    const p = backdrop.project(rand(sky[0], sky[2]), rand(sky[1], sky[3]));
    if (p.x < 0 || p.x > stage.width || p.y < 0) return;
    stage.glow.spawn({
      x: p.x, y: p.y, life: rand(7, 13), size: rand(5, 11), color: Math.random() < 0.3 ? 0xbfe6ff : 0xffffff, alpha: 0.8,
      twinkle: rand(0.25, 0.8), fadeIn: 0.2, tex: TEX.spark, rotation: Math.random(), delay,
    });
  }

  step(dt: number) {
    const c = this.cfg, d = stage.density, a = this.acc;
    a.fly += (c.fireflies / 8) * dt * d;
    while (a.fly >= 1) { a.fly -= 1; this.firefly(); }
    a.mote += (c.motes / 10) * dt * d;
    while (a.mote >= 1) { a.mote -= 1; this.mote(); }
    a.star += (c.stars / 10) * dt * d;
    while (a.star >= 1) { a.star -= 1; this.star(); }

    if (c.glyphs > 0 || c.embers > 0) {
      const s = this.source();
      a.glyph += c.glyphs * (1 + this.energy * 1.5) * dt * d;
      while (a.glyph >= 1) {
        a.glyph -= 1;
        // Floating musical glyphs that rise from the lantern and dissolve.
        stage.glow.spawn({
          x: s.x + rand(-26, 26), y: s.y - rand(8, 30), vx: rand(-12, 12) + this.wind * 0.15, vy: rand(-48, -26), wander: 20,
          life: rand(3, 5), size: rand(15, 24), endSize: 12, color: Math.random() < 0.5 ? 0xffd98a : NOTE_COLORS[Math.floor(Math.random() * 4)],
          alpha: 0.8, fadeIn: 0.18, tex: TEX.note1 + Math.floor(Math.random() * 3), rotation: rand(-0.3, 0.3), spin: rand(-0.3, 0.3),
        });
      }
      a.ember += c.embers * dt * d;
      while (a.ember >= 1) {
        a.ember -= 1;
        // Embers drifting up out of the lantern light.
        stage.glow.spawn({
          x: s.x + rand(-12, 12), y: s.y + rand(-6, 6), vx: rand(-14, 14) + this.wind * 0.3, vy: rand(-70, -34), wander: 34, drag: 0.4,
          life: rand(1.6, 3.4), size: rand(3, 6.5), endSize: 1, color: Math.random() < 0.5 ? 0xffb84a : 0xff8a3c, alpha: 0.9, twinkle: rand(1.5, 4),
        });
      }
    }

    if (c.shooting && c.sky && !stage.calm) {
      this.nextShoot -= dt;
      if (this.nextShoot <= 0) {
        this.nextShoot = rand(9, 20);
        const from = backdrop.project(rand(c.sky[0], c.sky[2]), rand(c.sky[1], (c.sky[1] + c.sky[3]) / 2));
        launchOrb({ from, to: { x: from.x + rand(220, 380), y: from.y + rand(60, 130) }, color: 0xe6f4ff, dur: 0.55, size: 8, burst: 0, arc: 0.04 });
      }
    }
  }
}

export const ambient = new AmbientRunner();

// These modules hold live singletons (GPU objects, audio nodes). A hot swap would leave two
// copies running, so in development an edit reloads the page instead.
if (import.meta.hot) import.meta.hot.accept(() => window.location.reload());
