import * as Tone from 'tone';
import { audio } from '../audio/engine';
import { backdrop } from '../scene/backdrop';
import { SCENES, type SceneId, type StormScene } from '../scene/scenes';
import { ambient } from '../vfx/ambient';
import { TEX } from '../vfx/atlas';
import { flash } from '../vfx/magic';
import { stage } from '../vfx/stage';
import { weatherBed } from './bed';
import { clouds } from './clouds';
import { lightning } from './lightning';
import { rain } from './rain';
import { playThunder } from './thunderAudio';

/**
 * The StormDirector. It holds one value, `intensity` from 0 to 1, and drives every weather
 * visual and sound from it: rain, wind, lightning, thunder, clouds, wet surfaces, and fog.
 * Presentation only. Nothing here reads or changes story scores.
 */
type Point = { x: number; y: number };
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const DRY: StormScene = { intensity: 0, rain: 'none', bolts: null, wet: [], cloud: 0, fog: false };

export interface StrikeOptions {
  /** Force a close or far strike. Default: chosen from intensity. */
  close?: boolean;
  /** Screen point the bolt lands on (the bell, in the Restore ending). */
  target?: Point;
  /** Skip the thunder (the caller plays its own sound). */
  silent?: boolean;
  /** Color of the bolt's sheath. */
  tint?: number;
  /** Hold the visual until this audio time, and sound the thunder with it (strikes that land on the bar). */
  atAudioTime?: number;
}

class StormDirector {
  /** The one value. Everything else follows it. */
  intensity = 0;
  target = 0;
  wind = 0;
  gust = 0;
  /** Resonance gained calms the wind slightly (0..3). Presentation only. */
  resonance = 0;
  /** Photosensitivity setting: lightning becomes a soft glow. */
  reduceFlashes = false;
  /** Fired on every strike so scenes can answer (prism colors in the tower, lightning in rhythm on the bridge). */
  onStrike: ((at: Point, close: boolean) => void) | null = null;

  private cfg: StormScene = DRY;
  private sceneId: SceneId = 'title';
  private root: HTMLElement | null = null;
  private nextStrike = 5;
  private lastStrike = -10;
  private glow = 0;        // soft afterglow of a strike
  private softGlow = 0;    // the reduce-flashes swell
  private softTarget = 0;
  private shadow = 0;      // brief darkening after the flash
  private gustEvent = 0;
  private acc = { ripple: 0, glint: 0, fog: 0 };
  private pending: number[] = [];
  private installed = false;

  install(root: HTMLElement) {
    if (this.installed) return;
    this.installed = true;
    this.root = root;
    rain.install();
    clouds.install();
    lightning.install();
    rain.visibility = (x, y, layer) => backdrop.rainVisibility(x, y, layer);
    rain.onLand = (x, y, layer) => {
      // A share of landing drops throw a splash; near drops splash more.
      if (layer > 0 && Math.random() < 0.05 * layer * stage.density && backdrop.rainVisibility(x, y, layer) > 0.9) {
        stage.glow.spawn({ x, y, life: 0.2, size: 6 + layer * 3, endSize: 13 + layer * 5, color: 0xb4c2f2, alpha: 0.26, fadeIn: 0.1, tex: TEX.splash });
      }
    };
    stage.onRender((_i, time, frameMs) => this.update(Math.min(0.1, frameMs / 1000), time));
  }

  /** Move the storm to a scene. Intensity eases there; it never jumps. */
  setScene(id: SceneId, resonance = 0) {
    this.sceneId = id;
    this.cfg = SCENES[id].storm;
    this.target = this.cfg.intensity;
    this.resonance = resonance;
    clouds.cover = this.cfg.cloud;
    clouds.part = 0;
    rain.mode = this.cfg.rain;
    rain.palette = null;
    rain.tint = 0xb4c2f2;
    this.nextStrike = this.strikeGap() * rand(0.35, 0.8);
    for (const id2 of this.pending) window.clearTimeout(id2);
    this.pending = [];
  }

  /** Seconds between strikes at the current target intensity. */
  private strikeGap(): number {
    if (this.sceneId === 'title' || this.sceneId === 'titleTall') return rand(6, 9); // a far-off flicker every several seconds
    const rate = 0.03 + this.target * this.target * 0.2;
    return (1 / rate) * rand(0.6, 1.4);
  }

  /** Let lightning fall now. Returns false when the photosensitivity guard refused it. */
  strike(opts: StrikeOptions = {}): boolean {
    const now = performance.now() / 1000;
    // Never more than three flashes in a second: a bolt flickers up to three times, so strikes stay apart.
    if (now - this.lastStrike < 1.15) return false;
    const rect = this.cfg.bolts;
    if (!rect && !opts.target) return false;
    this.lastStrike = now;

    const close = opts.close ?? Math.random() < this.intensity * this.intensity;
    const W = stage.width, H = stage.height;
    let from: Point, to: Point;
    if (opts.target) {
      to = opts.target;
      from = { x: to.x + rand(-0.12, 0.12) * W, y: -20 };
    } else {
      const r = rect!;
      const a = backdrop.project(rand(r[0], r[2]), r[1]);
      const reach = close ? rand(1.3, 2.1) : rand(0.35, 0.6);
      const b = backdrop.project(rand(r[0], r[2]), r[1] + (r[3] - r[1]) * reach);
      from = { x: a.x, y: Math.min(a.y, 0) - 10 };
      to = { x: a.x + (b.x - a.x) * 0.5 + rand(-0.06, 0.06) * W, y: Math.max(b.y, H * 0.12) };
      // Seen through windows or arches, a bolt ends where the opening ends.
      if (this.cfg.region) to.y = Math.min(to.y, backdrop.project(0, this.cfg.region[3]).y - 8);
    }
    const distance = close ? rand(0.02, 0.3) : rand(0.5, 1);
    const power = close ? 1 : 0.5;
    const delayMs = opts.atAudioTime ? Math.max(0, (opts.atAudioTime - Tone.now()) * 1000) : 0;

    const show = () => {
      if (this.reduceFlashes || stage.calm) {
        // A soft glow in place of the bolt: no flicker, no sharp edge.
        this.softTarget = close ? 0.24 : 0.12;
        clouds.flash(to.x, 0.35);
        flash(to.x, to.y * 0.5, 0xbfe6ff, 520, 1.6, 0.16);
      } else {
        lightning.strike(from, to, power, opts.tint);
        clouds.flash(from.x, power);
        if (close) { stage.shake(5); this.shadow = 0.22; }
      }
      this.onStrike?.(to, close);
    };
    if (delayMs > 0) this.pending.push(window.setTimeout(show, delayMs)); else show();

    if (!opts.silent) {
      // Thunder follows its flash by a delay set by distance: short when close, up to three seconds when far.
      const at = (opts.atAudioTime ?? Tone.now()) + (opts.atAudioTime ? 0 : 0.03 + distance * 3);
      playThunder({ distance, pan: (to.x / W) * 2 - 1, at, power: close ? 1 : 0.75 });
    }
    return true;
  }

  /** The current rain lean in radians, for anything that wants to match it. */
  get rainAngle(): number { return 0.06 + this.wind * 0.4 + this.gust * 0.14; }

  private update(dt: number, time: number) {
    const cfg = this.cfg;
    this.intensity += (this.target - this.intensity) * Math.min(1, dt * 0.55);
    const I = this.intensity;

    // Wind: steadier with resonance, and it comes in gusts.
    if (Math.random() < dt * (0.05 + I * 0.25)) this.gustEvent = 1;
    this.gustEvent *= Math.max(0, 1 - dt * 0.7);
    const lfo = 0.5 + 0.5 * Math.sin(time * 0.41) * Math.sin(time * 0.13 + 1.7);
    this.wind = I * (1 - 0.1 * this.resonance);
    this.gust = stage.calm ? 0.2 : Math.min(1, lfo * 0.6 + this.gustEvent * 0.6) * (0.3 + I * 0.7);
    if (this.root) this.root.style.setProperty('--wind', (1 + this.wind * 4 + this.gust * this.wind * 5).toFixed(3));
    ambient.wind = (this.wind * 150 + this.gust * 120) * (cfg.rain === 'glass' ? 0.15 : 1);

    // Rain.
    const amount = cfg.rain === 'none' ? 0 : Math.pow(I, 1.3) * (cfg.rain === 'glass' ? 0.55 : 1);
    if (cfg.region) {
      const a = backdrop.project(cfg.region[0], cfg.region[1]), b = backdrop.project(cfg.region[2], cfg.region[3]);
      rain.region = { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y };
    } else rain.region = null;
    rain.update(dt, amount, this.rainAngle, this.gust);
    clouds.update(dt, time, I, this.wind);
    weatherBed.update(amount, this.wind, this.gust, cfg.rain === 'glass');

    // Lightning, and the light it throws on the scene.
    if (cfg.bolts && I > 0.04) {
      this.nextStrike -= dt;
      if (this.nextStrike <= 0) { this.strike(); this.nextStrike = this.strikeGap(); }
    }
    lightning.update(dt);
    const lit = lightning.lit;
    this.glow = Math.max(lit, this.glow * Math.max(0, 1 - dt * 5));
    this.softGlow += (this.softTarget - this.softGlow) * Math.min(1, dt * (this.softTarget > this.softGlow ? 2.6 : 0.8));
    if (this.softGlow > this.softTarget * 0.9) this.softTarget = 0;
    this.shadow *= Math.max(0, 1 - dt * 3);
    // Capped well below full white: the relight brightens, it never blanks the screen.
    backdrop.flash = Math.min(0.5, this.glow * 0.5 + this.softGlow * 0.7);
    backdrop.stormDim = Math.min(1, I * 0.62 + (lit > 0 ? 0 : this.shadow));
    backdrop.stormAmount = I;
    // Where the storm is painted into the scene, the loose cloud layer steps back.
    // The loose cloud layer drifted across the paintings and hid them. Where the storm is painted
    // into the scene it is not drawn at all; elsewhere it is kept faint and high.
    clouds.thin = backdrop.current?.hasStormPlate ? 0 : 0.45;

    // Wet surfaces: ripples and glistening highlights where the rain lands.
    if (cfg.wet.length && amount > 0.01) {
      this.acc.ripple += amount * 6 * dt * stage.density;
      while (this.acc.ripple >= 1) {
        this.acc.ripple -= 1;
        const r = cfg.wet[Math.floor(Math.random() * cfg.wet.length)];
        const p = backdrop.project(rand(r[0], r[2]), rand(r[1], r[3]));
        stage.glow.spawn({ x: p.x, y: p.y, life: rand(0.5, 0.8), size: 4, endSize: rand(14, 30), color: 0xaebdf0, alpha: 0.2, fadeIn: 0.1, tex: TEX.ring, stretch: 0.3 });
      }
      this.acc.glint += (1 + amount * 3.5) * dt * stage.density;
      while (this.acc.glint >= 1) {
        this.acc.glint -= 1;
        const r = cfg.wet[Math.floor(Math.random() * cfg.wet.length)];
        const p = backdrop.project(rand(r[0], r[2]), rand(r[1], r[3]));
        stage.glow.spawn({ x: p.x, y: p.y, life: rand(0.5, 1.2), size: rand(5, 11), endSize: 2, color: 0xfff0cf, alpha: 0.7, twinkle: rand(2, 5), tex: TEX.spark });
      }
    }

    // Fog banks roll through while the storm is still light.
    if (cfg.fog && I < 0.45 && !stage.calm) {
      this.acc.fog += 0.35 * dt * stage.density;
      while (this.acc.fog >= 1) {
        this.acc.fog -= 1;
        const W = stage.width, H = stage.height;
        stage.glow.spawn({
          x: rand(-0.2, 0.9) * W, y: rand(0.55, 0.92) * H, vx: rand(14, 34) + this.wind * 60, vy: rand(-3, 3), life: rand(12, 18),
          size: rand(420, 760), endSize: rand(520, 860), color: 0x9fb0e8, alpha: rand(0.05, 0.09), fadeIn: 0.3, tex: TEX.puff, stretch: 0.45,
        });
      }
    }
  }
}

export const storm = new StormDirector();

/** True once audio exists; used by callers that want thunder placed on the bar. */
export function nextBarTime(): number | undefined {
  return audio.started ? audio.nextBar().time : undefined;
}

if (import.meta.hot) import.meta.hot.accept(() => window.location.reload());
