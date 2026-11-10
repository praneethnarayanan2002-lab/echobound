import { useEffect, useState } from 'react';
import { useGame } from '../state/store';
import { ChoiceButton } from '../ui/ChoiceButton';
import { Journal } from '../ui/Journal';
import { PauseOverlay } from '../ui/PauseOverlay';
import { Prose } from '../ui/Prose';
import { SoundPanel } from '../ui/SoundPanel';

export function StoryScreen() {
  const view = useGame((s) => s.view)!;
  const pending = useGame((s) => s.pending);
  const feedback = useGame((s) => s.feedback);
  const paused = useGame((s) => s.paused);
  const journalOpen = useGame((s) => s.journalOpen);
  const choose = useGame((s) => s.choose);
  const setPaused = useGame((s) => s.setPaused);
  const setJournalOpen = useGame((s) => s.setJournalOpen);
  const openJourney = useGame((s) => s.openJourney);
  const [drawer, setDrawer] = useState(false);
  const { scene, choices, state } = view;
  const sceneKey = `${view.runId}-${state.stateVersion}`;

  // Keyboard: 1/2/3 pick a choice, J journal, P or Escape pause.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) return;
      if (journalOpen) return;
      if (e.key === 'p' || e.key === 'P' || (e.key === 'Escape' && !paused)) { setPaused(!paused); return; }
      if (paused) return;
      if (e.key === 'j' || e.key === 'J') { setJournalOpen(true); return; }
      const n = Number(e.key);
      if (n >= 1 && n <= choices.length && !pending) {
        const el = document.querySelector<HTMLButtonElement>(`[data-choice="${choices[n - 1].id}"]`);
        el?.focus();
        el?.click();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [choices, pending, paused, journalOpen, setPaused, setJournalOpen]);

  return (
    <div className={`screen story-screen node-${scene.nodeId} mood-${state.mood} ${drawer ? 'drawer-open' : ''}`}>
      <header className="top-bar">
        <span className="brand">ECHOBOUND</span>
        <h1 className="scene-title" aria-live="polite">
          <span className="scene-count">Scene {scene.sceneNumber} of {scene.totalScenes}</span>
          <span className="scene-name">{scene.title}</span>
        </h1>
        <nav className="top-actions" aria-label="Game">
          <button type="button" className="mini drawer-toggle" aria-expanded={drawer} onClick={() => setDrawer(!drawer)}>♪ Sound</button>
          <button type="button" className="mini" onClick={() => setJournalOpen(true)}>Journal</button>
          <button type="button" className="mini" onClick={() => setPaused(true)}>Pause</button>
        </nav>
      </header>

      <div className="story-layout">
        <section className="story-panel" aria-label="Story">
          {feedback && <p className="feedback" role="status" key={`fb-${sceneKey}`}>{feedback}</p>}
          <Prose text={scene.text} sceneKey={sceneKey} />
          <p className="atmosphere" key={`atm-${sceneKey}-${state.mood}`}>♪ {scene.atmosphereLine}</p>

          {choices.length > 0 && (
            <div className="choices" role="group" aria-label={scene.nodeId === 'S4' ? 'Choose a future for Lumen' : 'What do you do?'}>
              {choices.map((c, i) => (
                <ChoiceButton key={c.id} choice={c} index={i} disabled={pending} onChoose={(choice, at) => void choose(choice, at)} />
              ))}
            </div>
          )}
          {pending && <p className="forming" role="status">The next echo is forming…</p>}

          {scene.isEnding && (
            <div className="row center ending-actions">
              <button type="button" className="btn btn-primary" onClick={() => void openJourney()}>View your journey card</button>
            </div>
          )}
        </section>

        <SoundPanel />
      </div>

      <footer className="status-bar">
        <span>Saved at this scene.</span>
        <span>Music and visual signals describe each event.</span>
        <span className="keys" aria-hidden="true">1–3 choose · J journal · P pause</span>
      </footer>

      <Journal />
      <PauseOverlay />
    </div>
  );
}
