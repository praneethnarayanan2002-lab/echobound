import { useEffect, useMemo, useState } from 'react';
import { audio } from '../audio/engine';
import type { InstrumentId, MusicPlan } from '../shared/music';
import { useGame } from '../state/store';

const LABEL: Record<InstrumentId, string> = { bell: 'Bell', pad: 'Pad', pulse: 'Pulse' };

/**
 * The arrangement as a picture: one row per instrument, sixteen beats across, a mark where
 * each note begins. The current beat is lit as it passes. With sound off this is how the
 * music is read; with reduced motion it is a still diagram.
 */
export function BeatStrip({ plan }: { plan: MusicPlan }) {
  const reduced = useGame((s) => s.settings.reducedMotion);
  const [beat, setBeat] = useState(-1);

  useEffect(() => {
    if (reduced) { setBeat(-1); return; }
    return audio.beats.on((b) => setBeat(b.beat));
  }, [reduced]);

  const rows = useMemo(() => plan.tracks.map((t) => {
    const cells = Array.from({ length: 16 }, () => 0);
    for (const e of t.events) cells[Math.min(15, Math.floor(e.beat))] = Math.max(cells[Math.min(15, Math.floor(e.beat))], e.velocity);
    return { id: t.instrumentId, cells, count: t.events.length };
  }), [plan]);

  return (
    <div className="beat-strip" role="img"
      aria-label={`Arrangement: ${rows.map((r) => `${LABEL[r.id]}, ${r.count} notes`).join('; ')}. Four bars at 88 beats per minute.`}>
      {rows.map((r) => (
        <div key={r.id} className={`beat-row beat-${r.id}`}>
          <span className="beat-name">{LABEL[r.id]}</span>
          <span className="beat-cells">
            {r.cells.map((v, i) => (
              <span key={i} className={`beat-cell ${v ? 'on' : ''} ${i === beat ? 'now' : ''} ${i % 4 === 0 ? 'bar' : ''}`} style={v ? { opacity: 0.5 + v * 0.8 } : undefined} />
            ))}
          </span>
        </div>
      ))}
    </div>
  );
}
