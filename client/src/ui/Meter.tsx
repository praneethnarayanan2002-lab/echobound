import { useEffect, useRef, useState } from 'react';
import { stage } from '../vfx/stage';
import { meterSparks } from '../vfx/director';

/**
 * A score vessel: a glass tube that fills with liquid light. The label and number carry
 * the value, so color is never the only signal. It flares when the value rises.
 */
export function Meter({ label, value, max = 3, kind }: { label: string; value: number; max?: number; kind: 'trust' | 'resonance' }) {
  const prev = useRef(value);
  const [rising, setRising] = useState(false);
  const [full, setFull] = useState(false);
  useEffect(() => {
    if (value > prev.current) {
      const isFull = value >= max;
      setRising(true);
      if (isFull) {
        setFull(true);
        // The world feels it — screenshake + hitpause on a full meter
        stage.shake(5);
        stage.hitPause(60);
        meterSparks(kind);
      }
      const id = window.setTimeout(() => { setRising(false); setFull(false); }, isFull ? 700 : 1400);
      prev.current = value;
      return () => window.clearTimeout(id);
    }
    prev.current = value;
  }, [value, max, kind]);

  return (
    <div className={`meter meter-${kind} ${rising ? 'meter-rising' : ''} ${full ? 'meter-full' : ''}`} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}>
      <span className="meter-icon" aria-hidden="true">{kind === 'trust' ? '♥' : '◈'}</span>
      <div className="meter-main">
        <div className="meter-head">
          <span className="meter-label">{label}</span>
          <span className="meter-value">{value} / {max}</span>
        </div>
        <div className="meter-vessel" data-meter={kind}>
          <div className="meter-liquid" style={{ width: `${(value / max) * 100}%` }}><span className="meter-shine" /></div>
          {Array.from({ length: max - 1 }, (_, i) => <span key={i} className="meter-tick" style={{ left: `${((i + 1) / max) * 100}%` }} />)}
        </div>
      </div>
    </div>
  );
}
