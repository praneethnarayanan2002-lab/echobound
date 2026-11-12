import { audio } from '../audio/engine';
import { sfx } from '../audio/sfx';
import type { NoteVisualEvent } from '../audio/events';
import { backdrop } from '../scene/backdrop';
import { PROP_SPRITES, SCENES, type SceneId } from '../scene/scenes';
import { MOTIFS, NOTE_COLORS } from '../shared/music';
import { gameEvents, type GameEvent } from '../state/events';
import { useGame } from '../state/store';
import type { ChoiceView, RunView } from '../state/types';
import { ambient } from './ambient';
import { TEX } from './atlas';
import {
  CYAN, GOLD, LILAC, MINT, ROSE, WHITE, aurora, choiceImpact, clearThreads, dustPuff, flash, flyProp, glyphRise, installMagic,
  launchOrb, noteBurst, prismRays, ringPulse, runeCircle, shockwave, sparkBurst, trustThread,
} from './magic';
import { finaleBeat, playFinale, stepFinale, stopFinale } from './finales';
import { moth } from './moth';
import { ribbon } from './ribbon';
import { stage } from './stage';
import { fold } from './transition';
import { rain } from '../weather/rain';
import { weatherBed } from '../weather/bed';
import { storm } from '../weather/storm';

/**
 * The effects director. It listens to story events and to the music's own note events and
 * decides what the world does in response. Nothing here changes story state.
 */

type Point = { x: number; y: number };
const PALE = 0xe8e0ff;
const PRISM = [0xff7a9c, 0xffc46b, 0xf7f29a, 0x8dffb0, 0x7df3ff, 0xb9a0ff] as const;
const rand = (a: number, b: number) => a + Math.random() * (b - a);

let sceneId: SceneId = 'title';
let lastPreview: string | null = null;
let timers: number[] = [];
let titleClock = 3;
let sigilClock = 0;
let steamAcc = 0;
/** Beats left of a steady pulse being tapped out on the bridge, and which board lights next. */
let pulseBeats = 0;
let plank = 0;
/** Beats on which lightning answers the echo. */
let echoStrikes: number[] = [];
let beatCount = 0;
let resonanceNow = 0;

const anchor = (name: string): Point => backdrop.anchor(name);
const has = (name: string) => backdrop.hasAnchor(name);
const after = (ms: number, fn: () => void) => { timers.push(window.setTimeout(fn, stage.calm ? Math.min(ms, 60) : ms)); };

function domCenter(selector: string): Point | null {
  const el = document.querySelector(selector);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (!r.width && !r.height) return null;
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

export function choiceColor(c: ChoiceView): number {
  if (c.id === 'restore') return GOLD;
  if (c.id === 'remix') return MINT;
  if (c.id === 'quiet') return PALE;
  return c.trustDelta ? LILAC : c.resonanceDelta ? MINT : GOLD;
}

/** Sparks from the end of a score vessel when it fills. Called by Meter.tsx on full fill too. */
export function meterSparks(kind: 'trust' | 'resonance') {
  const el = document.querySelector<HTMLElement>(`[data-meter="${kind}"] .meter-liquid`);
  if (!el) return;
  const r = el.getBoundingClientRect();
  const p = { x: r.right, y: r.top + r.height / 2 };
  const color = kind === 'trust' ? LILAC : MINT;
  sfx.meter(kind);
  sparkBurst(p.x, p.y, color, 34, 0.7);
  flash(p.x, p.y, color, 120, 0.5, 0.6);
  ringPulse(p.x, p.y, color, 110, 0.5);
}

/** A glitter of light along a banner plaque or the title lettering. */
function sparkleRect(selector: string, count: number, color = GOLD) {
  const el = document.querySelector(selector);
  if (!el) return;
  const r = el.getBoundingClientRect();
  for (let i = 0; i < count * stage.density; i++) {
    stage.glow.spawn({
      x: r.left + Math.random() * r.width, y: r.top + Math.random() * r.height, vy: rand(-26, 8), life: rand(0.6, 1.5), size: rand(6, 15), endSize: 1,
      color: Math.random() < 0.4 ? WHITE : color, tex: TEX.spark, twinkle: rand(2, 5), delay: Math.random() * 0.7, rotation: Math.random(),
    });
  }
}

// ---------------------------------------------------------------- music -> picture

function onNote(e: NoteVisualEvent) {
  if (e.instrument === 'pulse') {
    // Pulse notes beat the lanterns, and on the bridge they light the glass boards in turn.
    backdrop.energy = Math.max(backdrop.energy, 0.55 + e.velocity * 0.6);
    if (sceneId === 'S2' && has(`plank${plank % 7}`)) {
      const p = anchor(`plank${plank % 7}`);
      flash(p.x, p.y, MINT, 150, 0.45, 0.35);
      plank++;
    }
    return;
  }
  if (e.instrument === 'pad') {
    // Pad notes swell the sky and the aurora.
    backdrop.swell = Math.max(backdrop.swell, 0.6 + e.velocity);
    aurora.boost = Math.max(aurora.boost, 0.5 + e.velocity);
    return;
  }
  if (e.motifIndex >= 0) {
    // On the setup screen a preview bursts from its own card; everywhere else from the lantern.
    const from = (e.preview && lastPreview && domCenter(`[data-orb="${lastPreview}"]`)) || anchor('lantern');
    // The traveler lifts the lantern as the motif sounds, and the notes rise from it.
    if (!e.preview || sceneId !== 'setup') backdrop.pose('traveler', 'playing', 1.5);
    noteBurst(e.motifIndex, from, e.preview ? 1 : 0.7);
    backdrop.energy = Math.max(backdrop.energy, 0.4);
  } else if (Math.random() < 0.4) {
    // Now and then a stray note drifts up from above the lantern, clear of the face.
    const p = anchor('lantern');
    glyphRise(p.x + rand(-16, 16), p.y - 46, NOTE_COLORS[Math.floor(Math.random() * 4)], 15);
  }
  // The motif's own notes are answered by a soft glow far off, at the town and its tower.
  if (!e.preview && e.motifIndex >= 0 && has('town')) {
    const t = anchor('town');
    stage.glow.spawn({ x: t.x, y: t.y, life: 0.7, size: 40, endSize: 130, color: NOTE_COLORS[e.motifIndex], alpha: 0.16, fadeIn: 0.15 });
  }
}

/** Every quarter-note of the music (or of the silent clock in quiet mode). */
function onBeat(beat: number, audioTime: number) {
  beatCount++;
  finaleBeat(beat);
  // Weather as orchestration: at high resonance the rain leans into the grid.
  if (audioTime > 0 && storm.intensity > 0.25) weatherBed.pulse(audioTime, (resonanceNow / 3) * 0.4);

  if (pulseBeats > 0) {
    // A steady pulse: one board per beat, and each beat pushes the rain back in a visible ring.
    pulseBeats--;
    backdrop.pose('traveler', 'tapping', 1.2);
    const a = anchor('action');
    sfx.pulseTap(audioTime > 0 ? audioTime : undefined, pulseBeats % 4 === 3);
    rain.push(a.x, a.y - 60, 620);
    ringPulse(a.x, a.y - 40, MINT, 640, 0.55);
    ringPulse(a.x, a.y - 40, WHITE, 420, 0.4, 0.04);
    if (has(`plank${plank % 7}`)) {
      const p = anchor(`plank${plank % 7}`);
      flash(p.x, p.y, MINT, 300, 0.9, 0.8);
      sparkBurst(p.x, p.y, CYAN, 14, 0.5);
      plank++;
    }
    backdrop.energy = 1;
    backdrop.punch(0.012);
  }
  if (echoStrikes.length && beatCount >= echoStrikes[0]) {
    // Lightning answers the echo, in rhythm.
    echoStrikes.shift();
    storm.strike({ close: false, atAudioTime: audioTime > 0 ? audioTime : undefined });
  }
}

// ---------------------------------------------------------------- choices -> world

function onChoiceApplied(e: Extract<GameEvent, { type: 'choice-applied' }>) {
  const id = e.choice.id;
  const lantern = anchor('lantern');
  const action = anchor('action');
  let customResonance = false;

  switch (id) {
    case 'accept_request':
    case 'ask_then_accept': {
      // The motif passes from the conductor's hand into the lantern, one note at a time.
      runeCircle(action.x, action.y, GOLD, 100);
      sfx.whoosh();
      backdrop.pose('conductor', 'giving', 6);
      after(250, () => audio.previewMotif(e.view.state.motifId, 0.2));
      const from = anchor('npc');
      NOTE_COLORS.forEach((color, i) => launchOrb({ from, to: lantern, color, delay: 0.15 + i * 0.2, dur: 0.75, arc: i % 2 ? 0.3 : -0.3, burst: 16, glyph: true }));
      after(1100, () => { flash(lantern.x, lantern.y, GOLD, 320, 0.7, 0.6); backdrop.energy = 1; });
      break;
    }
    case 'rescue_moth': {
      // Freed in a burst of gold dust; it stays with you from here on.
      const at = anchor('moth');
      backdrop.setMothTrapped(false);
      flash(at.x, at.y, GOLD, 360, 0.6, 0.7);
      dustPuff(at.x, at.y, GOLD, 90, 120);
      sparkBurst(at.x, at.y, GOLD, 50, 1);
      ringPulse(at.x, at.y, GOLD, 260, 0.8);
      moth.setMode('bright', at);
      moth.loop();
      sfx.flutter();
      sfx.shimmer(6);
      trustThread(() => anchor('lantern'), () => ({ x: moth.x, y: moth.y }), GOLD);
      break;
    }
    case 'follow_lantern': {
      // The bright lamp flares, then lantern after lantern ignites away across the bridge.
      customResonance = true;
      const bright = anchor('bright');
      flash(bright.x, bright.y, GOLD, 420, 0.8, 0.8);
      sparkBurst(bright.x, bright.y, GOLD, 40, 0.9);
      launchOrb({ from: lantern, to: bright, color: GOLD, dur: 0.5, burst: 0, arc: -0.2 });
      ['post0', 'bridge0', 'bridge1', 'bridge2', 'bridge3', 'bridge4'].forEach((name, i) => {
        if (!has(name)) return;
        const p = anchor(name), d = 0.45 + i * 0.2;
        flash(p.x, p.y, GOLD, 200, 0.8, 0.85, d);
        sparkBurst(p.x, p.y, GOLD, 16, 0.6, d);
      });
      after(500, () => backdrop.setLightLevel(1.9));
      after(600, () => shockwave(bright.x, bright.y, 0.7, GOLD));
      break;
    }
    case 'steady_pulse': {
      // Glass boards light one by one on the beat, and each beat pushes the rain back.
      customResonance = true;
      runeCircle(action.x, action.y, MINT, 110);
      sfx.whoosh();
      plank = 0;
      pulseBeats = 6;
      backdrop.pose('traveler', 'tapping', 4.4);
      after(200, () => shockwave(action.x, action.y, 0.8, MINT));
      break;
    }
    case 'answer_echo': {
      // Your notes cross the gorge as orbs and come back changed.
      const far = anchor('farBank');
      const back = [LILAC, ROSE, CYAN, MINT];
      NOTE_COLORS.forEach((color, i) => launchOrb({
        from: lantern, to: far, color, delay: i * 0.16, dur: 0.8, arc: -0.28, burst: 10,
        onArrive: () => { sfx.echoNote(echoPitch(e.view, i)); launchOrb({ from: far, to: anchor('lantern'), color: back[i], dur: 0.85, arc: -0.3, burst: 18, size: 13, glyph: true }); },
      }));
      audio.previewMotif(e.view.state.motifId, 0.16);
      echoStrikes = [beatCount + 3, beatCount + 5];
      // Play, then stop and listen for what comes back.
      after(1000, () => backdrop.pose('traveler', 'listening', 3.4));
      { const eh = anchor('echo'); flash(eh.x, eh.y, CYAN, 260, 1.6, 0.5, 0.8); dustPuff(eh.x, eh.y, CYAN, 30, 80); }
      trustThread(() => anchor('lantern'), () => anchor('farBank'), LILAC);
      break;
    }
    case 'ask_keeper': {
      // Threads of gold join the two lights.
      const k = anchor('npc');
      backdrop.pose('keeper', 'walking', 8);
      trustThread(() => anchor('lantern'), () => anchor('npc'), GOLD);
      dustPuff(k.x, k.y, GOLD, 40, 70);
      dustPuff(lantern.x, lantern.y, GOLD, 40, 70);
      runeCircle(anchor('dais').x, anchor('dais').y, GOLD, 120);
      sfx.whoosh();
      break;
    }
    case 'borrow_crystal': {
      // The keeper offers it; the crystal rises, turns, and floods the room with refracted light.
      customResonance = true;
      backdrop.pose('keeper', 'offering', 8);
      const c = anchor('crystal');
      const up = { x: c.x, y: c.y - stage.height * 0.17 };
      flash(c.x, c.y, CYAN, 260, 0.6, 0.8);
      sfx.shimmer(12);
      const burst = () => {
        prismRays(up.x, up.y, PRISM, 22, stage.height * 0.9);
        shockwave(up.x, up.y, 0.85, CYAN);
        dustPuff(up.x, up.y, CYAN, 60, 160);
      };
      const tex = backdrop.tex.get(PROP_SPRITES.crystal);
      if (tex) {
        flyProp(tex, c, up, { dur: 0.9, size: stage.height * 0.11, hold: 0.9, onDone: () => {
          flyProp(tex, up, anchor('lantern'), { dur: 0.7, size: stage.height * 0.06 });
        } });
        after(900, burst);
      } else {
        launchOrb({ from: c, to: up, color: CYAN, dur: 0.7, arc: 0, size: 20, burst: 40, onArrive: burst });
      }
      break;
    }
    case 'restore':
    case 'remix':
    case 'quiet': {
      const s = anchor(id === 'restore' ? 'sigilRestore' : id === 'remix' ? 'sigilRemix' : 'sigilQuiet');
      const color = choiceColor(e.choice);
      runeCircle(s.x, s.y, color, 150, 2.4);
      sfx.whoosh();
      launchOrb({ from: s, to: anchor('bell'), color, dur: 0.9, arc: -0.25, size: 22, burst: id === 'quiet' ? 0 : 50 });
      break;
    }
  }

  // Big thunderclaps land on the bar during key story beats, like percussion.
  if (storm.intensity >= 0.5 && id !== 'answer_echo' && id !== 'quiet' && audio.started) {
    storm.strike({ close: id === 'steady_pulse' || id === 'restore' || id === 'remix', atAudioTime: audio.nextBar().time });
  }

  if (e.trustDelta > 0) {
    after(350, () => meterSparks('trust'));
    backdrop.warmth = Math.min(1, e.view.state.trust / 3);
  }
  if (e.resonanceDelta > 0) {
    after(350, () => meterSparks('resonance'));
    if (!customResonance) after(300, () => shockwave(lantern.x, lantern.y, 0.75));
    aurora.target = Math.min(1, aurora.target + 0.16);
  }
}

/** The echo returns the motif changed: the same notes, answered from the other end. */
function echoPitch(view: RunView, i: number): number {
  const m = [...MOTIFS[view.state.motifId].midi].reverse();
  return m[i % 4];
}

// ---------------------------------------------------------------- scenes

function onSceneEnter(id: SceneId, view: RunView | null, resumed: boolean) {
  sceneId = id;
  const cfg = SCENES[id];
  clearThreads();
  stopFinale();
  pulseBeats = 0;
  echoStrikes = [];
  resonanceNow = view?.state.resonance ?? 0;
  if (view) sfx.motif = view.state.motifId;
  backdrop.setLightLevel(1);
  ambient.set(cfg.ambient);
  ambient.source = () => anchor('lantern');

  const s = view?.state;
  const story = !!s && (id.startsWith('S') || id.startsWith('E_')) && id !== 'setup';
  backdrop.warmth = story ? s.trust / 3 : 0;

  // The moth is a companion only once it has been rescued. Before that it is at most a wisp of light.
  if (story && s.mothRescued) moth.setMode('bright');
  else if (id === 'S1') moth.setMode('hidden');
  else moth.setMode('wisp');
  moth.setHome(() => { const l = anchor('lantern'); return { x: l.x + 30, y: l.y - 20 }; });

  // The aurora's brightness follows resonance.
  aurora.target = Math.min(1, cfg.ambient.aurora + (story && id.startsWith('S') ? s.resonance * 0.15 : 0));
  if (id === 'E_REMIX') aurora.setColors([0.3, 1.0, 0.8], [1.0, 0.42, 0.9]);
  else if (id === 'E_RESTORE') aurora.setColors([1.0, 0.8, 0.36], [1.0, 0.5, 0.62]);
  else aurora.setColors([0.25, 1.0, 0.72], [0.62, 0.42, 1.0]);

  // A keeper who was invited walks beside you, joined by a faint thread.
  if (story && s.keeperJoined && has('companion')) after(900, () => trustThread(() => anchor('lantern'), () => anchor('companion'), GOLD));

  // The storm follows the story: its intensity is set by the scene, and resonance calms the wind a little.
  storm.setScene(id, story ? s.resonance : 0);
  if (id === 'E_REMIX') rain.palette = NOTE_COLORS;
  if (id === 'E_QUIET') rain.tint = 0xfff0e0;

  if (id === 'E_RESTORE' || id === 'E_REMIX' || id === 'E_QUIET') playFinale(id, !resumed);

  after(resumed ? 200 : 700, () => sparkleRect('[data-banner]', 26));
  sigilClock = 1.2;
}

// ---------------------------------------------------------------- per-frame extras

function step(dt: number) {
  ambient.step(dt);
  stepFinale(dt);

  if (sceneId === 'S0' && !stage.calm) {
    // Steam from the train that has just gone drifts across the platform.
    steamAcc += 2.4 * dt * stage.density;
    while (steamAcc >= 1) {
      steamAcc -= 1;
      const p = anchor('steam');
      stage.glow.spawn({
        x: p.x + rand(-60, 40), y: p.y + rand(-20, 30), vx: rand(26, 70), vy: rand(-26, -8), drag: 0.25, life: rand(4, 7),
        size: rand(120, 200), endSize: rand(260, 380), color: 0xd8e2ff, alpha: rand(0.05, 0.09), fadeIn: 0.25, tex: TEX.puff,
      });
    }
  }

  if (sceneId === 'title' || sceneId === 'titleTall') {
    // The title lettering glitters, and now and then the four notes run up the ribbon to the bell.
    if (Math.random() < dt * 5 * stage.density) sparkleRect('.title-logo', 1);
    titleClock -= dt;
    if (titleClock <= 0 && !stage.calm) {
      titleClock = rand(6, 9);
      const stops = ['lantern', 'note0', 'note1', 'note2', 'note3', 'bell'];
      for (let i = 0; i < 4; i++) {
        const from = anchor(stops[i]), to = anchor(stops[Math.min(5, i + 2)]);
        launchOrb({ from, to, color: NOTE_COLORS[i], delay: i * 0.28, dur: 1.1, arc: 0.12, size: 11, burst: i === 3 ? 26 : 8 });
      }
    }
  }

  if (sceneId === 'S4') {
    // Three sigils wait in the floor: amber, green, and pale. Light lifts off each one.
    const locked = !!useGame.getState().view?.choices.find((c) => c.id === 'restore')?.locked;
    backdrop.sigilLocked = locked;
    sigilClock -= dt;
    if (sigilClock <= 0) {
      sigilClock = 0.16;
      const which = Math.floor(Math.random() * 3);
      if (!(which === 0 && locked)) {
        const p = anchor(['sigilRestore', 'sigilRemix', 'sigilQuiet'][which]);
        stage.glow.spawn({
          x: p.x + rand(-70, 70), y: p.y + rand(-12, 12), vy: rand(-70, -30), wander: 14, life: rand(0.9, 1.8), size: rand(4, 9), endSize: 1,
          color: [GOLD, MINT, PALE][which], tex: TEX.spark, twinkle: 3, alpha: 0.9,
        });
      }
    }
  }
}

// ---------------------------------------------------------------- install

let installed = false;

/** Wire the effects layer to the game. Call once, after the stage and backdrop are ready. */
export function installDirector() {
  if (installed) return;
  installed = true;
  installMagic();
  moth.install();
  fold.install();
  ribbon.install();
  fold.onFold = () => sfx.fold();
  audio.beats.on((b) => onBeat(b.beat, b.audioTime));
  // A soft tick whenever the pointer reaches a control.
  document.addEventListener('pointerover', (ev) => {
    const el = (ev.target as HTMLElement | null)?.closest?.('button');
    if (el && !(el as HTMLButtonElement).disabled && !el.contains(ev.relatedTarget as Node | null)) sfx.hover();
  });

  storm.onStrike = (at, close) => {
    // In the glass tower, lightning breaks into prism colors that slide across the floor.
    if (sceneId === 'S3' && !stage.calm) {
      const floor = backdrop.project(0.3, 0.84);
      PRISM.forEach((color, i) => {
        stage.glow.spawn({
          x: floor.x + (i - 2.5) * stage.width * 0.045, y: floor.y + rand(-20, 20), vx: 60 + i * 14, life: close ? 1.5 : 1.0,
          size: stage.height * 0.5, endSize: stage.height * 0.56, color, alpha: close ? 0.34 : 0.2, fadeIn: 0.08, tex: TEX.streak, rotation: -1.15, stretch: 1,
        });
      });
    }
    if (close) backdrop.energy = Math.max(backdrop.energy, 0.5);
    // The moth flinches on a close strike — it's a living creature, it startles
    if (close && moth.mode !== 'hidden' && !stage.calm) {
      moth.vx += (Math.random() - 0.5) * 200;
      moth.vy -= 100 + Math.random() * 60;
      dustPuff(moth.x, moth.y, LILAC, 10, 28);
    }
    void at;
  };

  let bloomLevel = 0;
  stage.onStep((dt) => step(dt));
  stage.onRender(() => {
    ambient.energy = audio.loudness();
    // The glow swells a little with the music. It follows a slow average of the loudness, never the
    // loudness itself: that changes every frame, and a glow that changes every frame flickers.
    if (stage.bloom && stage.tier !== 'low') {
      bloomLevel += (Math.min(1, audio.loudness()) - bloomLevel) * 0.02;
      stage.bloom.bloomScale = 0.66 + bloomLevel * 0.2;
    }
  });
  audio.notes.on(onNote);

  gameEvents.on((e) => {
    switch (e.type) {
      case 'choice-confirmed': {
        const at = e.at ?? anchor('action');
        choiceImpact(at.x, at.y, choiceColor(e.choice), e.choice.kind === 'ending');
        sfx.confirm(e.choice.kind === 'ending' ? 'ending' : e.choice.trustDelta ? 'trust' : e.choice.resonanceDelta ? 'resonance' : 'plain');
        backdrop.pose('traveler', 'playing', 1.6);
        moth.loop();
        if (moth.mode === 'bright') sfx.flutter();
        break;
      }
      case 'choice-applied': onChoiceApplied(e); break;
      case 'scene-enter': break; // handled through the screen subscription below, which also covers title and setup
      case 'mood-changed': { const l = anchor('lantern'); flash(l.x, l.y, WHITE, 300, 0.6, 0.35); break; }
      case 'motif-preview': lastPreview = e.motifId; break;
      case 'motif-chosen': {
        // The chosen orb flies into the player's lantern.
        const from = domCenter(`[data-orb="${e.motifId}"]`) ?? { x: stage.width / 2, y: stage.height * 0.3 };
        const to = anchor('lantern');
        flash(from.x, from.y, GOLD, 220, 0.5, 0.7);
        launchOrb({ from, to, color: GOLD, dur: 0.6, arc: 0.3, size: 24, burst: 60, glyph: true });
        break;
      }
      case 'run-reset':
        for (const t of timers) window.clearTimeout(t);
        timers = [];
        clearThreads();
        stopFinale();
        break;
    }
  });
}

/** Called by the app whenever the visible scene changes (any screen, not only story nodes). */
export function enterScene(id: SceneId, view: RunView | null, resumed = false) {
  if (!installed) return;
  onSceneEnter(id, view, resumed);
}

// These modules hold live singletons (GPU objects, audio nodes). A hot swap would leave two
// copies running, so in development an edit reloads the page instead.
if (import.meta.hot) import.meta.hot.accept(() => window.location.reload());
