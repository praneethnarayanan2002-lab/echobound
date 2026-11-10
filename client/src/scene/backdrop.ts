import { Assets, BlurFilter, ColorMatrixFilter, Container, Graphics, Sprite, type Filter, type Texture } from 'pixi.js';
import type { Mood } from '../shared/music';
import { stage } from '../vfx/stage';
import generatedLights from './lights.generated.json';
import { ACTOR_ART, MOOD_GRADE, MOTH_ART, PLATE_URL, SCENES, actorPoint, type Actor, type ActorId, type Grade, type PlateId, type SceneConfig, type SceneId } from './scenes';

const LIGHTS = generatedLights as unknown as Record<PlateId, [number, number, number][]>;
const FADE_SECONDS = 0.9;
const GRADE_SECONDS = 1.5;

interface LightSprite { sprite: Sprite; base: number; phase: number; speed: number; size: number }
interface ActorSprite { spec: Actor; sprite: Sprite; shadow: Graphics; shown: number; baseScale: number; phase: number }

/** Story flags that decide who is standing in a scene. Presentation only. */
export interface SceneFlags { keeperJoined: boolean; mothRescued: boolean; crystalBorrowed: boolean }

/** One painted plate on screen: the image, its live lights, and its layout. */
class PlateLayer {
  readonly box = new Container();
  readonly lights = new Container();
  readonly sprite: Sprite;
  readonly lightSprites: LightSprite[] = [];
  readonly shafts: { sprite: Sprite; phase: number }[] = [];
  readonly actors: ActorSprite[] = [];
  readonly actorLayer = new Container();
  /** The traveler's lantern: a real light that flickers and pulses with the music. */
  lanternGlow: Sprite | null = null;
  /** The moth where it is caught, before it is rescued. */
  trappedMoth: Sprite | null = null;
  mothTrapped = true;
  readonly titleMask: Graphics | null = null;
  readonly cfg: SceneConfig;
  readonly id: SceneId;
  alpha = 0;
  /** Screen rect of the plate after layout, for projecting plate coordinates. */
  x = 0; y = 0; w = 1; h = 1;
  /** 0..1 multiplier on light strength, driven by effects (lanterns waking, windows igniting). */
  lightLevel = 1;

  constructor(id: SceneId, texture: Texture, glowTex: Texture, actorTex: Map<ActorId, Texture>, mothTex: Texture | null) {
    this.id = id;
    this.cfg = SCENES[id];
    this.sprite = new Sprite(texture);
    this.box.addChild(this.sprite);
    if (this.cfg.blur > 0) this.sprite.filters = [new BlurFilter({ strength: this.cfg.blur, quality: 3 })];

    this.lights.blendMode = 'add';
    for (const [lx, ly, lr] of LIGHTS[this.cfg.plate] ?? []) {
      const s = new Sprite(glowTex);
      s.anchor.set(0.5);
      s.position.set(lx * texture.width, ly * texture.height);
      const size = Math.max(22, lr * texture.height * 7);
      s.scale.set(size / glowTex.width);
      s.tint = 0xffc978;
      this.lights.addChild(s);
      this.lightSprites.push({ sprite: s, base: Math.min(0.5, 0.16 + lr * 9), phase: Math.random() * 6.283, speed: 0.6 + Math.random() * 2.2, size });
    }
    // Volumetric shafts: long soft beams from windows and lanterns, breathing slowly.
    for (const [sx, sy, angle, length, width] of this.cfg.shafts) {
      const s = new Sprite(glowTex);
      s.anchor.set(0.5, 0.12);
      s.position.set(sx * texture.width, sy * texture.height);
      s.rotation = (angle * Math.PI) / 180;
      s.scale.set((width * texture.height) / glowTex.width, (length * texture.height) / glowTex.height);
      s.tint = 0xffe2a8;
      this.lights.addChild(s);
      this.shafts.push({ sprite: s, phase: Math.random() * 6.283 });
    }
    // Characters stand in the plate itself, so they parallax, re-grade, and relight with it.
    for (const spec of this.cfg.cast) {
      const tex = actorTex.get(spec.id);
      if (!tex) continue;
      const art = ACTOR_ART[spec.id];
      const sp = new Sprite(tex);
      sp.anchor.set(art.anchor[0], art.anchor[1]);
      sp.position.set(spec.x * texture.width, spec.y * texture.height);
      const baseScale = (spec.h * texture.height) / tex.height;
      sp.scale.set(baseScale * (spec.flip ? -1 : 1), baseScale);
      sp.alpha = 0;
      // A soft contact shadow grounds the figure on the painted floor.
      const shadow = new Graphics();
      const sw = spec.h * texture.height * art.aspect * 0.42;
      for (let k = 0; k < 4; k++) shadow.ellipse(0, 0, sw * (1 - k * 0.2), sw * 0.2 * (1 - k * 0.2)).fill({ color: 0x06051a, alpha: 0.16 });
      shadow.position.set(spec.x * texture.width, spec.y * texture.height - spec.h * texture.height * 0.012);
      shadow.alpha = 0;
      this.actorLayer.addChild(shadow);
      this.actorLayer.addChild(sp);
      this.actors.push({ spec, sprite: sp, shadow, shown: 0, baseScale, phase: Math.random() * 6.283 });
      if (spec.id === 'traveler') {
        const [lx, ly] = actorPoint(spec, 'lantern');
        const g = new Sprite(glowTex);
        g.anchor.set(0.5);
        g.position.set(lx * texture.width, ly * texture.height);
        g.tint = 0xffc266;
        this.lanternGlow = g;
        this.lights.addChild(g);
      }
    }
    if (this.cfg.mothTrap && mothTex) {
      const m = new Sprite(mothTex);
      m.anchor.set(0.45, 0.6);
      m.position.set(this.cfg.mothTrap[0] * texture.width, this.cfg.mothTrap[1] * texture.height);
      m.scale.set((0.075 * texture.height) / mothTex.height);
      this.trappedMoth = m;
      this.actorLayer.addChild(m);
    }
    this.box.addChild(this.actorLayer);
    this.box.addChild(this.lights);

    if (this.cfg.hideTitle) {
      // The cover's painted title sits in the upper left. Endings reuse that plate, so the
      // lettering is buried under a soft bank of dark cloud.
      const g = new Graphics();
      const tw = texture.width, th = texture.height;
      // Two blocks follow the lettering's shape: the wide wordmark, then the narrower subtitle.
      g.rect(-tw * 0.05, th * 0.02, tw * 0.72, th * 0.3).fill({ color: 0x15143c, alpha: 0.96 });
      g.rect(tw * 0.1, th * 0.28, tw * 0.48, th * 0.13).fill({ color: 0x15143c, alpha: 0.96 });
      for (let i = 0; i < 24; i++) {
        const t = i / 23;
        g.ellipse(tw * (0.0 + 0.66 * t), th * (0.2 + Math.sin(t * 11) * 0.05), tw * 0.09, th * 0.17).fill({ color: 0x1a1846, alpha: 0.5 });
      }
      g.filters = [new BlurFilter({ strength: 20, quality: 4 })];
      this.titleMask = g;
      this.box.addChild(g);
    }
  }

  layout(W: number, H: number, px: number, py: number, time: number, still: boolean, cx = 0.5, cy = 0.5, kick = 0) {
    const tex = this.sprite.texture;
    const breathe = still ? 0 : Math.sin(time * 0.11) * 0.006;
    const scale = Math.max(W / tex.width, H / tex.height) * this.cfg.zoom * (1.05 + breathe + kick);
    const sw = tex.width * scale, sh = tex.height * scale;
    const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
    // The focus point is held at the center of the area the UI leaves clear.
    let x = clamp(W * cx - this.cfg.focus[0] * sw, W - sw, 0);
    let y = clamp(H * cy - this.cfg.focus[1] * sh, H - sh, 0);
    if (!still) {
      // Parallax and slow drift, never past the plate's edges.
      const mx = Math.min(22, (sw - W) / 2), my = Math.min(14, (sh - H) / 2);
      x = clamp(x - px * mx + Math.sin(time * 0.07) * mx * 0.35, W - sw, 0);
      y = clamp(y - py * my + Math.cos(time * 0.05) * my * 0.3, H - sh, 0);
    }
    this.box.position.set(x, y);
    this.box.scale.set(scale);
    this.x = x; this.y = y; this.w = sw; this.h = sh;
  }

  /** Fade characters in or out by story flags, and keep them gently alive. */
  animateCast(time: number, dt: number, flags: SceneFlags, still: boolean) {
    for (const a of this.actors) {
      const want = !a.spec.when || flags[a.spec.when] ? 1 : 0;
      a.shown += (want - a.shown) * Math.min(1, dt * 2.4);
      a.sprite.alpha = a.shown;
      a.sprite.visible = a.shown > 0.01;
      a.shadow.alpha = a.shown;
      // Breathing: a slow, tiny rise and fall from the feet.
      const breathe = still ? 0 : Math.sin(time * 1.5 + a.phase) * 0.007;
      a.sprite.scale.y = a.baseScale * (1 + breathe);
      a.sprite.position.y = a.spec.y * this.sprite.texture.height + (1 - a.shown) * 26;
      a.sprite.rotation = still ? 0 : Math.sin(time * 0.8 + a.phase) * 0.006;
    }
    if (this.trappedMoth) {
      const m = this.trappedMoth;
      const want = this.mothTrapped ? 1 : 0;
      m.alpha += (want - m.alpha) * Math.min(1, dt * 5);
      m.visible = m.alpha > 0.01;
      if (!still) {
        // Struggling under the leaf: small jerks, a weak pulse of light.
        m.rotation = Math.sin(time * 9) * 0.1 + Math.sin(time * 2.3) * 0.12;
        m.scale.y = Math.abs(m.scale.x) * (0.8 + 0.2 * Math.abs(Math.sin(time * 14)));
      }
    }
  }

  flicker(time: number, glow: number, energy: number) {
    const level = this.cfg.glow * glow * this.lightLevel;
    if (this.lanternGlow) {
      const f = 0.82 + 0.18 * Math.sin(time * 7.3) * Math.sin(time * 2.9 + 1);
      this.lanternGlow.alpha = Math.min(1, 0.62 * f * glow * (1 + energy * 0.8));
      this.lanternGlow.scale.set(((this.sprite.texture.height * 0.2) / this.lanternGlow.texture.width) * (1 + energy * 0.35));
    }
    for (const l of this.lightSprites) {
      const f = 0.78 + 0.22 * Math.sin(time * l.speed + l.phase) * Math.sin(time * l.speed * 0.37 + l.phase * 2.1);
      l.sprite.alpha = Math.min(1, l.base * f * level * (1 + energy * 0.9));
    }
    for (const sh of this.shafts) sh.sprite.alpha = (0.1 + 0.05 * Math.sin(time * 0.5 + sh.phase)) * Math.min(1.6, level) * (1 + energy * 0.5);
  }

  destroy() {
    this.box.destroy({ children: true });
  }
}

function gradeMatrix(g: Grade): number[] {
  // Saturation about Rec.709 luma, then per-channel gain and brightness.
  const lr = 0.2126, lg = 0.7152, lb = 0.0722, s = g.sat;
  const m = [
    lr * (1 - s) + s, lg * (1 - s), lb * (1 - s),
    lr * (1 - s), lg * (1 - s) + s, lb * (1 - s),
    lr * (1 - s), lg * (1 - s), lb * (1 - s) + s,
  ];
  const k = [g.r * g.bright, g.g * g.bright, g.b * g.bright];
  return [
    m[0] * k[0], m[1] * k[0], m[2] * k[0], 0, 0,
    m[3] * k[1], m[4] * k[1], m[5] * k[1], 0, 0,
    m[6] * k[2], m[7] * k[2], m[8] * k[2], 0, 0,
    0, 0, 0, 1, 0,
  ];
}

const mul = (a: Grade, b: Grade): Grade => ({ r: a.r * b.r, g: a.g * b.g, b: a.b * b.b, sat: a.sat * b.sat, bright: a.bright * b.bright });
const lerpGrade = (a: Grade, b: Grade, t: number): Grade => ({
  r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t,
  sat: a.sat + (b.sat - a.sat) * t, bright: a.bright + (b.bright - a.bright) * t,
});

/**
 * The painted world. Owns the plates on the Pixi canvas, their parallax and drift,
 * the live lights, the mood grade, and scene crossfades.
 */
class Backdrop {
  ready = false;
  current: PlateLayer | null = null;
  /** Pointer position -1..1, smoothed. Also published as CSS variables for the DOM foreground. */
  pointer = { x: 0, y: 0 };
  /** Presentation hooks other systems drive. None of them touch story state. */
  stormDim = 0;      // 0..1 darkening from the storm
  flash = 0;         // 0..1 lightning relight
  warmth = 0;        // 0..1 lantern warmth from trust
  energy = 0;        // 0..1 beat energy on lights
  still = false;     // reduced motion
  /** Center of the screen area left clear by the UI, 0..1. The camera eases toward it. */
  clear = { x: 0.5, y: 0.5 };
  private clearNow = { x: 0.5, y: 0.5 };
  /** Camera push: a small zoom kick that springs back. */
  private kick = 0;
  /** Called just before a scene swap so a transition can capture the outgoing picture. */
  onBeforeSwap: ((from: SceneId, to: SceneId) => boolean) | null = null;

  private textures = new Map<PlateId, Texture>();
  private actorTex = new Map<ActorId, Texture>();
  mothTex: Texture | null = null;
  /** Who is standing in the scene. Set from the committed story state. */
  flags: SceneFlags = { keeperJoined: false, mothRescued: false, crystalBorrowed: false };
  private glowTex!: Texture;
  private outgoing: PlateLayer[] = [];
  private filter = new ColorMatrixFilter();
  private grade: Grade = { r: 1, g: 1, b: 1, sat: 1, bright: 1 };
  private gradeFrom = this.grade;
  private gradeTo = this.grade;
  private gradeT = 1;
  private mood: Mood | null = null;
  private target = { x: 0, y: 0 };
  private wanted: SceneId | null = null;
  private loading: Promise<void> | null = null;
  private root: HTMLElement | null = null;

  init(root: HTMLElement): Promise<void> {
    this.root = root;
    if (this.loading) return this.loading;
    this.loading = (async () => {
      const ids = Object.keys(PLATE_URL) as PlateId[];
      const loaded = await Promise.all(ids.map((id) => Assets.load<Texture>(PLATE_URL[id])));
      ids.forEach((id, i) => this.textures.set(id, loaded[i]));
      const actorIds = Object.keys(ACTOR_ART) as ActorId[];
      const actors = await Promise.all(actorIds.map((id) => Assets.load<Texture>(ACTOR_ART[id].url)));
      actorIds.forEach((id, i) => this.actorTex.set(id, actors[i]));
      this.mothTex = await Assets.load<Texture>(MOTH_ART.url);
      this.glowTex = stage.atlas[0];
      stage.bg.filters = [this.filter];
      window.addEventListener('pointermove', (e) => {
        this.target.x = (e.clientX / window.innerWidth) * 2 - 1;
        this.target.y = (e.clientY / window.innerHeight) * 2 - 1;
      });
      stage.onRender((_i, time, frameMs) => this.frame(time, frameMs / 1000));
      this.ready = true;
      if (this.wanted) this.show(this.wanted, true);
    })();
    return this.loading;
  }

  show(id: SceneId, instant = false) {
    this.wanted = id;
    if (!this.ready) return;
    if (this.current?.id === id) return;
    const cfg = SCENES[id];
    // A transition effect may take over the swap (it snapshots the old scene and reveals the new one).
    const handled = !instant && this.current && this.onBeforeSwap ? this.onBeforeSwap(this.current.id, id) : false;
    const layer = new PlateLayer(id, this.textures.get(cfg.plate)!, this.glowTex, this.actorTex, this.mothTex);
    layer.mothTrapped = !this.flags.mothRescued;
    layer.alpha = instant || handled || !this.current ? 1 : 0;
    layer.box.alpha = layer.alpha;
    if (this.current) { if (handled) this.current.destroy(); else this.outgoing.push(this.current); }
    this.current = layer;
    stage.bg.addChild(layer.box);
    this.retarget(instant || handled || this.outgoing.length === 0);
    if (handled) layer.layout(stage.width, stage.height, this.pointer.x, this.pointer.y, stage.time, this.still, this.clearNow.x, this.clearNow.y, this.kick);
  }

  setMood(mood: Mood | null) {
    if (this.mood === mood) return;
    this.mood = mood;
    this.retarget(false);
  }

  private retarget(instant: boolean) {
    if (!this.current) return;
    const base = this.current.cfg.grade;
    // Title, setup, and journey keep their own look; story scenes take the mood grade.
    const storyScene = this.current.id.startsWith('S') && this.current.id !== 'setup';
    const to = this.mood && storyScene ? mul(base, MOOD_GRADE[this.mood]) : base;
    this.gradeFrom = this.grade;
    this.gradeTo = to;
    this.gradeT = instant ? 1 : 0;
    if (instant) this.grade = to;
  }

  /** A brief camera push toward the scene. */
  punch(amount = 0.03) { if (!this.still) this.kick = Math.max(this.kick, amount); }

  /** Extra full-scene filters (the shockwave distortion) applied after the grade. */
  setExtraFilters(list: Filter[]) {
    stage.bg.filters = [this.filter, ...list];
  }

  /** Release the moth from where it is caught (the rescue). */
  setMothTrapped(trapped: boolean) { if (this.current) this.current.mothTrapped = trapped; }

  /** Scale every painted light in the current scene (lanterns waking, windows igniting). */
  setLightLevel(level: number) { if (this.current) this.current.lightLevel = level; }

  /** Plate coordinates (0..1) of the current scene to screen pixels. */
  project(nx: number, ny: number): { x: number; y: number } {
    const c = this.current;
    if (!c) return { x: stage.width * nx, y: stage.height * ny };
    return { x: c.x + nx * c.w, y: c.y + ny * c.h };
  }

  /** A named anchor of the current scene in screen pixels, or the screen center. */
  anchor(name: string): { x: number; y: number } {
    const a = this.current?.cfg.anchors[name];
    return a ? this.project(a[0], a[1]) : { x: stage.width / 2, y: stage.height / 2 };
  }

  hasAnchor(name: string): boolean {
    return !!this.current?.cfg.anchors[name];
  }

  private frame(time: number, dt: number) {
    const W = stage.width, H = stage.height;
    const k = Math.min(1, dt * 3.2);
    this.pointer.x += (this.target.x - this.pointer.x) * k;
    this.pointer.y += (this.target.y - this.pointer.y) * k;
    const px = this.still ? 0 : this.pointer.x, py = this.still ? 0 : this.pointer.y;
    if (this.root) {
      this.root.style.setProperty('--px', px.toFixed(4));
      this.root.style.setProperty('--py', py.toFixed(4));
    }

    const ck = Math.min(1, dt * 2.2);
    this.clearNow.x += (this.clear.x - this.clearNow.x) * ck;
    this.clearNow.y += (this.clear.y - this.clearNow.y) * ck;
    const cx = this.clearNow.x, cy = this.clearNow.y;
    if (this.current) {
      const c = this.current;
      if (c.alpha < 1) { c.alpha = Math.min(1, c.alpha + dt / FADE_SECONDS); c.box.alpha = c.alpha; }
      c.layout(W, H, px, py, time, this.still, cx, cy, this.kick);
      c.animateCast(time, dt, this.flags, this.still);
      c.flicker(time, 1 + this.warmth * 0.5, this.energy);
    }
    for (let i = this.outgoing.length - 1; i >= 0; i--) {
      const o = this.outgoing[i];
      // Outgoing plates stay opaque underneath until the incoming one has fully faded in.
      if (this.current && this.current.alpha >= 1) { o.destroy(); this.outgoing.splice(i, 1); continue; }
      o.layout(W, H, px, py, time, this.still, cx, cy);
      o.animateCast(time, dt, this.flags, this.still);
      o.flicker(time, 1, 0);
    }

    if (this.gradeT < 1) {
      this.gradeT = Math.min(1, this.gradeT + dt / GRADE_SECONDS);
      const t = this.gradeT * this.gradeT * (3 - 2 * this.gradeT);
      this.grade = lerpGrade(this.gradeFrom, this.gradeTo, t);
    }
    const g = this.grade;
    const storm = 1 - this.stormDim * 0.42;
    const flash = 1 + this.flash * 0.9;
    const warm = this.warmth * 0.06;
    this.filter.matrix = gradeMatrix({
      r: (g.r + warm) * (1 + this.flash * 0.05), g: g.g + warm * 0.4, b: g.b * (1 + this.flash * 0.2),
      sat: g.sat * (1 - this.flash * 0.35), bright: g.bright * storm * flash,
    }) as typeof this.filter.matrix;
    this.energy *= Math.max(0, 1 - dt * 3.5);
    this.kick *= Math.max(0, 1 - dt * 4.2);
  }
}

export const backdrop = new Backdrop();

// These modules hold live singletons (GPU objects, audio nodes). A hot swap would leave two
// copies running, so in development an edit reloads the page instead.
if (import.meta.hot) import.meta.hot.accept(() => window.location.reload());
