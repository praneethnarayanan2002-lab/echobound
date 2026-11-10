import { useEffect, useMemo, useState } from 'react';
import { useGame } from '../state/store';

/** Story prose revealed word by word. Click or press Enter/Space to show it all at once. */
export function Prose({ text, sceneKey, onDone }: { text: string; sceneKey: string; onDone?: () => void }) {
  const reduced = useGame((s) => s.settings.reducedMotion);
  const paused = useGame((s) => s.paused);
  const words = useMemo(() => text.split(/\s+/), [text]);
  const [shown, setShown] = useState(reduced ? words.length : 0);

  useEffect(() => { setShown(reduced ? words.length : 0); }, [sceneKey, reduced, words.length]);

  useEffect(() => {
    if (shown >= words.length) { onDone?.(); return; }
    if (paused) return;
    const last = words[shown - 1] ?? '';
    const delay = /[.!?]["”]?$/.test(last) ? 230 : /[,;:]$/.test(last) ? 120 : 55;
    const id = window.setTimeout(() => setShown((n) => n + 1), delay);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, words, paused]);

  const done = shown >= words.length;
  return (
    <p
      className={`prose ${done ? 'prose-done' : ''}`}
      onClick={() => setShown(words.length)}
      aria-label={text}
    >
      {words.map((w, i) => (
        <span key={`${sceneKey}-${i}`} className={i < shown ? 'word word-in' : 'word'} aria-hidden="true">{w} </span>
      ))}
    </p>
  );
}
