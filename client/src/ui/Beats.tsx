import { useEffect, useMemo, useRef, useState } from 'react';
import { hasAsset } from '../assets';
import { useGame } from '../state/store';
import type { Memory, Talk, TalkLine } from '../state/types';
import { sfx } from '../audio/sfx';
import { backdrop } from '../scene/backdrop';
import { stage } from '../vfx/stage';
import { FxClip } from './FxClip';
import { MagicCircle } from './MagicCircle';
import { portraitFor } from './portraits';

/**
 * The beats before the choice. A place is entered slowly: the player arrives and looks,
 * someone speaks to them, a memory surfaces, and then the story panel and its choice appear.
 * Every beat advances with a click, Enter, or Space, and all of them can be skipped at once.
 */

/** Advance on Enter or Space. Number keys pick a reply when there are any. */
function useAdvanceKeys(onAdvance: () => void, onPick?: (n: number) => void) {
  const paused = useGame((s) => s.paused);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (paused) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onAdvance(); }
      const n = Number(e.key);
      if (onPick && n >= 1 && n <= 3) onPick(n - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
}

/** Arriving: one line over the open painting, and time to look. */
export function ArriveCard({ text, onDone }: { text: string; onDone: () => void }) {
  const reduced = useGame((s) => s.settings.reducedMotion);
  const paused = useGame((s) => s.paused);
  useEffect(() => {
    if (paused) return;
    const id = window.setTimeout(onDone, reduced ? 2600 : 5200);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused, text]);
  useAdvanceKeys(onDone);
  return (
    <button type="button" className="arrive-card" onClick={onDone} aria-label={`${text} Continue.`}>
      <span className="arrive-rule" aria-hidden="true" />
      <span className="arrive-text">{text}</span>
      <span className="beat-hint" aria-hidden="true">Click or press Enter</span>
    </button>
  );
}

/** Text that types itself. Returns what to show and whether it is complete. */
function useTyped(text: string, speed = 26): { shown: string; done: boolean; finish: () => void } {
  const reduced = useGame((s) => s.settings.reducedMotion);
  // Progress belongs to one piece of text. A new text starts from nothing in the same render,
  // so a key pressed the instant it appears is never judged against the old text's progress.
  const [state, setState] = useState({ text, n: 0 });
  const n = reduced ? text.length : state.text === text ? state.n : 0;
  useEffect(() => {
    if (n >= text.length) return;
    const ch = text[n - 1] ?? '';
    const id = window.setTimeout(() => setState({ text, n: n + 1 }), /[.!?]/.test(ch) ? speed * 9 : /[,;:]/.test(ch) ? speed * 4 : speed);
    return () => window.clearTimeout(id);
  }, [n, text, speed]);
  return { shown: text.slice(0, n), done: n >= text.length, finish: () => setState({ text, n: text.length }) };
}

/** A conversation: lines, one moment where the player answers, the reply to that, and a close. */
export function Dialogue({ talk, onDone }: { talk: Talk; onDone: () => void }) {
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  // The whole exchange in order. `null` marks the point where the player answers.
  const script = useMemo<(TalkLine | null)[]>(() => {
    const s: (TalkLine | null)[] = [...talk.lines];
    if (talk.replies.length) { s.push(null); s.push(picked === null ? talk.replies[0].response : talk.replies[picked].response); }
    return [...s, ...talk.closing];
  }, [talk, picked]);
  const line = script[step];
  const asking = line === null;
  const speaker = asking ? talk.lines[talk.lines.length - 1] : line;
  const typed = useTyped(asking ? '' : line?.text ?? '');
  // While the player answers, it is the traveler's face that shows.
  const face = asking && hasAsset('portraits', 'traveler-neutral') ? { speaker: 'traveler', mood: 'neutral' } : speaker;
  const portrait = face ? portraitFor(face.speaker, face.mood) : null;

  const advance = () => {
    if (asking) return;
    if (!typed.done) { typed.finish(); return; }
    if (step + 1 >= script.length) onDone(); else setStep(step + 1);
  };
  const pick = (i: number) => { if (asking && talk.replies[i]) { setPicked(i); setStep(step + 1); } };
  useAdvanceKeys(advance, pick);

  if (!speaker) return null;
  const narration = speaker.speaker === 'narrator' && !asking;
  return (
    <div className={`dialogue speaker-${speaker.speaker} ${narration ? 'narration' : ''}`} onClick={advance} role="group" aria-label="Conversation">
      {portrait && !narration && (
        <div className={`portrait ${portrait.painted ? 'painted' : 'from-sprite'} ${asking ? 'answering' : ''}`} key={portrait.url} aria-hidden="true">
          <img src={portrait.url} alt="" draggable={false} />
        </div>
      )}
      <div className="dialogue-box parchment">
        {!narration && (asking || speaker.name) && <p className="dialogue-name">{asking ? 'You' : speaker.name}</p>}
        {asking ? (
          <div className="replies" role="group" aria-label="Your answer">
            <p className="replies-prompt">You answer:</p>
            {talk.replies.map((r, i) => (
              <button key={i} type="button" className="reply" onClick={(e) => { e.stopPropagation(); pick(i); }} autoFocus={i === 0}>
                <span className="reply-key" aria-hidden="true">{i + 1}</span>{r.label}
              </button>
            ))}
          </div>
        ) : (
          <p className="dialogue-text" aria-live="polite" aria-label={line?.text}>
            <span aria-hidden="true">{typed.shown}</span>
            {typed.done && <span className="dialogue-next" aria-hidden="true">▾</span>}
          </p>
        )}
      </div>
    </div>
  );
}

const MEMORY_PLATE: Record<string, string> = { station: 'station', grove: 'grove', bridge: 'bridge', tower: 'tower', bell: 'bell' };
/** Whose face a memory holds, where it holds one. */
const MEMORY_FACE: Record<string, string> = { grove: 'mother-gentle-smile', tower: 'mother-singing', bell: 'mother-singing' };

/**
 * A memory. It does not cut in: the lantern answers first. A circle is inscribed around it,
 * light gathers, and the past opens outward from the lantern like a door of light, until the
 * whole screen is the place as it was. When it ends it folds back into the lantern.
 */
export function MemoryFlash({ memory, onDone }: { memory: Memory; onDone: () => void }) {
  const reduced = useGame((s) => s.settings.reducedMotion);
  const paused = useGame((s) => s.paused);
  /** gather: the circle forms. open: the past spreads from the lantern. Then the lines, then closing. */
  const [phase, setPhase] = useState<'gather' | 'open' | 'closing'>(reduced ? 'open' : 'gather');
  const [shown, setShown] = useState(0);
  const video = useRef<HTMLVideoElement>(null);
  // The lantern is where it opens from. Fixed at the moment the memory begins.
  const origin = useMemo(() => {
    const at = backdrop.anchor('lantern');
    return { x: Math.round(at.x), y: Math.round(at.y) };
  }, []);
  const painted = hasAsset('memory', memory.place);
  // The station memory is in the opening film itself: the mother, the lantern, the blossoms.
  const film = memory.place === 'station' && !reduced;
  const clip = hasAsset('fx', 'memory-mother');
  const face = MEMORY_FACE[memory.place] && hasAsset('portraits', MEMORY_FACE[memory.place]) ? MEMORY_FACE[memory.place] : null;
  const image = painted ? `/art/memory-${memory.place}.webp` : `/art/${MEMORY_PLATE[memory.place] ?? 'station'}-960.webp`;

  const leave = () => { if (phase !== 'closing') { setPhase('closing'); sfx.shimmer(6); window.setTimeout(onDone, reduced ? 700 : 1500); } };
  const advance = () => {
    if (phase === 'gather') { setPhase('open'); return; }
    if (phase === 'closing') return;
    if (shown < memory.lines.length) setShown(shown + 1); else leave();
  };
  useAdvanceKeys(advance);
  // Once the past covers the screen, the scene underneath stops drawing until it closes.
  useEffect(() => {
    if (phase !== 'open') { stage.suspend(false); return; }
    const id = window.setTimeout(() => stage.suspend(true), 2500);
    return () => { window.clearTimeout(id); stage.suspend(false); };
  }, [phase]);
  useEffect(() => {
    if (phase !== 'gather') return;
    sfx.shimmer(12);
    backdrop.pose('traveler', 'playing', 4);
    const id = window.setTimeout(() => setPhase('open'), 1900);
    return () => window.clearTimeout(id);
  }, [phase]);
  useEffect(() => {
    if (paused || phase !== 'open') return;
    // The first line waits for the past to finish opening.
    const id = window.setTimeout(advance, shown === 0 ? (reduced ? 900 : 2700) : 4800);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, paused, phase]);
  useEffect(() => {
    const v = video.current;
    if (!v || phase !== 'open') return;
    // The art pack's own cut of the memory if it has one; otherwise those seconds of the intro.
    const from = clip ? 0.1 : 10.4, to = clip ? 4.7 : 14.5;
    const start = () => { v.currentTime = from; void v.play().catch(() => {}); };
    const hold = () => { if (v.currentTime >= to) v.pause(); };
    if (v.readyState >= 1) start(); else v.addEventListener('loadedmetadata', start, { once: true });
    v.addEventListener('timeupdate', hold);
    return () => v.removeEventListener('timeupdate', hold);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const place = { ['--mx' as string]: `${origin.x}px`, ['--my' as string]: `${origin.y}px` };
  return (
    <div className={`memory phase-${phase} ${painted || film ? 'own-picture' : 'tinted'}`} style={place} onClick={advance} role="group" aria-label="A memory">
      {/* What the lantern does first: a circle, and light drawn into it. */}
      <div className="memory-seal" aria-hidden="true"><MagicCircle part="melody" /></div>
      <div className="memory-motes" aria-hidden="true">{Array.from({ length: 18 }, (_, i) => <i key={i} style={{ ['--a' as string]: `${i * 20}deg`, animationDelay: `${(i % 6) * 0.12}s` }} />)}</div>
      {/* The past, opening outward from the lantern. */}
      <div className="memory-world">
        {film
          ? <video ref={video} className="memory-picture" src={clip ? '/video/memory-mother.mp4' : '/video/intro.mp4'} muted playsInline preload="auto" aria-hidden="true" />
          : <div className="memory-picture" style={{ backgroundImage: `url(${image})` }} aria-hidden="true" />}
        {/* Dust in the light, once the past has finished opening. One layer only. */}
        {shown > 0 && <FxClip name="gold-particles" opacity={0.5} />}
        {face && <img className={`memory-face ${shown >= 2 ? 'in' : ''}`} src={`/art/portraits/${face}.webp`} alt="" draggable={false} aria-hidden="true" />}
        <div className="memory-glow" aria-hidden="true" />
        <div className="memory-petals" aria-hidden="true">{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${-(i * 0.9)}s`, animationDuration: `${7 + (i % 5)}s` }} />)}</div>
        <p className="memory-kicker">A memory</p>
        <div className={`memory-lines ${shown > 0 ? 'has-lines' : ''}`}>
          {memory.lines.map((l, i) => <p key={i} className={i < shown ? 'in' : ''} aria-hidden={i >= shown}>{l}</p>)}
        </div>
      </div>
      {/* The bright edge of the opening. */}
      <div className="memory-ring" aria-hidden="true" />
      <span className="beat-hint" aria-hidden="true">Click or press Enter</span>
    </div>
  );
}
