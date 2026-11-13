import { useEffect, useRef, useState } from 'react';
import { audio } from './audio/engine';
import { soundtrack } from './audio/soundtrack';
import { backdrop } from './scene/backdrop';
import { Foreground } from './scene/Foreground';
import { SCENES, type SceneId } from './scene/scenes';
import { IntroScreen } from './screens/IntroScreen';
import { JourneyScreen } from './screens/JourneyScreen';
import { SetupScreen } from './screens/SetupScreen';
import { SpikePage } from './screens/SpikePage';
import { StoryScreen } from './screens/StoryScreen';
import { TitleScreen } from './screens/TitleScreen';
import { useGame } from './state/store';
import { DebugOverlay, debugExtras } from './ui/DebugOverlay';
import { Montage } from './ui/Montage';
import { LineCeremony } from './ui/LineCeremony';
import { SongPerformance } from './ui/SongPerformance';
import { StairScene } from './ui/StairScene';
import { enterScene, installDirector } from './vfx/director';
import { stage } from './vfx/stage';
import { clouds } from './weather/clouds';
import { lightning } from './weather/lightning';
import { rain } from './weather/rain';
import { storm } from './weather/storm';

// The music test page (`?spike`) and the debug panel (the ` key) exist only in development builds.
const isSpike = import.meta.env.DEV && new URLSearchParams(window.location.search).has('spike');

// Development only: a handle on the live singletons for inspection from the console.
if (import.meta.env.DEV) {
  (window as unknown as Record<string, unknown>).__echobound = { backdrop, stage, audio, soundtrack, storm, rain, clouds, lightning, game: useGame };
}

function useTall(): boolean {
  const [tall, setTall] = useState(() => window.innerWidth / window.innerHeight < 1.3);
  useEffect(() => {
    const on = () => setTall(window.innerWidth / window.innerHeight < 1.3);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return tall;
}

function Game() {
  const screen = useGame((s) => s.screen);
  const view = useGame((s) => s.view);
  const error = useGame((s) => s.error);
  const boot = useGame((s) => s.boot);
  const clearError = useGame((s) => s.clearError);
  const reducedMotion = useGame((s) => s.settings.reducedMotion);
  const reduceFlashes = useGame((s) => s.settings.reduceFlashes);
  const quality = useGame((s) => s.settings.quality);
  const paused = useGame((s) => s.paused);
  const needsResume = useGame((s) => s.needsResume);
  const setNeedsResume = useGame((s) => s.setNeedsResume);
  const host = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const tall = useTall();

  const sceneId: SceneId =
    screen === 'title' || screen === 'intro' ? (tall ? 'titleTall' : 'title') : screen === 'setup' ? 'setup' : screen === 'journey' ? 'journey' : (view?.state.currentNode ?? 'title');

  useEffect(() => { void boot(); }, [boot]);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    void stage.init(host.current!).then(() => backdrop.init(root.current!)).then(() => { storm.install(root.current!); installDirector(); setReady(true); });
  }, []);
  // Who stands in the scene follows the committed story state.
  useEffect(() => {
    const st = screen === 'story' ? view?.state : undefined;
    backdrop.flags = { keeperJoined: !!st?.keeperJoined, mothRescued: !!st?.mothRescued, crystalBorrowed: !!st?.crystalBorrowed };
  }, [screen, view]);
  useEffect(() => {
    backdrop.show(sceneId);
    if (ready) enterScene(sceneId, screen === 'story' ? useGame.getState().view : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sceneId, ready]);
  useEffect(() => { backdrop.setMood(screen === 'story' && view ? view.state.mood : null); }, [screen, view]);
  useEffect(() => { storm.reduceFlashes = reduceFlashes; }, [reduceFlashes]);
  useEffect(() => {
    // Reduced motion: static camera, no shake or time-slow, and only a sprinkle of particles.
    backdrop.still = reducedMotion;
    stage.calm = reducedMotion;
    stage.minimal = reducedMotion;
    // Effects quality: a fixed tier, or 'auto', which starts high and steps down if frames run long.
    stage.autoTier = quality === 'auto';
    stage.setTier(quality === 'auto' ? stage.tier : quality);
  }, [reducedMotion, quality, ready]);
  // Pause holds the world still.
  useEffect(() => { stage.frozen = paused; }, [paused]);
  // On phones the scene sits above the text instead of behind it.
  useEffect(() => { backdrop.frameH = tall && screen === 'story' ? 0.5 : 1; }, [tall, screen]);
  // Leaving the tab suspends sound. Coming back resumes it with a fade, or asks if the browser will not.
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) void audio.background();
      else void audio.foreground().then((ok) => setNeedsResume(!ok));
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [setNeedsResume]);
  useEffect(() => {
    debugExtras['scene'] = () => {
      const v = useGame.getState().view;
      return v ? `${v.state.currentNode} v${v.state.stateVersion} (${v.scene.source}/${v.musicSource})` : '-';
    };
    return () => { delete debugExtras['scene']; };
  }, []);

  return (
    <div ref={root} className={`game-root scene-${sceneId} ${reducedMotion ? 'reduced-motion' : ''} ${tall && screen === 'story' ? 'tall-story' : ''}`}>
      <div ref={host} className="vfx-host" />
      <Foreground kind={SCENES[sceneId].foreground} sceneKey={sceneId} />
      <div className="scene-vignette" aria-hidden="true" />
      <div className="ui-layer">
        {screen === 'title' && <TitleScreen tall={tall} />}
        {screen === 'intro' && <IntroScreen />}
        {screen === 'setup' && <SetupScreen />}
        {screen === 'story' && view && <StoryScreen tall={tall} />}
        {screen === 'journey' && <JourneyScreen />}
      </div>
      <Montage />
      <LineCeremony />
      <StairScene />
      <SongPerformance />
      {needsResume && (
        <div className="toast" role="status">
          <span>Sound is paused.</span>
          <button type="button" className="mini" onClick={() => void audio.foreground().then((ok) => setNeedsResume(!ok))}>Resume sound</button>
        </div>
      )}
      {error && (
        <div className="toast" role="alert">
          <span>{error}</span>
          <button type="button" className="mini" onClick={clearError}>Dismiss</button>
        </div>
      )}
      {import.meta.env.DEV && <DebugOverlay />}
    </div>
  );
}

export default function App() {
  return isSpike ? <SpikePage /> : <Game />;
}
