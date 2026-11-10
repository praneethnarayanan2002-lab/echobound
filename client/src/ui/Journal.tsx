import { useEffect, useRef } from 'react';
import { useGame } from '../state/store';

export function Journal() {
  const view = useGame((s) => s.view);
  const open = useGame((s) => s.journalOpen);
  const setOpen = useGame((s) => s.setJournalOpen);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  if (!open || !view) return null;
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Journal" onClick={() => setOpen(false)}>
      <div className="sheet journal" onClick={(e) => e.stopPropagation()}>
        <h2>Journal</h2>
        <p className="journal-motif">Your motif: <b>{view.state.motifName}</b></p>
        {view.journal.length === 0 && <p className="muted">Nothing written yet. Your choices will appear here.</p>}
        <ol>
          {view.journal.map((e, i) => (
            <li key={i}><b>{e.title}</b><span>{e.text}</span></li>
          ))}
        </ol>
        <button ref={closeRef} type="button" className="btn" onClick={() => setOpen(false)}>Close</button>
      </div>
    </div>
  );
}
