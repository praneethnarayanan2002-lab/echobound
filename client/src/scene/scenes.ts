import type { Mood } from '../shared/music';
import type { NodeId } from '../state/types';

/**
 * Data-driven scenes. Everything a scene shows is described here so it can be tuned
 * without touching engine code: which painted plate, where the camera looks, how it is
 * graded, and the named anchor points that effects and audio-reactive visuals attach to.
 * All coordinates are 0..1 within the plate image.
 */

export type PlateId = 'cover' | 'station' | 'grove_back' | 'bridge' | 'tower' | 'bell';
export type SceneId = 'title' | 'titleTall' | 'setup' | 'journey' | NodeId;
export type ForegroundKind = 'none' | 'leaves' | 'station' | 'grove' | 'bridge' | 'tower' | 'bell' | 'town';

export interface Grade {
  /** Per-channel gain */
  r: number; g: number; b: number;
  /** 1 = unchanged, 0 = greyscale */
  sat: number;
  /** Overall brightness multiplier */
  bright: number;
}

export interface SceneConfig {
  plate: PlateId;
  /** Point of the plate kept nearest the screen center */
  focus: [number, number];
  /** 1 = cover fit */
  zoom: number;
  blur: number;
  grade: Grade;
  /** Strength of the live glow laid over painted lanterns and windows */
  glow: number;
  /** Dark gradient that buries the painted title lettering on the cover plate */
  hideTitle: boolean;
  foreground: ForegroundKind;
  /** Where the story panel sits on wide screens. The camera keeps the subject clear of it. */
  panel: 'left' | 'bottom';
  anchors: Record<string, [number, number]>;
}

const NEUTRAL: Grade = { r: 1, g: 1, b: 1, sat: 1, bright: 1 };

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
  titleLeft: [0.07, 0.2], titleRight: [0.64, 0.2], tower: [0.8, 0.3], water: [0.6, 0.9],
};

export const SCENES: Record<SceneId, SceneConfig> = {
  title: {
    plate: 'cover', focus: [0.44, 0.45], zoom: 1, blur: 0, grade: NEUTRAL, glow: 1, hideTitle: false,
    foreground: 'leaves', panel: 'bottom', anchors: COVER_ANCHORS,
  },
  // Narrow screens cannot show the painted lettering, so the camera looks at the bell tower instead.
  titleTall: {
    plate: 'cover', focus: [0.8, 0.45], zoom: 1, blur: 0, grade: NEUTRAL, glow: 1, hideTitle: true,
    foreground: 'leaves', panel: 'bottom', anchors: COVER_ANCHORS,
  },
  setup: {
    plate: 'station', focus: [0.5, 0.45], zoom: 1.05, blur: 7, grade: { r: 0.62, g: 0.6, b: 0.78, sat: 0.9, bright: 0.72 }, glow: 0.6,
    hideTitle: false, foreground: 'none', panel: 'bottom', anchors: { lantern: [0.5, 0.74], orb0: [0.25, 0.4], orb1: [0.5, 0.4], orb2: [0.75, 0.4] },
  },
  journey: {
    plate: 'cover', focus: [0.75, 0.5], zoom: 1.2, blur: 9, grade: { r: 0.8, g: 0.74, b: 0.8, sat: 0.85, bright: 0.6 }, glow: 0.5,
    hideTitle: true, foreground: 'none', panel: 'bottom', anchors: COVER_ANCHORS,
  },
  S0: {
    plate: 'station', focus: [0.5, 0.5], zoom: 1, blur: 0, grade: NEUTRAL, glow: 1, hideTitle: false, foreground: 'station', panel: 'left',
    anchors: {
      lantern: [0.53, 0.807], moth: [0.427, 0.538], bell: [0.395, 0.2], sun: [0.66, 0.392], tracks: [0.78, 0.86],
      lamp0: [0.311, 0.434], lamp1: [0.577, 0.482], lamp2: [0.604, 0.585], deadLamp: [0.549, 0.345],
      action: [0.48, 0.62], npc: [0.34, 0.55], town: [0.93, 0.3], steam: [0.9, 0.78],
    },
  },
  S1: {
    plate: 'grove_back', focus: [0.5, 0.45], zoom: 1, blur: 0, grade: { r: 0.72, g: 0.9, b: 0.98, sat: 1.1, bright: 0.8 }, glow: 0.4,
    hideTitle: false, foreground: 'grove', panel: 'left',
    anchors: { lantern: [0.5, 0.74], moth: [0.5, 0.42], web: [0.5, 0.42], bright: [0.8, 0.36], action: [0.56, 0.6], npc: [0.5, 0.42] },
  },
  S2: {
    plate: 'bridge', focus: [0.5, 0.5], zoom: 1, blur: 0, grade: NEUTRAL, glow: 1, hideTitle: false, foreground: 'bridge', panel: 'left',
    anchors: {
      lantern: [0.538, 0.519], moth: [0.404, 0.376], deckLeft: [0.04, 0.69], deckMid: [0.5, 0.585], deckRight: [0.96, 0.69],
      farBank: [0.9, 0.5], gorge: [0.5, 0.3], water: [0.5, 0.88], action: [0.5, 0.56], npc: [0.9, 0.48],
      fall0: [0.26, 0.3], fall1: [0.49, 0.36], fall2: [0.6, 0.25], fall3: [0.77, 0.25],
    },
  },
  S3: {
    plate: 'tower', focus: [0.52, 0.5], zoom: 1, blur: 0, grade: NEUTRAL, glow: 1, hideTitle: false, foreground: 'tower', panel: 'left',
    anchors: {
      lantern: [0.608, 0.789], moth: [0.508, 0.516], keeper: [0.655, 0.5], keeperLantern: [0.6, 0.46], crystal: [0.8, 0.615],
      candle: [0.729, 0.613], door: [0.61, 0.4], glass: [0.18, 0.4], bell: [0.82, 0.2], action: [0.6, 0.62], npc: [0.655, 0.5],
    },
  },
  S4: {
    plate: 'bell', focus: [0.5, 0.48], zoom: 1, blur: 0, grade: { r: 0.72, g: 0.72, b: 0.86, sat: 0.72, bright: 0.66 }, glow: 0.5,
    hideTitle: false, foreground: 'bell', panel: 'bottom',
    anchors: {
      bell: [0.493, 0.2], clapper: [0.493, 0.34], orb: [0.493, 0.777], lantern: [0.493, 0.86], moth: [0.4, 0.6],
      sigilRestore: [0.16, 0.86], sigilRemix: [0.493, 0.93], sigilQuiet: [0.83, 0.86], action: [0.493, 0.7], npc: [0.6, 0.72],
    },
  },
  E_RESTORE: {
    plate: 'cover', focus: [0.72, 0.4], zoom: 1.1, blur: 0, grade: { r: 1.1, g: 1.02, b: 0.9, sat: 1.12, bright: 1.08 }, glow: 1.6,
    hideTitle: true, foreground: 'town', panel: 'left', anchors: COVER_ANCHORS,
  },
  E_REMIX: {
    plate: 'cover', focus: [0.72, 0.4], zoom: 1.1, blur: 0, grade: { r: 0.92, g: 1.1, b: 1.04, sat: 1.25, bright: 1.02 }, glow: 1.3,
    hideTitle: true, foreground: 'town', panel: 'left', anchors: COVER_ANCHORS,
  },
  E_QUIET: {
    plate: 'cover', focus: [0.72, 0.4], zoom: 1.1, blur: 0, grade: { r: 1.06, g: 1.02, b: 1.06, sat: 0.5, bright: 1.16 }, glow: 0.45,
    hideTitle: true, foreground: 'town', panel: 'left', anchors: COVER_ANCHORS,
  },
};

export const PLATE_URL: Record<PlateId, string> = {
  cover: '/art/cover.webp', station: '/art/station.webp', grove_back: '/art/grove_back.webp',
  bridge: '/art/bridge.webp', tower: '/art/tower.webp', bell: '/art/bell.webp',
};
