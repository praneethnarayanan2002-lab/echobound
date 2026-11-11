import { useEffect, useMemo, useRef, useState } from 'react';
import { hasAsset } from '../assets';
import { useGame } from '../state/store';
import type { Memory, Talk, TalkLine } from '../state/types';
import { FxClip } from './FxClip';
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

/** A memory: the place as it was, warm and soft, for a few seconds. */
export function MemoryFlash({ memory, onDone }: { memory: Memory; onDone: () => void }) {
  const reduced = useGame((s) => s.settings.reducedMotion);
  const paused = useGame((s) => s.paused);
  const [shown, setShown] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const painted = hasAsset('memory', memory.place);
  // The station memory is in the opening film itself: the mother, the lantern, the blossoms.
  const film = memory.place === 'station' && !reduced;
  const clip = hasAsset('fx', 'memory-mother');
  const face = MEMORY_FACE[memory.place] && hasAsset('portraits', MEMORY_FACE[memory.place]) ? MEMORY_FACE[memory.place] : null;
  const image = painted ? `/art/memory-${memory.place}.webp` : `/art/${MEMORY_PLATE[memory.place] ?? 'station'}-960.webp`;

  const leave = () => { if (!leaving) { setLeaving(true); window.setTimeout(onDone, 900); } };
  const advance = () => { if (shown < memory.lines.length) setShown(shown + 1); else leave(); };
  useAdvanceKeys(advance);
  useEffect(() => {
    if (paused || leaving) return;
    const id = window.setTimeout(advance, shown === 0 ? 1300 : 4600);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, paused, leaving]);
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    // The art pack's own cut of the memory if it has one; otherwise those seconds of the intro.
    const from = clip ? 0.1 : 10.4, to = clip ? 4.7 : 14.5;
    const start = () => { v.currentTime = from; v.playbackRate = 0.75; void v.play().catch(() => {}); };
    const hold = () => { if (v.currentTime >= to) v.pause(); };
    if (v.readyState >= 1) start(); else v.addEventListener('loadedmetadata', start, { once: true });
    v.addEventListener('timeupdate', hold);
    return () => v.removeEventListener('timeupdate', hold);
  }, []);

  return (
    <div className={`memory ${leaving ? 'leaving' : ''} ${painted || film ? 'own-picture' : 'tinted'}`} onClick={advance} role="group" aria-label="A memory">
      {film
        ? <video ref={video} className="memory-picture" src={clip ? '/video/memory-mother.mp4' : '/video/intro.mp4'} muted playsInline preload="auto" aria-hidden="true" />
        : <div className="memory-picture" style={{ backgroundImage: `url(${image})` }} aria-hidden="true" />}
      <FxClip name="light-rays" opacity={0.55} />
      <FxClip name="gold-particles" opacity={0.6} />
      {face && <img className={`memory-face ${shown >= 2 ? 'in' : ''}`} src={`/art/portraits/${face}.webp`} alt="" draggable={false} aria-hidden="true" />}
      <div className="memory-glow" aria-hidden="true" />
      <div className="memory-petals" aria-hidden="true">{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${-(i * 0.9)}s`, animationDuration: `${7 + (i % 5)}s` }} />)}</div>
      <p className="memory-kicker">A memory</p>
      <div className="memory-lines">
        {memory.lines.map((l, i) => <p key={i} className={i < shown ? 'in' : ''} aria-hidden={i >= shown}>{l}</p>)}
      </div>
      <span className="beat-hint" aria-hidden="true">Click or press Enter</span>
    </div>
  );
}
