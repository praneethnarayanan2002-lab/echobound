import { useEffect, useMemo, useRef, useState } from 'react';
import { hasAsset } from '../assets';
import { audio } from '../audio/engine';
import { MOTIFS, NOTE_COLORS } from '../shared/music';
import { useGame } from '../state/store';
import type { TalkLine } from '../state/types';
import { storm } from '../weather/storm';
import { portraitFor } from './portraits';

type Step = { text: string; lit: number; dark?: boolean; helper?: TalkLine; strike?: boolean; stand?: boolean };

/**
 * The low point. On the stair to the bell the storm takes the four notes out of the lantern.
 * Then whoever the traveler helped on the way brings one back each, and the traveler finds
 * the rest. It plays over a dark screen, and the scene changes to the bell chamber behind it.
 */
export function StairScene() {
  const cue = useGame((s) => s.stair);
  const clear = useGame((s) => s.clearStair);
  const paused = useGame((s) => s.paused);
  const reduceFlashes = useGame((s) => s.settings.reduceFlashes);
  const [index, setIndex] = useState(-1);
  const [leaving, setLeaving] = useState(false);
  const covered = useRef(false);

  const steps = useMemo<Step[]>(() => {
    if (!cue) return [];
    const { fall, helpers, rise, stand } = cue.stair;
    const out: Step[] = [
      { text: fall[0], lit: 4 },
      { text: fall[1], lit: 2, strike: true },
      { text: fall[2], lit: 0, strike: true },
      { text: fall[3], lit: 0, dark: true },
      { text: fall[4], lit: 0, dark: true },
    ];
    helpers.forEach((h, i) => out.push({ text: h.text, lit: i + 1, helper: h, dark: true }));
    out.push({ text: rise, lit: 4, dark: helpers.length === 0 });
    out.push({ text: stand, lit: 4, stand: true });
    return out;
  }, [cue]);

  const finish = () => {
    if (leaving || !cue) return;
    if (!covered.current) { covered.current = true; cue.onCovered(); }
    setLeaving(true);
    window.setTimeout(clear, 1000);
  };
  const advance = () => { if (index >= 0 && !leaving) { if (index + 1 >= steps.length) finish(); else setIndex(index + 1); } };

  // Fade to dark, let the scene change behind, then begin.
  useEffect(() => {
    if (!cue) return;
    covered.current = false;
    setIndex(-1); setLeaving(false);
    audio.stopMusic(1.4);
    const id = window.setTimeout(() => { covered.current = true; cue.onCovered(); setIndex(0); }, 900);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cue]);

  // Each step holds long enough to read, sounds what happens in it, then moves on by itself.
  useEffect(() => {
    if (!cue || index < 0 || leaving) return;
    const step = steps[index], before = index > 0 ? steps[index - 1].lit : 4;
    const motif = MOTIFS[cue.motifId].midi;
    const timers: number[] = [];
    if (step.strike) storm.strike({ close: true });
    // Notes that return are heard, one at a time.
    for (let k = before; k < step.lit; k++) timers.push(window.setTimeout(() => audio.chime(motif[k], 0.5), 500 + (k - before) * 800));
    if (step.stand) timers.push(window.setTimeout(() => motif.forEach((m, i) => window.setTimeout(() => audio.chime(m, 0.55), i * 300)), 300));
    if (!paused) {
      const hold = Math.max(3400, step.text.split(' ').length * 330) + Math.max(0, step.lit - before - 1) * 800;
      timers.push(window.setTimeout(advance, hold));
    }
    return () => timers.forEach((t) => window.clearTimeout(t));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, paused, leaving]);

  useEffect(() => {
    if (!cue) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopImmediatePropagation(); advance(); }
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); finish(); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  if (!cue) return null;
  const step = index >= 0 ? steps[index] : null;
  const lit = step ? step.lit : 4;
  const portrait = step?.helper ? portraitFor(step.helper.speaker, step.helper.mood) : null;
  const picture = hasAsset('scenes', 'stair') ? '/art/scene-stair.webp' : '/art/tower-960.webp';
  return (
    <div className={`stair ${leaving ? 'leaving' : ''} ${step?.dark ? 'dark' : ''} ${step?.stand ? 'stand' : ''} ${reduceFlashes ? 'no-flash' : ''}`} onClick={advance} role="group" aria-label="On the stair">
      <div className="stair-picture" style={{ backgroundImage: `url(${picture})` }} aria-hidden="true" />
      {step?.strike && <div key={`strike-${index}`} className="stair-flash" aria-hidden="true" />}
      <div className="stair-lantern" aria-hidden="true">
        <div className="stair-notes">
          {[0, 1, 2, 3].map((k) => <span key={k} className={k < lit ? 'lit' : ''} style={{ color: `#${NOTE_COLORS[k].toString(16).padStart(6, '0')}` }}>♪</span>)}
        </div>
        <img src="/art/prop_lantern.webp" alt="" draggable={false} style={{ filter: `brightness(${0.18 + lit * 0.2}) saturate(${0.3 + lit * 0.18})` }} />
      </div>
      {step && (
        <div className="stair-words" key={index}>
          {portrait && <div className={`portrait small ${portrait.painted ? 'painted' : 'from-sprite'}`} aria-hidden="true"><img src={portrait.url} alt="" draggable={false} /></div>}
          <p aria-live="polite">{step.text}</p>
        </div>
      )}
      <span className="beat-hint" aria-hidden="true">Click or press Enter</span>
      <button type="button" className="mini beat-skip" onClick={(e) => { e.stopPropagation(); finish(); }}>Skip</button>
    </div>
  );
}
