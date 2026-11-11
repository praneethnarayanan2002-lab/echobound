import { useEffect, useRef } from 'react';
import { audio } from '../audio/engine';
import { stage } from '../vfx/stage';
import { rain } from '../weather/rain';
import { storm } from '../weather/storm';
import { activeThunderCount } from '../weather/thunderAudio';

export const debugExtras: Record<string, () => string | number> = {};

/** Developer overlay: fps, frame time, particles, voices, scheduled events. Toggle with the backquote key. */
export function DebugOverlay({ initiallyOpen = false }: { initiallyOpen?: boolean }) {
  const ref = useRef<HTMLPreElement>(null);
  const open = useRef(initiallyOpen);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '`') {
        open.current = !open.current;
        if (ref.current) ref.current.style.display = open.current ? 'block' : 'none';
      }
    };
    window.addEventListener('keydown', onKey);
    const id = window.setInterval(() => {
      if (!open.current || !ref.current) return;
      const a = audio.debug();
      const lines = [
        `fps        ${stage.fps.toFixed(0)}  (${stage.frameMs.toFixed(1)} ms, worst ${stage.worstMs.toFixed(0)})`,
        `particles  ${stage.ready ? stage.glow.active : 0} / ${stage.ready ? stage.glow.capacity : 0}  tier ${stage.tier}${stage.autoTier ? ' (auto)' : ''}`,
        `audio      ${a.started ? (a.paused ? 'paused' : 'running') : 'not started'}  @ ${a.position}`,
        `loops      ${a.activeLoops}  arrangements ${a.arrangements}`,
        `events     ${a.scheduledEvents} scheduled`,
        `voices     ${a.voices} (est. max)  thunder ${activeThunderCount()}`,
        `storm      ${storm.intensity.toFixed(2)}  wind ${storm.wind.toFixed(2)}  gust ${storm.gust.toFixed(2)}  rain ${rain.count}`,
      ];
      for (const [k, fn] of Object.entries(debugExtras)) lines.push(`${k.padEnd(10)} ${fn()}`);
      ref.current.textContent = lines.join('\n');
    }, 250);
    return () => { window.removeEventListener('keydown', onKey); window.clearInterval(id); };
  }, []);

  return <pre ref={ref} className="debug-overlay" style={{ display: initiallyOpen ? 'block' : 'none' }} aria-hidden="true" />;
}
