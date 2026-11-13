import { create } from 'zustand';
import { audio } from '../audio/engine';
import { soundtrack } from '../audio/soundtrack';
import { buildPlan, type ArrangementId } from '../audio/plans';
import type { InstrumentId, Mood, MotifId } from '../shared/music';
import { api, ApiFailure, newRequestId } from './api';
import { gameEvents } from './events';
import type { ChoiceView, JourneyView, NodeId, RunView, SongLine, SongView, Stair } from './types';

export type Screen = 'title' | 'intro' | 'setup' | 'story' | 'journey';

/** A few seconds of film played across a scene change. */
export interface MontageCue { src: string; start: number; end: number; caption: string; onCovered: () => void }

/** Which film plays between which two places. */
const MONTAGES: Record<string, Omit<MontageCue, 'onCovered'>> = {
  'S0>S1': { src: '/video/clip-descent.mp4', start: 0, end: 4.2, caption: 'Down from the station, toward the grove' },
  'S2>S3': { src: '/video/clip-crossing.mp4', start: 0, end: 5.5, caption: 'Across the glass, to the tower door' },
};
/** Where the player is inside a place: arriving, talking, remembering, or at the choice. */
export type Beat = 'arrive' | 'talk' | 'memory' | 'choose';
/** A line just added to the song, shown and sung once before the journey moves on. */
export interface CeremonyCue {
  song: SongView; line: SongLine; motifId: MotifId;
  /** Footage of the journey to play behind the line, when this journey has some. */
  film: Omit<MontageCue, 'onCovered'> | null;
  /** Called once the film covers the screen, so the scene can change behind it. */
  onCovered: () => void;
  onDone: () => void;
}
/** The low point on the stair. `onCovered` fires once the screen is dark, so the scene can change behind it. */
export interface StairCue { stair: Stair; motifId: MotifId; onCovered: () => void }
/** A finished song and where it was finished, ready to be performed. */
export interface SongCue { input: SongView; motifId: MotifId; endingId: NodeId }
/** How long the painted finale holds the screen before the song takes over. */
const SONG_DELAY_MS = 4400;
export type Quality = 'auto' | 'high' | 'medium' | 'low';

export interface Settings {
  master: number;
  music: number;
  weather: number;
  sfx: number;
  /** How loud the singing is, apart from everything else. */
  voice: number;
  muted: boolean;
  reducedMotion: boolean;
  reduceFlashes: boolean;
  quality: Quality;
  /** Who sings the song: the recorded vocal clips, or the built-in synthesized singer. */
  songVoice: 'recorded' | 'synth';
}

const SETTINGS_KEY = 'echobound.settings';
const RUN_KEY = 'echobound.runId';

const prefersReducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function loadSettings(): Settings {
  const base: Settings = { master: 0.8, music: 0.9, weather: 0.8, sfx: 0.8, voice: 1, muted: false, reducedMotion: prefersReducedMotion(), reduceFlashes: false, quality: 'auto', songVoice: 'recorded' };
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) return { ...base, ...(JSON.parse(raw) as Partial<Settings>) };
  } catch { /* storage unavailable: defaults are fine */ }
  return base;
}

function saveLocal(key: string, value: string | null) {
  try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* ignore */ }
}

/** How long the world shows a choice's consequence before the scene changes. The bridge
 *  choices play out over several beats; an ending choice hands over to its finale quickly. */
const CONSEQUENCE_MS = 2100;
const CONSEQUENCE_BY_CHOICE: Record<string, number> = { steady_pulse: 4300, answer_echo: 4300, restore: 1700, remix: 1700, quiet: 1500 };

const FALLBACK_ARRANGEMENT: Record<NodeId, ArrangementId> = {
  S0: 'solo_bell', S1: 'bell_pad', S2: 'bell_pad', S3: 'full', S4: 'full',
  E_RESTORE: 'finale', E_REMIX: 'remix', E_QUIET: 'quiet',
};

/** Send the view's plan to the engine. An invalid plan is replaced by the client's prepared one. */
function playMusicFor(view: RunView) {
  const fallback = buildPlan(view.state.motifId, view.state.mood, FALLBACK_ARRANGEMENT[view.state.currentNode]);
  const res = audio.playPlan(view.music, fallback);
  if (res.usedFallback) console.warn('[music] server plan rejected, prepared plan used:', res.errors);
  // The orchestral soundtrack runs under every place; it starts with the journey and keeps going.
  void soundtrack.start();
}

interface GameStore {
  screen: Screen;
  booted: boolean;
  soundMode: 'sound' | 'quiet' | null;
  view: RunView | null;
  /** Scores as shown in the HUD. They update the moment a choice lands, a beat before the scene changes. */
  hud: { trust: number; resonance: number };
  /** A saved run found at boot; offered as "Continue" on the title screen. */
  savedRun: RunView | null;
  journey: JourneyView | null;
  montage: MontageCue | null;
  pending: boolean;
  starting: boolean;
  error: string | null;
  feedback: string | null;
  paused: boolean;
  /** The browser would not restart sound on its own after the tab came back. */
  needsResume: boolean;
  journalOpen: boolean;
  /** Which beat of the current place is showing. */
  beat: Beat;
  setBeat: (b: Beat) => void;
  ceremony: CeremonyCue | null;
  stair: StairCue | null;
  clearStair: () => void;
  /** The song being performed right now, or null. */
  song: SongCue | null;
  /** True from the moment an ending is reached until its song has played (or been skipped). */
  songPending: boolean;
  settings: Settings;

  boot: () => Promise<void>;
  finishIntro: () => void;
  /** Play the opening film again from the title screen; it returns there when it ends. */
  watchIntro: () => void;
  introReturn: 'setup' | 'title';
  clearMontage: () => void;
  begin: (mode: 'sound' | 'quiet', resume: boolean) => Promise<void>;
  startRun: (motifId: MotifId, motifName: string, mood: Mood, instrument: InstrumentId) => Promise<void>;
  choose: (choice: ChoiceView, at?: { x: number; y: number } | null) => Promise<void>;
  setPreference: (prefs: { mood?: Mood; preferredInstrument?: InstrumentId }) => Promise<void>;
  openJourney: () => Promise<void>;
  /** Perform the finished song: from the ending scene, or again from the journey card. */
  openSong: () => void;
  closeSong: () => void;
  replay: () => void;
  setPaused: (p: boolean) => void;
  setJournalOpen: (o: boolean) => void;
  setSetting: <K extends keyof Settings>(key: K, value: Settings[K]) => void;
  clearError: () => void;
  setNeedsResume: (v: boolean) => void;
}

function applyAudioSettings(s: Settings) {
  audio.setVolume('master', s.master);
  audio.setVolume('music', s.music);
  audio.setVolume('weather', s.weather);
  audio.setVolume('sfx', s.sfx);
  audio.setVolume('voice', s.voice);
  audio.setMuted(s.muted);
}

export const useGame = create<GameStore>((set, get) => ({
  screen: 'title',
  booted: false,
  soundMode: null,
  view: null,
  hud: { trust: 0, resonance: 0 },
  savedRun: null,
  journey: null,
  montage: null,
  pending: false,
  starting: false,
  error: null,
  feedback: null,
  paused: false,
  needsResume: false,
  journalOpen: false,
  beat: 'choose',
  setBeat: (b) => set({ beat: b }),
  ceremony: null,
  stair: null,
  clearStair: () => { const { view } = get(); set({ stair: null }); if (view) playMusicFor(view); },
  song: null,
  songPending: false,
  settings: loadSettings(),

  boot: async () => {
    if (get().booted) return;
    try {
      const session = await api.session();
      let runId: string | null = null;
      try { runId = localStorage.getItem(RUN_KEY); } catch { /* ignore */ }
      runId = runId ?? session.latestRunId;
      let savedRun: RunView | null = null;
      if (runId) {
        try { savedRun = await api.getRun(runId); } catch { saveLocal(RUN_KEY, null); }
      }
      set({ booted: true, savedRun, error: null });
    } catch (e) {
      set({ booted: true, error: (e as Error).message });
    }
  },

  begin: async (mode, resume) => {
    if (get().starting) return;
    set({ starting: true, error: null });
    try {
      if (mode === 'sound') await audio.start(); else audio.startQuiet();
      applyAudioSettings(get().settings);
      const saved = get().savedRun;
      if (resume && saved) {
        set({ soundMode: mode, view: saved, hud: { trust: saved.state.trust, resonance: saved.state.resonance }, screen: 'story', feedback: null, starting: false, beat: 'choose' });
        playMusicFor(saved);
        gameEvents.emit({ type: 'scene-enter', nodeId: saved.state.currentNode, from: null, view: saved, resumed: true });
      } else {
        // A new journey opens with the film.
        set({ soundMode: mode, screen: 'intro', introReturn: 'setup', starting: false });
      }
    } catch (e) {
      set({ starting: false, error: `Sound could not start: ${(e as Error).message}` });
    }
  },

  introReturn: 'setup',
  watchIntro: () => { if (get().screen === 'title') set({ screen: 'intro', introReturn: 'title' }); },
  finishIntro: () => { if (get().screen === 'intro') set({ screen: get().introReturn, introReturn: 'setup' }); },
  clearMontage: () => set({ montage: null }),

  startRun: async (motifId, motifName, mood, instrument) => {
    if (get().pending) return;
    set({ pending: true, error: null });
    try {
      // The session cookie may have been lost (cleared storage); re-establish it quietly.
      await api.session();
      const view = await api.createRun(motifId, motifName, mood, instrument, newRequestId());
      saveLocal(RUN_KEY, view.runId);
      audio.resetRun();
      soundtrack.stop();
      gameEvents.emit({ type: 'run-reset' });
      set({ view, hud: { trust: 0, resonance: 0 }, savedRun: view, journey: null, screen: 'story', pending: false, feedback: null, beat: view.scene.beats ? 'arrive' : 'choose' });
      playMusicFor(view);
      gameEvents.emit({ type: 'scene-enter', nodeId: 'S0', from: null, view, resumed: false });
    } catch (e) {
      set({ pending: false, error: (e as Error).message });
    }
  },

  choose: async (choice, at = null) => {
    const { view, pending } = get();
    if (!view || pending || choice.locked) return;
    // A button from the scene that is still animating out must not act on the new scene.
    if (!view.choices.some((c) => c.id === choice.id && !c.locked)) return;
    const from = view.state.currentNode;
    set({ pending: true, error: null });
    gameEvents.emit({ type: 'choice-confirmed', choice, nodeId: from, at });
    try {
      const next = await api.choose(view.runId, choice.id, view.state.stateVersion, newRequestId());
      // The consequence lands first, in the scene where the choice was made: the score moves, the
      // world reacts, the new arrangement is queued. Then, a beat later, the scene changes.
      set({ savedRun: next, feedback: next.feedback, hud: { trust: next.state.trust, resonance: next.state.resonance } });
      playMusicFor(next);
      gameEvents.emit({
        type: 'choice-applied', choice, from, view: next,
        trustDelta: next.state.trust - view.state.trust, resonanceDelta: next.state.resonance - view.state.resonance,
      });
      await new Promise((r) => setTimeout(r, get().settings.reducedMotion ? 250 : (CONSEQUENCE_BY_CHOICE[choice.id] ?? CONSEQUENCE_MS)));
      if (get().view?.runId !== view.runId) return; // the run was reset during the beat
      // Arriving in the next place: the scene changes, once, wherever in this sequence that falls.
      let entered = false;
      const enter = () => {
        if (entered || get().view?.runId !== view.runId) return;
        entered = true;
        set({ view: next, pending: false, songPending: next.scene.isEnding, beat: next.scene.beats && !next.scene.isEnding ? 'arrive' : 'choose' });
        gameEvents.emit({ type: 'scene-enter', nodeId: next.state.currentNode, from, view: next, resumed: false });
      };
      // A choice that adds to the song is marked there and then: its line is written and sung once.
      // Leaving the station counts too: that is where the first line, the melody, is taken up.
      const added = next.song.lines.length > view.song.lines.length ? next.song.lines[next.song.lines.length - 1] : from === 'S0' ? next.song.lines[0] : null;
      const earned = added && !next.scene.isEnding ? added : null;
      // Some journeys between places are shown as a few seconds of film. Where a line was earned,
      // the line and its circle are written over that film, and the scene changes underneath it.
      const film = get().settings.reducedMotion ? null : MONTAGES[`${from}>${next.state.currentNode}`] ?? null;
      if (earned) {
        await new Promise<void>((done) => set({ ceremony: { song: { ...next.song, lines: next.song.lines.slice(0, next.song.lines.indexOf(earned) + 1) }, line: earned, motifId: next.state.motifId, film, onCovered: enter, onDone: done } }));
        set({ ceremony: null });
        if (get().view?.runId !== view.runId) return;
      } else if (film) {
        await new Promise<void>((covered) => set({ montage: { ...film, onCovered: covered } }));
        if (get().view?.runId !== view.runId) return;
      }
      // On the climb to the bell the storm takes the tune. The scene changes while the screen is dark.
      const stair = from === 'S3' ? next.scene.beats?.stair : null;
      if (stair) {
        await new Promise<void>((covered) => set({ stair: { stair, motifId: next.state.motifId, onCovered: covered } }));
        if (get().view?.runId !== view.runId) return;
      }
      enter();
      if (earned && !stair) playMusicFor(next);
      if (next.scene.isEnding) {
        // The painted finale has its moment; then the town's song is performed.
        window.setTimeout(() => {
          const now = get();
          if (now.view?.runId === next.runId && now.screen === 'story' && now.songPending) now.openSong();
        }, get().settings.reducedMotion ? 1200 : SONG_DELAY_MS);
      }
      // The feedback ribbon has done its job once the new scene has settled. The journal keeps the record.
      const shown = next.feedback;
      window.setTimeout(() => { if (get().feedback === shown) set({ feedback: null }); }, 5200);
    } catch (e) {
      const f = e as ApiFailure;
      if (f instanceof ApiFailure && f.view) {
        // The server sent its latest truth (stale version, locked choice). Show that.
        const moved = f.view.state.stateVersion !== view.state.stateVersion;
        set({ view: f.view, savedRun: f.view, hud: { trust: f.view.state.trust, resonance: f.view.state.resonance }, pending: false, error: f.code === 'stale_version' ? null : f.message });
        if (moved) {
          playMusicFor(f.view);
          gameEvents.emit({ type: 'scene-enter', nodeId: f.view.state.currentNode, from, view: f.view, resumed: true });
        }
      } else {
        set({ pending: false, error: (e as Error).message });
      }
    }
  },

  setPreference: async (prefs) => {
    const { view } = get();
    if (!view) return;
    try {
      const next = await api.preferences(view.runId, prefs);
      // Only presentation changed. If the story moved meanwhile, keep the newer view.
      if (get().view?.state.stateVersion !== next.state.stateVersion) return;
      set({ view: next, savedRun: next });
      playMusicFor(next);
      gameEvents.emit({ type: 'mood-changed', view: next });
    } catch (e) {
      set({ error: (e as Error).message });
    }
  },

  openJourney: async () => {
    const { view } = get();
    if (!view || view.status !== 'finished') return;
    try {
      const journey = await api.journey(view.runId);
      set({ journey, screen: 'journey' });
    } catch (e) {
      set({ error: (e as Error).message });
    }
  },

  openSong: () => {
    const { view, journey, screen, song } = get();
    if (song) return;
    if (screen === 'journey' && journey) set({ song: { input: journey.song, motifId: journey.motifId, endingId: journey.endingId } });
    else if (screen === 'story' && view?.state.endingId && view.song.complete) set({ song: { input: view.song, motifId: view.state.motifId, endingId: view.state.endingId } });
  },

  closeSong: () => {
    const { song, view, screen } = get();
    if (!song) return;
    set({ song: null, songPending: false });
    // The scene's own loop comes back under the ending.
    if (view && (screen === 'story' || screen === 'journey')) playMusicFor(view);
  },

  replay: () => {
    saveLocal(RUN_KEY, null);
    audio.stopMusic(0.8);
    soundtrack.stop();
    gameEvents.emit({ type: 'run-reset' });
    set({ view: null, savedRun: null, journey: null, song: null, songPending: false, ceremony: null, stair: null, beat: 'choose', screen: 'setup', feedback: null, error: null, journalOpen: false });
  },

  setPaused: (p) => {
    set({ paused: p });
    if (p) void audio.pause(); else void audio.resume();
  },

  setJournalOpen: (o) => set({ journalOpen: o }),

  setSetting: (key, value) => {
    const settings = { ...get().settings, [key]: value };
    set({ settings });
    saveLocal(SETTINGS_KEY, JSON.stringify(settings));
    applyAudioSettings(settings);
  },

  clearError: () => set({ error: null }),
  setNeedsResume: (v) => set({ needsResume: v }),
}));
