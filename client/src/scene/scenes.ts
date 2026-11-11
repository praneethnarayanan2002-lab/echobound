import type { Mood } from '../shared/music';
import type { NodeId } from '../state/types';
import generatedActors from './actors.generated.json';

/**
 * Data-driven scenes. Everything a scene shows is described here so it can be tuned
 * without touching engine code: which painted plate, where the camera looks, how it is
 * graded, who stands in it, and the named anchor points that effects and audio-reactive
 * visuals attach to. All coordinates are 0..1 within the plate image.
 */

export type PlateId = 'cover' | 'station' | 'grove' | 'bridge' | 'tower' | 'bell' | 'restore' | 'remix' | 'quiet';
export type SceneId = 'title' | 'titleTall' | 'setup' | 'journey' | NodeId;
export type ForegroundKind = 'none' | 'leaves' | 'boughs';
export type ActorId = 'traveler' | 'conductor' | 'keeper' | 'wick' | 'maren' | 'echo' | 'pim' | 'tock';

export interface Grade {
  /** Per-channel gain */
  r: number; g: number; b: number;
  /** 1 = unchanged, 0 = greyscale */
  sat: number;
  /** Overall brightness multiplier */
  bright: number;
}

/** Always-running ambience, tuned per scene. Counts are steady-state; rates are per second. */
export interface Ambient {
  fireflies: number;
  glyphs: number;
  embers: number;
  motes: number;
  stars: number;
  /** Sky rectangle in plate coordinates [x0, y0, x1, y1] for stars and shooting stars */
  sky: [number, number, number, number] | null;
  shooting: boolean;
  /** Aurora brightness before resonance is added */
  aurora: number;
}

/** A volumetric light shaft in plate coordinates: [x, y, angleDegrees, length, width] (length/width as fractions of plate height). */
export type Shaft = [number, number, number, number, number];

type Rect = [number, number, number, number];

/** How the storm shows in a scene. One intensity value drives everything; this says where. */
export interface StormScene {
  /** 0..1 storm strength for this scene (master prompt section 6) */
  intensity: number;
  /** 'open' rain falls through the whole scene; 'glass' streams down windows inside `region`; 'none' is dry */
  rain: 'open' | 'glass' | 'none';
  /** Plate rectangle the rain is confined to (windows, open arches). Omit for the whole screen. */
  region?: Rect;
  /** Plate rectangle of sky where lightning appears */
  bolts: Rect | null;
  /** Wet surfaces that ripple and glisten: plate rectangles */
  wet: Rect[];
  /** 0..1 how much of the upper screen the cloud layer covers */
  cloud: number;
  /** Fog banks roll through when the storm is light */
  fog: boolean;
}

/** A character sprite standing in the scene. x, y is where the feet are; h is height as a fraction of plate height. */
export interface Actor {
  id: ActorId;
  x: number; y: number; h: number;
  /** Mirror the sprite so it faces right */
  flip?: boolean;
  /** Only present when this story flag is true. Default: always. */
  when?: 'keeperJoined';
  /** The pose this actor holds in this scene when nothing else is asked of it. */
  pose?: string;
  /** A background figure: it gives the scene life but defines no effect anchors. */
  extra?: boolean;
  /** Opacity, for figures made of light. Default 1. */
  alpha?: number;
}

export interface SceneConfig {
  plate: PlateId;
  /** Point of the plate kept nearest the center of the clear screen area */
  focus: [number, number];
  /** 1 = cover fit */
  zoom: number;
  blur: number;
  grade: Grade;
  /** Strength of the live glow laid over painted lanterns and windows */
  glow: number;
  /** Dark cloud that buries the painted title lettering on the cover plate */
  hideTitle: boolean;
  foreground: ForegroundKind;
  /** Where the story panel sits on wide screens. The camera keeps the subject clear of it. */
  panel: 'left' | 'bottom';
  anchors: Record<string, [number, number]>;
  ambient: Ambient;
  shafts: Shaft[];
  cast: Actor[];
  /** Where the lantern moth is caught, in the one scene where it can be rescued. */
  mothTrap?: [number, number];
  storm: StormScene;
}

const NEUTRAL: Grade = { r: 1, g: 1, b: 1, sat: 1, bright: 1 };
export const PLATE_ASPECT = 1672 / 941;

type Pt = [number, number];
const GEN = generatedActors as unknown as Record<string, { aspect: number; anchor: Pt }>;

/**
 * Character art. Variants of one character share a canvas, so a pose is just another
 * texture on the same sprite. `points` are named spots on each pose (the lantern, a hand),
 * as fractions of the sprite; effects attach to them and follow when the pose changes.
 */
export const ACTOR_ART: Record<ActorId, { base: string; poses: Record<string, string>; points: Record<string, Record<string, Pt>> }> = {
  traveler: {
    base: 'char_traveler', poses: { playing: 'char_traveler_playing', listening: 'char_traveler_listening', tapping: 'char_traveler_tapping' },
    points: {
      base: { lantern: [0.137, 0.545], head: [0.36, 0.14], heart: [0.4, 0.42] },
      playing: { lantern: [0.17, 0.13], head: [0.42, 0.13], heart: [0.42, 0.42] },
      listening: { lantern: [0.14, 0.63], head: [0.4, 0.13], heart: [0.4, 0.42] },
      tapping: { lantern: [0.128, 0.525], head: [0.3, 0.14], heart: [0.36, 0.42] },
    },
  },
  conductor: { base: 'char_conductor', poses: { giving: 'char_conductor_giving' }, points: { base: { hand: [0.1, 0.32], heart: [0.5, 0.42] }, giving: { hand: [0.09, 0.31], heart: [0.5, 0.42] } } },
  keeper: {
    base: 'char_keeper', poses: { walking: 'char_keeper_walking', offering: 'char_keeper_offering' },
    points: { base: { hand: [0.29, 0.2], heart: [0.46, 0.4] }, walking: { hand: [0.3, 0.31], heart: [0.5, 0.42] }, offering: { hand: [0.33, 0.275], heart: [0.46, 0.4] } },
  },
  wick: { base: 'char_wick', poses: {}, points: { base: { heart: [0.5, 0.42] } } },
  maren: { base: 'char_maren', poses: {}, points: { base: { heart: [0.5, 0.42] } } },
  echo: { base: 'char_echo', poses: {}, points: { base: { heart: [0.45, 0.4], hand: [0.2, 0.62] } } },
  pim: { base: 'char_pim', poses: {}, points: { base: { heart: [0.5, 0.42] } } },
  tock: { base: 'char_tock', poses: {}, points: { base: { heart: [0.5, 0.5] } } },
};

/** Every character texture the game loads, by sprite name. */
export const ACTOR_SPRITE_NAMES: string[] = Object.values(ACTOR_ART).flatMap((a) => [a.base, ...Object.values(a.poses)]);
export const spriteUrl = (name: string) => `/art/${name}.webp`;
export const spriteShape = (name: string) => GEN[name] ?? { aspect: 0.75, anchor: [0.5, 1] as Pt };
export const MOTH_SPRITES = { glide: 'char_moth', up: 'char_moth_up', down: 'char_moth_down', trapped: 'char_moth_trapped' } as const;
export const PROP_SPRITES = {
  crystal: 'prop_crystal', sigilRestore: 'prop_sigil_restore', sigilRemix: 'prop_sigil_remix', sigilQuiet: 'prop_sigil_quiet',
  cloud1: 'prop_cloud1', cloud2: 'prop_cloud2', cloud3: 'prop_cloud3', cloud4: 'prop_cloud4',
} as const;

/** Plate position of a named point on an actor in a given pose (accounts for scale and mirroring). */
export function actorPoint(a: Actor, point: string, pose?: string): Pt {
  const art = ACTOR_ART[a.id];
  const which = pose && art.points[pose] ? pose : a.pose && art.points[a.pose] ? a.pose : 'base';
  const shape = spriteShape(which === 'base' ? art.base : art.poses[which] ?? art.base);
  const p = art.points[which][point] ?? art.points.base[point] ?? shape.anchor;
  const w = (a.h * shape.aspect) / PLATE_ASPECT;
  const dx = (p[0] - shape.anchor[0]) * w * (a.flip ? -1 : 1);
  return [a.x + dx, a.y + (p[1] - shape.anchor[1]) * a.h];
}

/** Mood re-grades the whole scene: calm teal/blue, mysterious indigo/violet, brave amber/coral, hopeful gold/rose. */
export const MOOD_GRADE: Record<Mood, Grade> = {
  calm: { r: 0.86, g: 1.0, b: 1.07, sat: 0.94, bright: 0.98 },
  mysterious: { r: 0.93, g: 0.88, b: 1.12, sat: 1.0, bright: 0.94 },
  brave: { r: 1.12, g: 0.98, b: 0.86, sat: 1.1, bright: 1.0 },
  hopeful: { r: 1.09, g: 1.02, b: 0.94, sat: 1.08, bright: 1.05 },
};

const COVER_ANCHORS: Record<string, [number, number]> = {
  bell: [0.81, 0.159], lantern: [0.362, 0.595], moth: [0.215, 0.465], sun: [0.475, 0.595],
  note0: [0.425, 0.547], note1: [0.502, 0.48], note2: [0.608, 0.398], note3: [0.683, 0.333],
  titleLeft: [0.07, 0.2], titleRight: [0.64, 0.2], tower: [0.8, 0.3], water: [0.6, 0.9], horizon: [0.5, 0.62], town: [0.8, 0.45],
};
const NO_AMBIENT: Ambient = { fireflies: 0, glyphs: 0, embers: 0, motes: 0, stars: 0, sky: null, shooting: false, aurora: 0 };

const DRY: StormScene = { intensity: 0, rain: 'none', bolts: null, wet: [], cloud: 0, fog: false };

type Draft = Omit<SceneConfig, 'blur' | 'zoom' | 'grade' | 'glow' | 'hideTitle' | 'panel' | 'shafts' | 'cast' | 'foreground' | 'storm'> & Partial<SceneConfig>;

/** Fill defaults and derive the anchors that come from where the characters stand. */
function scene(d: Draft): SceneConfig {
  const cfg: SceneConfig = { zoom: 1, blur: 0, grade: NEUTRAL, glow: 1, hideTitle: false, foreground: 'leaves', panel: 'left', shafts: [], cast: [], storm: DRY, ...d };
  const anchors = { ...cfg.anchors };
  for (const a of cfg.cast) {
    if (a.extra) { anchors[a.id] = actorPoint(a, 'heart'); continue; }
    if (a.id === 'traveler') {
      anchors.lantern = actorPoint(a, 'lantern');
      anchors.traveler = actorPoint(a, 'heart');
      anchors.action = [a.x, a.y];
    } else if (!a.when) {
      anchors.npc = actorPoint(a, 'hand');
      anchors.npcHeart = actorPoint(a, 'heart');
    } else {
      anchors.companion = actorPoint(a, 'hand');
    }
  }
  return { ...cfg, anchors };
}

export const SCENES: Record<SceneId, SceneConfig> = {
  title: scene({
    storm: { intensity: 0.12, rain: 'none', bolts: [0.62, 0.02, 1, 0.14], wet: [[0.3, 0.84, 0.95, 0.98]], cloud: 0.55, fog: true },
    plate: 'cover', focus: [0.5, 0.45], panel: 'bottom', anchors: COVER_ANCHORS,
    ambient: { fireflies: 26, glyphs: 0.3, embers: 1, motes: 18, stars: 46, sky: [0, 0, 1, 0.34], shooting: true, aurora: 0.1 },
  }),
  // Narrow screens cannot show the painted lettering, so the camera looks at the bell tower instead.
  titleTall: scene({
    storm: { intensity: 0.12, rain: 'none', bolts: [0.62, 0.02, 1, 0.14], wet: [], cloud: 0.55, fog: true },
    plate: 'cover', focus: [0.8, 0.45], panel: 'bottom', anchors: COVER_ANCHORS,
    ambient: { fireflies: 20, glyphs: 0.3, embers: 1, motes: 14, stars: 30, sky: [0.5, 0, 1, 0.2], shooting: true, aurora: 0.1 },
  }),
  setup: scene({
    plate: 'station', focus: [0.5, 0.45], zoom: 1.05, blur: 7, grade: { r: 0.66, g: 0.64, b: 0.82, sat: 0.9, bright: 0.74 }, glow: 0.6,
    foreground: 'none', panel: 'bottom', anchors: { lantern: [0.5, 0.8] },
    ambient: { fireflies: 16, glyphs: 0, embers: 0, motes: 22, stars: 0, sky: null, shooting: false, aurora: 0 },
  }),
  journey: scene({
    plate: 'quiet', focus: [0.5, 0.5], zoom: 1.05, blur: 9, grade: { r: 0.72, g: 0.68, b: 0.8, sat: 0.9, bright: 0.62 }, glow: 0.5,
    foreground: 'none', panel: 'bottom', anchors: { lantern: [0.5, 0.8] },
    ambient: { ...NO_AMBIENT, fireflies: 12, glyphs: 0.2, motes: 18 },
  }),

  S0: scene({
    storm: { intensity: 0.15, rain: 'open', bolts: [0.5, 0, 1, 0.2], wet: [[0.3, 0.66, 0.76, 0.98]], cloud: 0.7, fog: true },
    plate: 'station', focus: [0.58, 0.5],
    cast: [{ id: 'conductor', x: 0.455, y: 0.86, h: 0.4, flip: true }, { id: 'traveler', x: 0.63, y: 0.92, h: 0.38 }],
    anchors: {
      bell: [0.49, 0.21], sun: [0.69, 0.285], town: [0.9, 0.22], tracks: [0.82, 0.8], steam: [0.36, 0.72], horizon: [0.7, 0.425],
      lamp0: [0.567, 0.3], lamp1: [0.265, 0.24], lamp2: [0.415, 0.345], lamp3: [0.618, 0.41],
    },
    ambient: { fireflies: 10, glyphs: 0.22, embers: 1.6, motes: 24, stars: 26, sky: [0.45, 0, 1, 0.26], shooting: true, aurora: 0 },
    shafts: [[0.3, 0.36, 58, 0.62, 0.2], [0.36, 0.4, 52, 0.5, 0.14]],
  }),
  S1: scene({
    storm: { intensity: 0.35, rain: 'open', bolts: [0.45, 0, 0.8, 0.14], wet: [[0.4, 0.62, 0.98, 0.98], [0.62, 0.46, 0.92, 0.6]], cloud: 0.6, fog: true },
    plate: 'grove', focus: [0.74, 0.5],
    cast: [{ id: 'wick', x: 0.475, y: 0.665, h: 0.2, extra: true }, { id: 'traveler', x: 0.6, y: 0.875, h: 0.37, flip: true }],
    mothTrap: [0.832, 0.765],
    anchors: {
      moth: [0.832, 0.765], npc: [0.832, 0.765], bright: [0.585, 0.48], lowLantern: [0.865, 0.52],
      arch: [0.268, 0.27], bridge0: [0.525, 0.35], bridge1: [0.565, 0.31], bridge2: [0.675, 0.26], bridge3: [0.82, 0.265], bridge4: [0.905, 0.34],
      post0: [0.445, 0.465], canopy: [0.55, 0.08], horizon: [0.7, 0.5], town: [0.72, 0.12],
    },
    ambient: { fireflies: 44, glyphs: 0.28, embers: 1, motes: 26, stars: 8, sky: [0.45, 0, 0.75, 0.12], shooting: false, aurora: 0 },
  }),
  S2: scene({
    storm: { intensity: 0.75, rain: 'open', bolts: [0.25, 0, 0.98, 0.26], wet: [[0.3, 0.5, 0.74, 0.86], [0.72, 0.5, 1, 0.98], [0.2, 0.84, 0.7, 0.98]], cloud: 1, fog: false },
    plate: 'bridge', focus: [0.6, 0.5],
    cast: [
      { id: 'echo', x: 0.845, y: 0.47, h: 0.17, extra: true, alpha: 0.5 }, { id: 'maren', x: 0.6, y: 0.61, h: 0.16, extra: true },
      { id: 'traveler', x: 0.45, y: 0.865, h: 0.38, flip: true },
    ],
    anchors: {
      npc: [0.845, 0.36], farBank: [0.845, 0.36], gorge: [0.6, 0.22], water: [0.88, 0.72], horizon: [0.6, 0.445], town: [0.62, 0.12],
      plank0: [0.47, 0.775], plank1: [0.5, 0.69], plank2: [0.535, 0.62], plank3: [0.57, 0.565], plank4: [0.61, 0.52], plank5: [0.65, 0.49], plank6: [0.69, 0.47],
      lamp0: [0.445, 0.31], lamp1: [0.56, 0.345], lamp2: [0.685, 0.27], lamp3: [0.76, 0.345],
      fall0: [0.355, 0.36], fall1: [0.57, 0.28], fall2: [0.665, 0.22], fall3: [0.82, 0.18],
    },
    ambient: { fireflies: 6, glyphs: 0.22, embers: 1, motes: 10, stars: 12, sky: [0.3, 0, 0.6, 0.1], shooting: false, aurora: 0 },
  }),
  S3: scene({
    storm: { intensity: 0.55, rain: 'glass', region: [0.03, 0.02, 0.47, 0.66], bolts: [0.06, 0.04, 0.44, 0.3], wet: [[0.1, 0.72, 0.6, 0.98]], cloud: 0, fog: false },
    plate: 'tower', focus: [0.6, 0.5],
    cast: [
      { id: 'tock', x: 0.905, y: 0.272, h: 0.085, extra: true }, { id: 'pim', x: 0.588, y: 0.515, h: 0.14, extra: true },
      { id: 'keeper', x: 0.655, y: 0.745, h: 0.33 }, { id: 'traveler', x: 0.47, y: 0.9, h: 0.38, flip: true },
    ],
    anchors: {
      crystal: [0.795, 0.485], cradle: [0.795, 0.51], door: [0.71, 0.26], glass: [0.26, 0.34], bell: [0.855, 0.13],
      candle: [0.697, 0.475], dais: [0.705, 0.705], stair: [0.58, 0.45],
    },
    ambient: { fireflies: 6, glyphs: 0.26, embers: 2, motes: 28, stars: 8, sky: [0.1, 0.04, 0.45, 0.2], shooting: false, aurora: 0 },
    shafts: [[0.71, 0.2, 10, 0.7, 0.3], [0.26, 0.12, -22, 0.75, 0.22]],
  }),
  S4: scene({
    storm: { intensity: 1, rain: 'open', region: [0.27, 0.04, 1, 0.66], bolts: [0.3, 0.1, 0.56, 0.3], wet: [[0.3, 0.7, 1, 0.98]], cloud: 0, fog: false },
    plate: 'bell', focus: [0.62, 0.5], grade: { r: 0.86, g: 0.86, b: 0.96, sat: 0.84, bright: 0.92 }, glow: 0.6,
    cast: [{ id: 'keeper', x: 0.415, y: 0.9, h: 0.33, flip: true, when: 'keeperJoined', pose: 'walking' }, { id: 'traveler', x: 0.52, y: 0.93, h: 0.33, flip: true }],
    anchors: {
      bell: [0.705, 0.37], clapper: [0.705, 0.51], orb: [0.67, 0.585], sigil: [0.64, 0.75],
      sigilRestore: [0.665, 0.82], sigilRemix: [0.79, 0.905], sigilQuiet: [0.915, 0.82], crystal: [0.59, 0.7],
    },
    ambient: { fireflies: 0, glyphs: 0.4, embers: 0, motes: 22, stars: 0, sky: null, shooting: false, aurora: 0.05 },
    shafts: [[0.705, 0.5, 0, 0.5, 0.34]],
  }),

  E_RESTORE: scene({
    storm: { intensity: 0.06, rain: 'none', bolts: null, wet: [[0.2, 0.78, 1, 0.98]], cloud: 0, fog: false },
    plate: 'restore', focus: [0.62, 0.5], glow: 1.5,
    cast: [{ id: 'keeper', x: 0.43, y: 0.9, h: 0.34, flip: true, when: 'keeperJoined', pose: 'walking' }, { id: 'traveler', x: 0.535, y: 0.93, h: 0.34, flip: true }],
    anchors: { bell: [0.673, 0.27], clapper: [0.673, 0.355], sun: [0.648, 0.51], town: [0.8, 0.47], horizon: [0.65, 0.57], orb: [0.705, 0.71], floor: [0.66, 0.82], crystal: [0.705, 0.71] },
    ambient: { fireflies: 22, glyphs: 1.3, embers: 2, motes: 16, stars: 30, sky: [0.45, 0.1, 0.9, 0.3], shooting: true, aurora: 0.8 },
    shafts: [[0.673, 0.36, 0, 0.6, 0.4]],
  }),
  E_REMIX: scene({
    storm: { intensity: 0.3, rain: 'open', region: [0.22, 0.04, 1, 0.62], bolts: null, wet: [[0.2, 0.68, 1, 0.98]], cloud: 0, fog: false },
    plate: 'remix', focus: [0.62, 0.5], glow: 1.3,
    cast: [{ id: 'keeper', x: 0.41, y: 0.9, h: 0.34, flip: true, when: 'keeperJoined', pose: 'walking' }, { id: 'traveler', x: 0.52, y: 0.93, h: 0.34, flip: true }],
    anchors: { bell: [0.275, 0.25], orb: [0.693, 0.565], sun: [0.54, 0.255], town: [0.9, 0.2], horizon: [0.6, 0.5], sky: [0.62, 0.12], floor: [0.69, 0.74], arch: [0.69, 0.22], crystal: [0.693, 0.565] },
    ambient: { fireflies: 14, glyphs: 1.6, embers: 1, motes: 16, stars: 20, sky: [0.42, 0.08, 0.95, 0.24], shooting: true, aurora: 0.7 },
  }),
  E_QUIET: scene({
    storm: { intensity: 0.03, rain: 'open', bolts: null, wet: [[0.1, 0.8, 1, 0.98]], cloud: 0, fog: true },
    plate: 'quiet', focus: [0.6, 0.5], glow: 0.5,
    cast: [{ id: 'keeper', x: 0.45, y: 0.9, h: 0.35, flip: true, when: 'keeperJoined', pose: 'walking' }, { id: 'traveler', x: 0.56, y: 0.93, h: 0.35, flip: true }],
    anchors: { bell: [0.905, 0.3], sun: [0.47, 0.415], town: [0.7, 0.33], horizon: [0.55, 0.565], floor: [0.6, 0.86], crystal: [0.33, 0.6], sill: [0.33, 0.6] },
    ambient: { fireflies: 8, glyphs: 0.12, embers: 0, motes: 44, stars: 0, sky: null, shooting: false, aurora: 0.08 },
    shafts: [[0.47, 0.42, 14, 0.6, 0.3]],
  }),
};

export const PLATE_URL: Record<PlateId, string> = {
  cover: '/art/cover.webp', station: '/art/station.webp', grove: '/art/grove.webp', bridge: '/art/bridge.webp', tower: '/art/tower.webp',
  bell: '/art/bell.webp', restore: '/art/restore.webp', remix: '/art/remix.webp', quiet: '/art/quiet.webp',
};
