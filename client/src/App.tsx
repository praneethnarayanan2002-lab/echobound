import { useEffect, useRef } from 'react';
import { JourneyScreen } from './screens/JourneyScreen';
import { SetupScreen } from './screens/SetupScreen';
import { SpikePage } from './screens/SpikePage';
import { StoryScreen } from './screens/StoryScreen';
import { TitleScreen } from './screens/TitleScreen';
import { useGame } from './state/store';
import { DebugOverlay, debugExtras } from './ui/DebugOverlay';
import { stage } from './vfx/stage';

const isSpike = new URLSearchParams(window.location.search).has('spike');

function Game() {
  const screen = useGame((s) => s.screen);
  const error = useGame((s) => s.error);
  const boot = useGame((s) => s.boot);
  const clearError = useGame((s) => s.clearError);
  const reducedMotion = useGame((s) => s.settings.reducedMotion);
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => { void boot(); }, [boot]);
  useEffect(() => { void stage.init(host.current!); }, []);
  useEffect(() => {
    debugExtras['scene'] = () => {
      const v = useGame.getState().view;
      return v ? `${v.state.currentNode} v${v.state.stateVersion} (${v.scene.source}/${v.musicSource})` : '-';
    };
    return () => { delete debugExtras['scene']; };
  }, []);

  return (
    <div className={`game-root ${reducedMotion ? 'reduced-motion' : ''}`}>
      <div ref={host} className="vfx-host" />
      <div className="ui-layer">
        {screen === 'title' && <TitleScreen />}
        {screen === 'setup' && <SetupScreen />}
        {screen === 'story' && <StoryScreen />}
        {screen === 'journey' && <JourneyScreen />}
      </div>
      {error && (
        <div className="toast" role="alert">
          <span>{error}</span>
          <button type="button" className="mini" onClick={clearError}>Dismiss</button>
        </div>
      )}
      <DebugOverlay />
    </div>
  );
}

export default function App() {
  return isSpike ? <SpikePage /> : <Game />;
}
