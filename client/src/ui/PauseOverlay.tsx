import { useEffect, useRef } from 'react';
import { useGame, type Quality } from '../state/store';

export function PauseOverlay() {
  const paused = useGame((s) => s.paused);
  const setPaused = useGame((s) => s.setPaused);
  const settings = useGame((s) => s.settings);
  const setSetting = useGame((s) => s.setSetting);
  const replay = useGame((s) => s.replay);
  const resumeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => { if (paused) resumeRef.current?.focus(); }, [paused]);
  if (!paused) return null;

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Paused">
      <div className="sheet pause">
        <h2>Paused</h2>
        <p className="muted">There are no timed decisions. Take as long as you like.</p>
        <label className="check"><input type="checkbox" checked={settings.reducedMotion} onChange={(e) => setSetting('reducedMotion', e.target.checked)} /> Reduce motion</label>
        <label className="check"><input type="checkbox" checked={settings.reduceFlashes} onChange={(e) => setSetting('reduceFlashes', e.target.checked)} /> Reduce flashes (lightning becomes a soft glow)</label>
        <label className="field">
          <span className="field-label">Effects quality</span>
          <select value={settings.quality} onChange={(e) => setSetting('quality', e.target.value as Quality)}>
            <option value="auto">Auto</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option>
          </select>
        </label>
        <div className="row">
          <button ref={resumeRef} type="button" className="btn btn-primary" onClick={() => setPaused(false)}>Resume</button>
          <button type="button" className="btn" onClick={() => { setPaused(false); replay(); }}>Start a new journey</button>
        </div>
      </div>
    </div>
  );
}
