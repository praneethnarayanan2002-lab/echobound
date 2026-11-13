import { Assets, BlurFilter, ColorMatrixFilter, Container, DisplacementFilter, Graphics, Sprite, type Filter, type Texture } from 'pixi.js';
import type { Mood } from '../shared/music';
import { stage } from '../vfx/stage';
import { hasAsset } from '../assets';
import generatedLights from './lights.generated.json';
import {
  ACTOR_ART, ACTOR_SPRITE_NAMES, MOOD_GRADE, MOTH_SPRITES, PLATE_URL, PROP_SPRITES, SCENES, actorPoint, spriteShape, spriteUrl,
  type Actor, type ActorId, type Grade, type PlateId, type SceneConfig, type SceneId,
} from './scenes';

const LIGHTS = generatedLights as unknown as Record<PlateId, [number, number, number][]>;
const FADE_SECONDS = 0.9;
const GRADE_SECONDS = 1.5;
/** How far, in screen pixels, the nearest and farthest parts of a painting part company as the view shifts. */
const DEPTH_SHIFT = { x: 34, y: 18 };
const DEPTH_COLS = 96, DEPTH_ROWS = 54;

/** A painting's depth: the texture that bends it on screen, and the same values for placing things on it. */
export interface PlateDepth { texture: Texture; grid: Float32Array }
/** The same scene painted in bad weather, and in the flash of a strike. Either may be missing. */
export interface PlateWeather { storm: Texture | null; lightning: Texture | null }

interface LightSprite { sprite: Sprite; base: number; phase: number; speed: number; size: number; x: number; y: number; depth: number }
interface ActorSprite { spec: Actor; sprite: Sprite; shadow: Graphics; shown: number; baseScale: number; phase: number; pose: string; poseLeft: number }
interface SigilSprite { sprite: Sprite; pool: Sprite; id: 'restore' | 'remix' | 'quiet'; phase: number }

/** Story flags that decide who is standing in a scene. Presentation only. */
export interface SceneFlags { keeperJoined: boolean; mothRescued: boolean; crystalBorrowed: boolean }

/** One painted plate on screen: the image, its live lights, and its layout. */
class PlateLayer {
  readonly box = new Container();
  readonly lights = new Container();
  readonly sprite: Sprite;
  /** The painting and its weather versions, bent together by the depth filter. */
  private readonly plates = new Container();
  private stormSprite: Sprite | null = null;
  private strikeSprite: Sprite | null = null;
  /** True when this scene has its own storm painting, so less darkening and cloud is laid over it. */
  hasStormPlate = false;
  readonly lightSprites: LightSprite[] = [];
  readonly shafts: { sprite: Sprite; phase: number }[] = [];
  readonly actors: ActorSprite[] = [];
  readonly actorLayer = new Container();
  /** Things that glow on their own and must not be darkened with the scene (the floor sigils).
   *  Drawn in the effects layer, kept in step with the plate. */
  readonly overlay = new Container();
  /** The traveler's lantern: a real light that flickers and pulses with the music. */
  lanternGlow: Sprite | null = null;
  /** The moth where it is caught, before it is rescued. */
  trappedMoth: Sprite | null = null;
  mothTrapped = true;
  /** The three sigils set into the bell chamber floor. */
  readonly sigils: SigilSprite[] = [];
  /** The crystal, floating beside the traveler once it has been borrowed. */
  crystal: Sprite | null = null;
  private crystalHalo: Sprite | null = null;
  readonly titleMask: Graphics | null = null;
  readonly cfg: SceneConfig;
  readonly id: SceneId;
  alpha = 0;
  /** Screen rect of the plate after layout, for projecting plate coordinates. */
  x = 0; y = 0; w = 1; h = 1;
  /** 0..1 multiplier on light strength, driven by effects (lanterns waking, windows igniting). */
  lightLevel = 1;

  private tex: Map<string, Texture>;
  /** Bends the painting by its depth map, so near things move more than far things. */
  private bend: DisplacementFilter | null = null;
  private depthGrid: Float32Array | null = null;
  /** The current shift in plate pixels per unit of depth; lights and characters ride along with it. */
  private shiftX = 0;
  private shiftY = 0;

  /** How near the painting is at a point, 0 (far) to 1 (near). Half when there is no depth map. */
  depthAt(nx: number, ny: number): number {
    if (!this.depthGrid) return 0.5;
    const gx = Math.min(DEPTH_COLS - 1, Math.max(0, Math.round(nx * (DEPTH_COLS - 1))));
    const gy = Math.min(DEPTH_ROWS - 1, Math.max(0, Math.round(ny * (DEPTH_ROWS - 1))));
    return this.depthGrid[gy * DEPTH_COLS + gx];
  }

  constructor(id: SceneId, texture: Texture, glowTex: Texture, tex: Map<string, Texture>, depth: PlateDepth | null, weather: PlateWeather | null) {
    this.tex = tex;
    this.id = id;
    this.cfg = SCENES[id];
    this.sprite = new Sprite(texture);
    this.plates.addChild(this.sprite);
    for (const kind of ['storm', 'lightning'] as const) {
      const t = weather?.[kind];
      if (!t) continue;
      const sp = new Sprite(t);
      sp.width = texture.width;
      sp.height = texture.height;
      sp.alpha = 0;
      this.plates.addChild(sp);
      if (kind === 'storm') { this.stormSprite = sp; this.hasStormPlate = true; } else this.strikeSprite = sp;
    }
    this.box.addChild(this.plates);
    const plateFilters: Filter[] = this.cfg.blur > 0 ? [new BlurFilter({ strength: this.cfg.blur, quality: 3 })] : [];
    if (depth && this.cfg.blur === 0) {
      // The depth map lies exactly over the painting. It is never drawn; the filter reads it.
      const map = new Sprite(depth.texture);
      map.width = texture.width;
      map.height = texture.height;
      map.renderable = false;
      this.box.addChild(map);
      this.bend = new DisplacementFilter({ sprite: map, scale: 0 });
      this.depthGrid = depth.grid;
      plateFilters.push(this.bend);
    }
    if (plateFilters.length) this.plates.filters = plateFilters;

    this.lights.blendMode = 'add';
    for (const [lx, ly, lr] of LIGHTS[this.cfg.plate] ?? []) {
      const s = new Sprite(glowTex);
      s.anchor.set(0.5);
      s.position.set(lx * texture.width, ly * texture.height);
      const size = Math.max(22, lr * texture.height * 7);
      s.scale.set(size / glowTex.width);
      s.tint = 0xffc978;
      this.lights.addChild(s);
      this.lightSprites.push({ sprite: s, base: Math.min(0.5, 0.16 + lr * 9), phase: Math.random() * 6.283, speed: 0.6 + Math.random() * 2.2, size, x: s.x, y: s.y, depth: this.depthAt(lx, ly) });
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
      const art = ACTOR_ART[spec.id];
      const pose = spec.pose && art.poses[spec.pose] ? spec.pose : 'base';
      const name = pose === 'base' ? art.base : art.poses[pose];
      const t = tex.get(name);
      if (!t) continue;
      const shape = spriteShape(name);
      const sp = new Sprite(t);
      sp.anchor.set(shape.anchor[0], shape.anchor[1]);
      sp.position.set(spec.x * texture.width, spec.y * texture.height);
      const baseScale = (spec.h * texture.height) / t.height;
      sp.scale.set(baseScale * (spec.flip ? -1 : 1), baseScale);
      sp.alpha = 0;
      if (spec.id === 'echo') sp.blendMode = 'add'; // a figure made of light
      // A soft contact shadow grounds the figure on the painted floor.
      const shadow = new Graphics();
      const sw = spec.h * texture.height * shape.aspect * 0.42;
      if (spec.id !== 'echo' && spec.id !== 'tock') {
        for (let k = 0; k < 4; k++) shadow.ellipse(0, 0, sw * (1 - k * 0.2), sw * 0.2 * (1 - k * 0.2)).fill({ color: 0x06051a, alpha: 0.16 });
      }
      shadow.position.set(spec.x * texture.width, spec.y * texture.height - spec.h * texture.height * 0.012);
      shadow.alpha = 0;
      this.actorLayer.addChild(shadow);
      this.actorLayer.addChild(sp);
      this.actors.push({ spec, sprite: sp, shadow, shown: 0, baseScale, phase: Math.random() * 6.283, pose, poseLeft: 0 });
      if (spec.id === 'traveler') {
        const g = new Sprite(glowTex);
        g.anchor.set(0.5);
        g.tint = 0xffc266;
        this.lanternGlow = g;
        this.lights.addChild(g);
      }
    }
    const trappedTex = tex.get(MOTH_SPRITES.trapped) ?? tex.get(MOTH_SPRITES.glide);
    if (this.cfg.mothTrap && trappedTex) {
      const m = new Sprite(trappedTex);
      m.anchor.set(0.5, 0.6);
      m.position.set(this.cfg.mothTrap[0] * texture.width, this.cfg.mothTrap[1] * texture.height);
      m.scale.set((0.085 * texture.height) / trappedTex.height);
      this.trappedMoth = m;
      this.actorLayer.addChild(m);
    }
    // The three sigils lie flat in the floor, drawn in perspective.
    for (const id of ['restore', 'remix', 'quiet'] as const) {
      const at = this.cfg.anchors[`sigil${id[0].toUpperCase()}${id.slice(1)}`];
      const t = tex.get(PROP_SPRITES[`sigil${id[0].toUpperCase()}${id.slice(1)}` as 'sigilRestore']);
      if (!at || !t) continue;
      // A pool of colored light under each one lifts the line work off the floor.
      const pool = new Sprite(glowTex);
      pool.anchor.set(0.5);
      pool.position.set(at[0] * texture.width, at[1] * texture.height);
      const size = texture.height * 0.26;
      pool.scale.set((size * 1.5) / glowTex.width, (size * 0.56) / glowTex.height);
      pool.tint = id === 'restore' ? 0xffb84a : id === 'remix' ? 0x4be39a : 0xdcd2ff;
      pool.blendMode = 'add';
      this.overlay.addChild(pool);
      const sg = new Sprite(t);
      sg.anchor.set(0.5);
      sg.position.set(at[0] * texture.width, at[1] * texture.height);
      sg.scale.set(size / t.width, (size / t.height) * 0.34);
      this.overlay.addChild(sg);
      this.sigils.push({ sprite: sg, pool, id, phase: Math.random() * 6.283 });
    }
    const crystalTex = tex.get(PROP_SPRITES.crystal);
    const traveler = this.cfg.cast.find((c) => c.id === 'traveler');
    if (crystalTex && traveler && (id === 'S4')) {
      const c = new Sprite(crystalTex);
      c.anchor.set(0.5);
      const [hx, hy] = actorPoint(traveler, 'head');
      c.position.set((hx + (traveler.flip ? 0.045 : -0.045)) * texture.width, (hy - 0.03) * texture.height);
      c.scale.set((0.115 * texture.height) / crystalTex.height);
      c.alpha = 0;
      this.crystal = c;
      // It carries its own light, so it reads against the dark of the storm.
      const halo = new Sprite(glowTex);
      halo.anchor.set(0.5);
      halo.position.copyFrom(c.position);
      halo.scale.set((0.2 * texture.height) / glowTex.width);
      halo.tint = 0x5ef3e0;
      halo.alpha = 0;
      this.crystalHalo = halo;
      this.overlay.addChild(halo);
      this.overlay.addChild(c);
    }
    // Live glows are laid on the painting and under the figures: light falls behind people, never across them.
    this.box.addChild(this.lights);
    this.box.addChild(this.actorLayer);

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

  layout(W: number, fullH: number, px: number, py: number, time: number, still: boolean, cx = 0.5, cy = 0.5, kick = 0, frameH = 1) {
    // On tall screens the picture fills only the top part; the story sits below it.
    const H = fullH * frameH;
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
    if (this.bend) {
      // The same sway that slides the painting also parts its near and far planes.
      const on = !still && stage.tier !== 'low';
      const sx = on ? (px + Math.sin(time * 0.07) * 0.5) * DEPTH_SHIFT.x : 0;
      const sy = on ? (py + Math.cos(time * 0.05) * 0.4) * DEPTH_SHIFT.y : 0;
      this.bend.enabled = on;
      this.bend.scale.x = sx;
      this.bend.scale.y = sy;
      this.shiftX = sx / scale;
      this.shiftY = sy / scale;
      for (const l of this.lightSprites) l.sprite.position.set(l.x - (l.depth - 0.5) * this.shiftX, l.y - (l.depth - 0.5) * this.shiftY);
    }
    this.overlay.position.set(x, y);
    this.overlay.scale.set(scale);
    this.overlay.alpha = this.alpha;
    this.x = x; this.y = y; this.w = sw; this.h = sh;
  }

  /** Put an actor into a pose for a while (or for good when `seconds` is 0). It returns to its scene pose after. */
  setPose(id: ActorId, pose: string, seconds: number) {
    for (const a of this.actors) {
      if (a.spec.id !== id) continue;
      const art = ACTOR_ART[id];
      const want = pose !== 'base' && art.poses[pose] ? pose : 'base';
      a.poseLeft = seconds;
      if (a.pose === want) continue;
      const t = this.tex.get(want === 'base' ? art.base : art.poses[want]);
      if (!t) continue;
      a.pose = want;
      a.sprite.texture = t;
      // A small squash sells the change of pose.
      a.phase = -0.18;
    }
  }

  /** Plate position of a named point on a live actor, in its current pose. */
  actorSpot(id: ActorId, point: string): [number, number] | null {
    const a = this.actors.find((q) => q.spec.id === id);
    return a ? actorPoint(a.spec, point, a.pose) : null;
  }

  /** Fade characters in or out by story flags, and keep them gently alive. */
  animateCast(time: number, dt: number, flags: SceneFlags, still: boolean, sigilLocked: boolean) {
    const th = this.sprite.texture.height, tw = this.sprite.texture.width;
    for (const a of this.actors) {
      const want = !a.spec.when || flags[a.spec.when] ? 1 : 0;
      a.shown += (want - a.shown) * Math.min(1, dt * 2.4);
      const top = a.spec.alpha ?? 1;
      const shimmer = a.spec.id === 'echo' && !still ? 0.75 + 0.25 * Math.sin(time * 2.2) : 1;
      a.sprite.alpha = a.shown * top * shimmer;
      a.sprite.visible = a.shown > 0.01;
      a.shadow.alpha = a.shown;
      if (a.poseLeft > 0) {
        a.poseLeft -= dt;
        if (a.poseLeft <= 0) this.setPose(a.spec.id, a.spec.pose ?? 'base', 0);
      }
      // Breathing: a slow, tiny rise and fall from the feet. A pose change adds a quick squash.
      let breathe = still ? 0 : Math.sin(time * 1.5 + Math.abs(a.phase)) * 0.007;
      if (a.phase < 0) { a.phase = Math.min(0, a.phase + dt); breathe += Math.sin((a.phase / -0.18) * Math.PI) * 0.05; if (a.phase === 0) a.phase = Math.random() * 6.283; }
      a.sprite.scale.y = a.baseScale * (1 + breathe);
      const float = a.spec.id === 'echo' || a.spec.id === 'tock' ? (still ? 0 : Math.sin(time * 1.3 + 1) * th * 0.006) : 0;
      // A figure stands on the painting, so it moves with the ground under its feet.
      const lean = this.depthAt(a.spec.x, a.spec.y - 0.02) - 0.5;
      const ox = -lean * this.shiftX, oy = -lean * this.shiftY;
      a.sprite.position.x = a.spec.x * tw + ox;
      a.shadow.position.x = a.spec.x * tw + ox;
      a.shadow.position.y = a.spec.y * th - a.spec.h * th * 0.012 + oy;
      a.sprite.position.y = a.spec.y * th + (1 - a.shown) * 26 + float + oy;
      a.sprite.rotation = still ? 0 : Math.sin(time * 0.8 + Math.abs(a.phase)) * 0.006;
      if (a.spec.id === 'traveler' && this.lanternGlow) {
        const [lx, ly] = actorPoint(a.spec, 'lantern', a.pose);
        this.lanternGlow.position.set(lx * tw + ox, ly * th + oy);
      }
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
    for (const sg of this.sigils) {
      const locked = sg.id === 'restore' && sigilLocked;
      const pulse = still ? 0.8 : 0.62 + 0.38 * Math.sin(time * 1.6 + sg.phase);
      sg.sprite.alpha = locked ? 0.28 : 0.8 + pulse * 0.2;
      sg.sprite.tint = locked ? 0x77778a : 0xffffff;
      sg.pool.alpha = locked ? 0.03 : 0.24 + pulse * 0.26;
      if (!still) sg.sprite.rotation = Math.sin(time * 0.3 + sg.phase) * 0.05;
    }
    if (this.crystal) {
      const want = flags.crystalBorrowed ? 1 : 0;
      this.crystal.alpha += (want - this.crystal.alpha) * Math.min(1, dt * 2);
      this.crystal.visible = this.crystal.alpha > 0.01;
      if (!still) {
        // It turns slowly in the air beside you.
        const base = Math.abs(this.crystal.scale.y);
        this.crystal.scale.x = base * (0.35 + 0.65 * Math.abs(Math.cos(time * 1.1)));
        this.crystal.pivot.y = Math.sin(time * 1.7) * 14;
      }
      if (this.crystalHalo) this.crystalHalo.alpha = this.crystal.alpha * (0.4 + 0.15 * Math.sin(time * 2.3));
    }
  }

  /** Fade the storm painting in with the weather, and the lightning painting with each strike. */
  setWeather(stormAmount: number, strike: number, dt: number) {
    if (this.stormSprite) {
      const want = Math.min(1, Math.max(0, (stormAmount - 0.12) / 0.5));
      this.stormSprite.alpha += (want - this.stormSprite.alpha) * Math.min(1, dt * 0.8);
      this.stormSprite.visible = this.stormSprite.alpha > 0.005;
    }
    if (this.strikeSprite) {
      this.strikeSprite.alpha = Math.min(0.6, strike * 1.1);
      this.strikeSprite.visible = strike > 0.01;
    }
  }

  flicker(time: number, glow: number, energy: number) {
    const level = this.cfg.glow * glow * this.lightLevel;
    if (this.lanternGlow) {
      const f = 0.82 + 0.18 * Math.sin(time * 7.3) * Math.sin(time * 2.9 + 1);
      // Kept small and soft: the lantern is often held beside the face, and must not wash it out.
      this.lanternGlow.alpha = Math.min(0.6, 0.36 * f * glow * (1 + energy * 0.5));
      this.lanternGlow.scale.set(((this.sprite.texture.height * 0.13) / this.lanternGlow.texture.width) * (1 + energy * 0.2));
    }
    for (const l of this.lightSprites) {
      const f = 0.78 + 0.22 * Math.sin(time * l.speed + l.phase) * Math.sin(time * l.speed * 0.37 + l.phase * 2.1);
      // A gentle lift on what is already painted bright. Kept low so the painting stays the painting.
      l.sprite.alpha = Math.min(0.42, l.base * 0.5 * f * level * (1 + energy * 0.3));
    }
    for (const sh of this.shafts) sh.sprite.alpha = (0.05 + 0.025 * Math.sin(time * 0.5 + sh.phase)) * Math.min(1.2, level) * (1 + energy * 0.2);
  }

  destroy() {
    this.overlay.destroy({ children: true });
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
  /** 0..1 how far the storm has come in. Scenes with a storm painting fade to it. */
  stormAmount = 0;
  flash = 0;         // 0..1 lightning relight
  warmth = 0;        // 0..1 lantern warmth from trust
  energy = 0;        // 0..1 beat energy on lights
  swell = 0;         // 0..1 a pad note lifting the whole sky for a moment
  /** A passing tint (the town re-coloring itself as each note lands). Eases back to neutral. */
  recolor = { r: 1, g: 1, b: 1 };
  still = false;     // reduced motion
  /** Fraction of the screen height the picture covers. 1 on wide screens; about half on phones,
   *  where the scene sits above the text. */
  frameH = 1;
  private frameNow = 1;
  /** Center of the screen area left clear by the UI, 0..1. The camera eases toward it. */
  clear = { x: 0.5, y: 0.5 };
  private clearNow = { x: 0.5, y: 0.5 };
  /** Camera push: a small zoom kick that springs back. */
  private kick = 0;
  /** Called just before a scene swap so a transition can capture the outgoing picture. */
  onBeforeSwap: ((from: SceneId, to: SceneId) => boolean) | null = null;

  private textures = new Map<PlateId, Texture>();
  private depths = new Map<PlateId, PlateDepth>();
  private weather = new Map<PlateId, PlateWeather>();
  /** Every character and prop texture, by sprite name. */
  readonly tex = new Map<string, Texture>();
  /** True while Restore is locked: its sigil sits dark in the floor. */
  sigilLocked = false;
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
      // Only the opening painting is waited for: the title appears as soon as it has arrived. Everything
      // else (about 10 MB of paintings, depth maps, storm pictures and characters) follows in the
      // background, while the player reads the title and watches the intro.
      await this.loadPlate('cover');
      this.glowTex = stage.atlas[0];
      stage.bg.filters = [this.filter];
      window.addEventListener('pointermove', (e) => {
        this.target.x = (e.clientX / window.innerWidth) * 2 - 1;
        this.target.y = (e.clientY / window.innerHeight) * 2 - 1;
      });
      stage.onRender((_i, time, frameMs) => this.frame(time, frameMs / 1000));
      this.ready = true;
      if (this.wanted) this.show(this.wanted, true);
      this.markReady();
      this.allLoaded = this.loadRest();
    })();
    return this.loading;
  }

  /** Resolves once the opening painting is on screen (asking before loading has begun is fine). */
  whenReady(): Promise<void> { return this.readyPromise; }
  private markReady: () => void = () => {};
  private readyPromise = new Promise<void>((resolve) => { this.markReady = resolve; });

  /** Resolves once every painting and character is loaded (shortly after the title appears). */
  allLoaded: Promise<void> = new Promise(() => {});
  private complete = false;

  /** One painting with its depth map and storm pictures. */
  private async loadPlate(id: PlateId): Promise<void> {
    if (this.textures.has(id)) return;
    const [plate, depth, stormTex, strikeTex] = await Promise.all([
      Assets.load<Texture>(PLATE_URL[id]),
      // Depth maps are optional: a plate without one simply stays flat.
      Assets.load<Texture>(PLATE_URL[id].replace('.webp', '-depth.webp')).catch(() => null),
      hasAsset('storm', id) ? Assets.load<Texture>(`/art/${id}-storm.webp`).catch(() => null) : null,
      hasAsset('lightning', id) ? Assets.load<Texture>(`/art/${id}-lightning.webp`).catch(() => null) : null,
    ]);
    const img = depth?.source.resource as CanvasImageSource | undefined;
    if (depth && img) {
      const c = document.createElement('canvas');
      c.width = DEPTH_COLS; c.height = DEPTH_ROWS;
      const g = c.getContext('2d', { willReadFrequently: true })!;
      g.drawImage(img, 0, 0, DEPTH_COLS, DEPTH_ROWS);
      const px = g.getImageData(0, 0, DEPTH_COLS, DEPTH_ROWS).data;
      const grid = new Float32Array(DEPTH_COLS * DEPTH_ROWS);
      for (let k = 0; k < grid.length; k++) grid[k] = px[k * 4] / 255;
      this.depths.set(id, { texture: depth, grid });
    }
    if (stormTex || strikeTex) this.weather.set(id, { storm: stormTex, lightning: strikeTex });
    this.textures.set(id, plate);
  }

  /** Everything else, in the order the player meets it, a few files at a time so the page stays light. */
  private async loadRest(): Promise<void> {
    const order: PlateId[] = ['station', 'grove', 'bridge', 'tower', 'bell', 'restore', 'remix', 'quiet'];
    const names = [...Object.values(MOTH_SPRITES), ...ACTOR_SPRITE_NAMES, ...Object.values(PROP_SPRITES)];
    const sprites = async (list: string[]) => {
      const got = await Promise.all(list.map((n) => Assets.load<Texture>(spriteUrl(n)).catch(() => null)));
      list.forEach((n, i) => { const t = got[i]; if (t) this.tex.set(n, t); });
    };
    try {
      await this.loadPlate('station');
      for (let k = 0; k < names.length; k += 6) await sprites(names.slice(k, k + 6));
      for (const id of order) await this.loadPlate(id);
      for (const id of Object.keys(PLATE_URL) as PlateId[]) await this.loadPlate(id);
    } catch (e) {
      console.warn('[backdrop] some art failed to load:', (e as Error).message);
    }
    this.complete = true;
    this.warm();
    // A scene asked for while its art was still on the way is shown now.
    if (this.wanted && this.current?.id !== this.wanted) this.show(this.wanted);
  }

  /** Whether a scene's painting (and, for scenes with characters, every character) is loaded. */
  private canShow(id: SceneId): boolean {
    const cfg = SCENES[id];
    return this.textures.has(cfg.plate) && (this.complete || (cfg.cast.length === 0 && !cfg.mothTrap));
  }

  /**
   * Send every picture to the graphics card ahead of time, one at a time with a pause between.
   * A picture is otherwise sent the first time it is drawn, and a new place draws several large
   * ones at once: that is a visible catch in the middle of a scene change.
   */
  private warm() {
    const system = (stage.app?.renderer as unknown as { texture?: { initSource?: (source: unknown) => void } } | undefined)?.texture;
    if (!system?.initSource) return;
    const queue: Texture[] = [...this.textures.values()];
    for (const d of this.depths.values()) queue.push(d.texture);
    for (const w of this.weather.values()) { if (w.storm) queue.push(w.storm); if (w.lightning) queue.push(w.lightning); }
    queue.push(...this.tex.values());
    const next = () => {
      const t = queue.shift();
      if (!t) return;
      try { system.initSource!(t.source); } catch { /* it will be sent when first drawn instead */ }
      window.setTimeout(next, 90);
    };
    window.setTimeout(next, 400);
  }

  show(id: SceneId, instant = false) {
    this.wanted = id;
    if (!this.ready) return;
    if (this.current?.id === id) return;
    // Its art is still arriving: it is shown the moment it lands (see loadRest).
    if (!this.canShow(id)) return;
    const cfg = SCENES[id];
    // A transition effect may take over the swap (it snapshots the old scene and reveals the new one).
    const handled = !instant && this.current && this.onBeforeSwap ? this.onBeforeSwap(this.current.id, id) : false;
    const layer = new PlateLayer(id, this.textures.get(cfg.plate)!, this.glowTex, this.tex, this.depths.get(cfg.plate) ?? null, this.weather.get(cfg.plate) ?? null);
    layer.mothTrapped = !this.flags.mothRescued;
    layer.alpha = instant || handled || !this.current ? 1 : 0;
    layer.box.alpha = layer.alpha;
    if (this.current) { if (handled) this.current.destroy(); else this.outgoing.push(this.current); }
    this.current = layer;
    stage.bg.addChild(layer.box);
    stage.fx.addChildAt(layer.overlay, Math.min(2, stage.fx.children.length));
    this.retarget(instant || handled || this.outgoing.length === 0);
    if (handled) layer.layout(stage.width, stage.height, this.pointer.x, this.pointer.y, stage.time, this.still, this.clearNow.x, this.clearNow.y, this.kick, this.frameNow);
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

  /** Screen positions of the painted lights in the current scene, brightest first. */
  lightPoints(limit = 40): { x: number; y: number }[] {
    const c = this.current;
    if (!c) return [];
    const tw = c.sprite.texture.width, th = c.sprite.texture.height;
    return c.lightSprites.slice(0, limit).map((l) => this.project(l.sprite.x / tw, l.sprite.y / th));
  }

  /** Push the scene toward a color for a moment. */
  tint(color: number, amount = 0.2) {
    const r = ((color >> 16) & 255) / 255, g = ((color >> 8) & 255) / 255, b = (color & 255) / 255;
    this.recolor = { r: 1 + (r - 0.6) * amount, g: 1 + (g - 0.6) * amount, b: 1 + (b - 0.6) * amount };
  }

  /** Scale every painted light in the current scene (lanterns waking, windows igniting). */
  setLightLevel(level: number) { if (this.current) this.current.lightLevel = level; }

  /** Plate coordinates (0..1) of the current scene to screen pixels. */
  project(nx: number, ny: number): { x: number; y: number } {
    const c = this.current;
    if (!c) return { x: stage.width * nx, y: stage.height * ny };
    return { x: c.x + nx * c.w, y: c.y + ny * c.h };
  }

  /** Where the people in the scene are on screen right now: their outline box and a circle on the face. */
  private figures: { x0: number; y0: number; x1: number; y1: number; hx: number; hy: number; hr2: number }[] = [];

  /**
   * How much of a raindrop shows at a screen point. Far and middle rain is hidden by anything
   * in the painting that stands nearer, and by people. Near rain falls in front of everything
   * but thins over a figure and never crosses a face.
   */
  rainVisibility(x: number, y: number, layer: number): number {
    const c = this.current;
    if (!c) return 1;
    const d = c.depthAt((x - c.x) / c.w, (y - c.y) / c.h);
    let seen = 1;
    if (layer === 0) seen = d < 0.22 ? 1 : d > 0.36 ? 0 : (0.36 - d) / 0.14;
    else if (layer === 1) seen = d < 0.55 ? 1 : d > 0.72 ? 0 : (0.72 - d) / 0.17;
    if (seen === 0) return 0;
    for (const f of this.figures) {
      if (x < f.x0 || x > f.x1 || y < f.y0 || y > f.y1) continue;
      if (layer < 2) return 0;
      const dx = x - f.hx, dy = y - f.hy;
      return dx * dx + dy * dy < f.hr2 ? 0 : seen * 0.5;
    }
    return seen;
  }

  /** Put an actor in the current scene into a pose for a while. */
  pose(id: ActorId, pose: string, seconds = 1.4) { this.current?.setPose(id, pose, seconds); }

  /** A named anchor of the current scene in screen pixels, or the screen center. */
  anchor(name: string): { x: number; y: number } {
    // The lantern is wherever the traveler is holding it right now.
    if (name === 'lantern') {
      const spot = this.current?.actorSpot('traveler', 'lantern');
      if (spot) return this.project(spot[0], spot[1]);
    }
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
    this.frameNow += (this.frameH - this.frameNow) * ck;
    const fh = this.frameNow;
    if (this.current) {
      const c = this.current;
      if (c.alpha < 1) { c.alpha = Math.min(1, c.alpha + dt / FADE_SECONDS); c.box.alpha = c.alpha; }
      c.layout(W, H, px, py, time, this.still, cx, cy, this.kick, fh);
      c.animateCast(time, dt, this.flags, this.still, this.sigilLocked);
      c.flicker(time, 1 + this.warmth * 0.5, this.energy);
      c.setWeather(this.stormAmount, this.flash, dt);
      this.figures.length = 0;
      for (const a of c.actors) {
        if (a.shown < 0.5 || a.spec.id === 'echo') continue;
        const b = a.sprite.getBounds();
        const pad = b.width * 0.06;
        this.figures.push({ x0: b.x + pad, y0: b.y, x1: b.x + b.width - pad, y1: b.y + b.height, hx: b.x + b.width / 2, hy: b.y + b.height * 0.17, hr2: (b.height * 0.2) ** 2 });
      }
    }
    for (let i = this.outgoing.length - 1; i >= 0; i--) {
      const o = this.outgoing[i];
      // Outgoing plates stay opaque underneath until the incoming one has fully faded in.
      if (this.current && this.current.alpha >= 1) { o.destroy(); this.outgoing.splice(i, 1); continue; }
      o.layout(W, H, px, py, time, this.still, cx, cy, 0, fh);
      o.animateCast(time, dt, this.flags, this.still, this.sigilLocked);
      o.flicker(time, 1, 0);
    }

    if (this.gradeT < 1) {
      this.gradeT = Math.min(1, this.gradeT + dt / GRADE_SECONDS);
      const t = this.gradeT * this.gradeT * (3 - 2 * this.gradeT);
      this.grade = lerpGrade(this.gradeFrom, this.gradeTo, t);
    }
    const g = this.grade;
    // A scene with its own storm painting is already dark and lit for a strike: lay much less on top.
    const painted = !!this.current?.hasStormPlate;
    const storm = 1 - this.stormDim * (painted ? 0.12 : 0.42);
    const flash = 1 + this.flash * (painted ? 0.12 : 0.45);
    const warm = this.warmth * 0.06;
    const rc = this.recolor, lift = 1 + this.swell * 0.025;
    this.filter.matrix = gradeMatrix({
      r: (g.r + warm) * (1 + this.flash * 0.05) * rc.r, g: (g.g + warm * 0.4) * rc.g, b: g.b * (1 + this.flash * 0.2) * rc.b,
      sat: g.sat * (1 - this.flash * 0.35), bright: g.bright * storm * flash * lift,
    }) as typeof this.filter.matrix;
    const back = Math.min(1, dt * 1.4);
    rc.r += (1 - rc.r) * back; rc.g += (1 - rc.g) * back; rc.b += (1 - rc.b) * back;
    this.swell *= Math.max(0, 1 - dt * 1.3);
    this.energy *= Math.max(0, 1 - dt * 3.5);
    this.kick *= Math.max(0, 1 - dt * 4.2);
  }
}

export const backdrop = new Backdrop();

// These modules hold live singletons (GPU objects, audio nodes). A hot swap would leave two
// copies running, so in development an edit reloads the page instead.
if (import.meta.hot) import.meta.hot.accept(() => window.location.reload());
