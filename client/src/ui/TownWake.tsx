import { useEffect, useRef, useState } from 'react';
import { TownWakeRenderer, type WakeScene } from '../three/townWakeRenderer';
import { WAKE_BEATS, wakeProgress } from '../shared/townWake';

/** Painted layers stay registered to one camera and the score's clock. The original title/film are separate. */
export function TownWake({ scene, clock, shown, active = true, reducedMotion = false, reduceFlashes = false, groups = false }: {
  scene: WakeScene; clock: () => number; shown: boolean; active?: boolean; reducedMotion?: boolean; reduceFlashes?: boolean;
  /** Light the windows in scattered groups instead of from the bell tower (the Remix ending). */
  groups?: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const live = useRef({ clock, shown, active });
  useEffect(() => { live.current = { clock, shown, active }; }, [clock, shown, active]);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let renderer: TownWakeRenderer | null = null, raf = 0, dead = false;
    setFailed(false); setReady(false);
    const failure = () => { if (!dead) setFailed(true); };
    const lost = (event: Event) => { event.preventDefault(); failure(); };
    el.addEventListener('webglcontextlost', lost);
    try {
      renderer = new TownWakeRenderer(el, scene, reducedMotion, reduceFlashes, groups);
      void renderer.loaded.then(() => { if (!dead) { renderer?.draw(live.current.clock()); setReady(true); } }, failure);
    } catch { failure(); }
    const frame = () => {
      if (dead) return;
      raf = requestAnimationFrame(frame);
      const state = live.current;
      if (!state.active || !state.shown) return;
      const beat = state.clock();
      // Reveal and caption are also clock-driven, so pausing holds the complete street composition.
      if (host.current) {
        const p = wakeProgress(beat, scene === 'street' ? WAKE_BEATS.street : WAKE_BEATS.town, 1);
        host.current.style.opacity = String(p * p * (3 - 2 * p));
        host.current.style.setProperty('--wake-caption', String(wakeProgress(beat, WAKE_BEATS.people[3] + 1, 1.5)));
      }
      renderer?.draw(beat);
    };
    raf = requestAnimationFrame(frame);
    return () => { dead = true; cancelAnimationFrame(raf); el.removeEventListener('webglcontextlost', lost); renderer?.dispose(); };
  }, [scene, reducedMotion, reduceFlashes, groups]);
  const final = failed ? (scene === 'street' ? 'townsfolk' : 'town-lit') : (scene === 'street' ? 'street-closed' : 'town-dark');
  return <div ref={host} className={`town-response ${scene} ${shown ? 'shown' : ''}`} aria-hidden="true">
    <img src={`/art/scene-${final}.webp`} className="town-response-fallback" alt="" draggable={false} />
    <canvas ref={canvas} className={ready && !failed ? 'ready' : ''} />
    {scene === 'street' && <p className="town-response-caption">All over Lumen, people step outside and look up.</p>}
  </div>;
}
