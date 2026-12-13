import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { warmBeats } from '../ui/preload';
import { backdrop } from '../scene/backdrop';
import { SCENES } from '../scene/scenes';
import { MOTIFS } from '../shared/music';
import { useGame } from '../state/store';
import type { StoryState } from '../state/types';
import { Banner } from '../ui/Banner';
import { ArriveCard, Dialogue, MemoryFlash } from '../ui/Beats';
import { FxClip } from '../ui/FxClip';
import { ChoiceButton } from '../ui/ChoiceButton';
import { Journal } from '../ui/Journal';
import { Meter } from '../ui/Meter';
import { PauseOverlay } from '../ui/PauseOverlay';
import { Prose } from '../ui/Prose';
import { SoundPanel } from '../ui/SoundPanel';

/**
 * Drifting motes for a few places: [clip, strength]. Kept sparse and faint. Fog and light rays
 * are not laid over scenes: blended as light they lifted the whole picture and washed it out.
 */
const AIR: Record<string, [string, number][]> = {
  S1: [['gold-particles', 0.22]], S4: [['embers', 0.3]], E_RESTORE: [['gold-particles', 0.3]], E_REMIX: [['gold-particles', 0.3]],
};

const ENDING_EPILOGUES: Partial<Record<NonNullable<StoryState['endingId']>, string>> = {
  E_RESTORE: 'As the remembered song travels through Lumen, the first windows glow with morning.',
  E_REMIX: 'A new rhythm carries into the streets, and soon the townsfolk begin to answer it.',
  E_QUIET: 'With the bell resting, the town wakes to birdsong, footsteps, and the hush of morning.',
};

function getEndingBadges(state: StoryState): { icon: string; name: string }[] {
  const badges: { icon: string; name: string }[] = [];
  if (state.endingId === 'E_RESTORE') badges.push({ icon: '♪', name: 'Keeper of Memory' });
  if (state.endingId === 'E_REMIX') badges.push({ icon: '✦', name: 'New Songmaker' });
  if (state.endingId === 'E_QUIET') badges.push({ icon: '☾', name: 'Gentle Heart' });
  if (state.mothRescued) badges.push({ icon: '◆', name: 'Moth Friend' });
  if (state.keeperJoined) badges.push({ icon: '✧', name: 'True Ally' });
  if (state.crystalBorrowed) badges.push({ icon: '◈', name: 'Crystal Keeper' });
  if (state.resonance >= 4) badges.push({ icon: '♫', name: 'High Resonance' });
  if (state.trust >= 4) badges.push({ icon: '❦', name: 'Deep Trust' });
  return badges;
}

function getEndingEpilogue(state: StoryState): string | null {
  const opening = state.endingId ? ENDING_EPILOGUES[state.endingId] : null;
  if (!opening) return null;

  const details: string[] = [];
  if (state.mothRescued) details.push('the moth glimmers above the square');
  if (state.keeperJoined) details.push('the keeper listens at your side');
  if (state.crystalBorrowed) details.push('the crystal catches the first light');
  const companions = details.length
    ? `${details.join('; ').replace(/^./, (letter) => letter.toUpperCase())}.`
    : 'For a quiet moment, you stay and listen as the town wakes around you.';
  return `${opening} ${companions}`;
}

export function StoryScreen({ tall }: { tall: boolean }) {
  const view = useGame((s) => s.view)!;
  const pending = useGame((s) => s.pending);
  const feedback = useGame((s) => s.feedback);
  const hud = useGame((s) => s.hud);
  const paused = useGame((s) => s.paused);
  const journalOpen = useGame((s) => s.journalOpen);
  const soundMode = useGame((s) => s.soundMode);
  const choose = useGame((s) => s.choose);
  const setPaused = useGame((s) => s.setPaused);
  const setJournalOpen = useGame((s) => s.setJournalOpen);
  const openJourney = useGame((s) => s.openJourney);
  const replay = useGame((s) => s.replay);
  const openSong = useGame((s) => s.openSong);
  const songPending = useGame((s) => s.songPending);
  const songOpen = useGame((s) => !!s.song);
  const beat = useGame((s) => s.beat);
  const setBeat = useGame((s) => s.setBeat);
  // Something else has the screen: the stair, a line being sung, a film between places.
  const busy = useGame((s) => !!s.stair || !!s.ceremony || !!s.montage);
  const beats = view.scene.beats ?? null;
  const choosing = beat === 'choose' || !beats;
  const [soundOpen, setSoundOpen] = useState(false);
  const [peek, setPeek] = useState(false);
  const { scene, choices, state } = view;
  const sceneKey = `${view.runId}-${state.stateVersion}`;
  const journeyProgress = Math.min(100, Math.round(scene.sceneNumber / scene.totalScenes * 10) * 10);
  const endingEpilogue = getEndingEpilogue(state);

  const panelSide = tall ? 'bottom' : SCENES[scene.nodeId].panel;

  useEffect(() => { setPeek(false); }, [sceneKey]);
  // The place's portraits and its memory are made ready while the player reads the arrival.
  useEffect(() => { warmBeats(beats); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [sceneKey]);

  // Tell the camera which part of the screen the UI leaves clear, so the subject stays in view.
  useEffect(() => {
    if (peek || !choosing) backdrop.clear = { x: 0.5, y: 0.5 };
    else if (tall) backdrop.clear = { x: 0.5, y: 0.5 };
    else if (panelSide === 'left') backdrop.clear = { x: 0.5 + Math.min(0.24, 310 / window.innerWidth), y: 0.5 };
    else backdrop.clear = { x: 0.5, y: 0.36 };
    return () => { backdrop.clear = { x: 0.5, y: 0.5 }; };
  }, [panelSide, tall, peek, choosing]);

  // Keyboard: 1/2/3 pick a choice, J journal, S sound, V view the scene, P or Escape pause.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;
      if (journalOpen || songOpen || busy) return;
      if (e.key === 'Escape' && soundOpen) { setSoundOpen(false); return; }
      if (e.key === 'p' || e.key === 'P' || (e.key === 'Escape' && !paused)) { setPaused(!paused); return; }
      // Before the choice, the beats have their own keys.
      if (paused || !choosing) return;
      const k = e.key.toLowerCase();
      if (k === 'j') { setJournalOpen(true); return; }
      if (k === 's') { setSoundOpen((o) => !o); return; }
      if (k === 'v') { setPeek((p) => !p); return; }
      const n = Number(e.key);
      if (n >= 1 && n <= choices.length && !pending) {
        setPeek(false);
        // Act on the choice itself, not on a button that may still be animating in or out.
        const el = document.querySelector<HTMLButtonElement>(`[data-choice="${choices[n - 1].id}"]`);
        el?.focus();
        const r = el?.getBoundingClientRect();
        void choose(choices[n - 1], r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [choices, pending, paused, journalOpen, songOpen, busy, choosing, soundOpen, setPaused, setJournalOpen, choose]);

  return (
    <div className={`screen story-screen panel-${panelSide} node-${scene.nodeId} mood-${state.mood} ${peek ? 'peek' : ''} ${scene.isEnding ? 'is-ending' : ''} ${songPending ? 'song-pending' : ''} beat-${choosing ? 'choose' : beat} ${busy ? 'busy' : ''}`}>
      {/* Air you can see: mist, dust, and light drifting through the place. */}
      <div className="scene-air" aria-hidden="true">
        {(AIR[scene.nodeId] ?? []).map(([name, opacity]) => <FxClip key={`${scene.nodeId}-${name}`} name={name} opacity={opacity} />)}
      </div>
      <header className="top-bar">
        <div className="hud" aria-label="Progress">
          <Meter label="Trust" value={hud.trust} kind="trust" />
          <Meter label="Resonance" value={hud.resonance} kind="resonance" />
        </div>
        <Banner title={scene.title} kicker={`Scene ${scene.sceneNumber} of ${scene.totalScenes}`} animateKey={sceneKey} />
        <nav className="top-actions" aria-label="Game">
          <button type="button" className="icon-btn" aria-expanded={soundOpen} aria-label="Sound settings" title="Sound (S)" onClick={() => setSoundOpen(!soundOpen)}>♪</button>
          <button type="button" className="icon-btn" aria-label="Journal" title="Journal (J)" onClick={() => setJournalOpen(true)}>✎</button>
          <button type="button" className="icon-btn" aria-pressed={peek} aria-label={peek ? 'Show the story' : 'View the scene'} title="View scene (V)" onClick={() => setPeek(!peek)}>{peek ? '☰' : '◉'}</button>
          <button type="button" className="icon-btn" aria-label="Pause" title="Pause (P)" onClick={() => setPaused(true)}>❚❚</button>
          <span className="journey-progress" role="progressbar" aria-label="Journey progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={journeyProgress}>
            {journeyProgress}%
          </span>
        </nav>
      </header>

      <AnimatePresence>
        {feedback && !peek && choosing && (
          <motion.p key={`fb-${sceneKey}`} className="feedback" role="status"
            initial={{ opacity: 0, y: -18, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.6, delay: 0.5, ease: [0.2, 0.9, 0.3, 1.3] }}>
            <span aria-hidden="true">✦</span> {feedback}
          </motion.p>
        )}
      </AnimatePresence>

      <SoundPanel open={soundOpen} onClose={() => setSoundOpen(false)} />

      {!choosing && !busy && beats && (
        <>
          {beat === 'arrive' && <ArriveCard key={`arrive-${sceneKey}`} text={beats.arrive} onDone={() => setBeat(beats.talk ? 'talk' : beats.memory ? 'memory' : 'choose')} />}
          {beat === 'talk' && beats.talk && <Dialogue key={`talk-${sceneKey}`} talk={beats.talk} onDone={() => setBeat(beats.memory ? 'memory' : 'choose')} />}
          {beat === 'memory' && beats.memory && <MemoryFlash key={`memory-${sceneKey}`} memory={beats.memory} onDone={() => setBeat('choose')} />}
          <button type="button" className="mini beat-skip" onClick={() => setBeat('choose')}>Skip to the choice</button>
        </>
      )}

      <AnimatePresence mode="wait">
        {choosing && <motion.section
          key={sceneKey} className="story-panel parchment" aria-label="Story"
          initial={{ opacity: 0, y: 60, rotateX: -18 }} animate={{ opacity: 1, y: 0, rotateX: 0 }} exit={{ opacity: 0, y: 40, rotateX: 14 }}
          transition={{ duration: 0.6, ease: [0.2, 0.9, 0.25, 1] }}
        >
          <span className="parchment-corner tl" aria-hidden="true" /><span className="parchment-corner tr" aria-hidden="true" />
          <span className="parchment-corner bl" aria-hidden="true" /><span className="parchment-corner br" aria-hidden="true" />
          <Prose text={scene.text} sceneKey={sceneKey} />
          <p className="atmosphere" key={`atm-${state.mood}`}><span aria-hidden="true">♪</span> {scene.atmosphereLine}</p>

          {choices.length > 0 && (
            <div className={`choices choices-${choices.length}`} role="group" aria-label={scene.nodeId === 'S4' ? 'Choose a future for Lumen' : 'What do you do?'}>
              {choices.map((c, i) => (
                <ChoiceButton key={c.id} choice={c} index={i} disabled={pending} onChoose={(choice, at) => void choose(choice, at)} />
              ))}
            </div>
          )}
          {pending && <p className="forming" role="status">The next echo is forming…</p>}

          {scene.isEnding && beats?.after && <p className="ending-after">{beats.after}</p>}
          {scene.isEnding && endingEpilogue && <p className="ending-epilogue">{endingEpilogue}</p>}
          {scene.isEnding && (
            <>
              <div className="journey-complete" role="status">
                <span className="journey-complete-kicker">Journey complete</span>
                <strong>Congratulations, {state.motifName}</strong>
                <div className="ending-stats" aria-label="Final journey scores">
                  <span><b>{state.trust}</b> Trust</span>
                  <span><b>{state.resonance}</b> Resonance</span>
                </div>
                <div className="achievement-badges" aria-label="Achievement badges">
                  {getEndingBadges(state).map((badge) => (
                    <div className="achievement-badge" key={badge.name} title={badge.name}>
                      <span className="badge-icon" aria-hidden="true">{badge.icon}</span>
                      <span>{badge.name}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="row center ending-actions">
                <button type="button" className="btn btn-night" onClick={openSong}>♪ Hear your song again</button>
                <button type="button" className="btn btn-primary" onClick={() => void openJourney()}>View your journey card</button>
                <button type="button" className="mini" onClick={replay}>Play again</button>
              </div>
            </>
          )}
          <p className="motif-line" title="Your motif and the arrangement around it">
            <span aria-hidden="true">♪</span> <b>{state.motifName}</b> <span>{MOTIFS[state.motifId].noteNames}</span>
            <i>{soundMode === 'quiet' ? 'Shown' : 'Playing'}: {view.musicLabel}</i>
          </p>
        </motion.section>}
      </AnimatePresence>

      <footer className="status-bar">
        <span>Saved at this scene.</span>
        <span>Music and visual signals describe each event.</span>
        <span className="keys" aria-hidden="true">1–3 choose · S sound · J journal · V view · P pause</span>
      </footer>

      <Journal />
      <PauseOverlay />
    </div>
  );
}
