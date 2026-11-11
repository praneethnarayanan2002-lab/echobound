import { useEffect, useRef, useState } from 'react';
import { useGame } from '../state/store';

/**
 * A few seconds of film between two places. It covers the scene change, plays silently
 * under the game's own music, and can be skipped with a click or any key.
 */
export function Montage() {
  const montage = useGame((s) => s.montage);
  const clear = useGame((s) => s.clearMontage);
  const ref = useRef<HTMLVideoElement>(null);
  const [phase, setPhase] = useState<'in' | 'on' | 'out'>('in');

  useEffect(() => {
    if (!montage) return;
    setPhase('in');
    const v = ref.current;
    let done = false, covered = false;
    const timers: number[] = [];
    const cover = () => { if (!covered) { covered = true; montage.onCovered(); } };
    const finish = () => {
      if (done) return;
      done = true;
      cover();
      setPhase('out');
      timers.push(window.setTimeout(clear, 650));
    };
    const start = () => {
      if (!v) return finish();
      v.currentTime = montage.start;
      v.play().then(() => { setPhase('on'); timers.push(window.setTimeout(cover, 550)); }).catch(finish);
    };
    const onTime = () => { if (v && v.currentTime >= montage.end) finish(); };
    if (v) {
      v.addEventListener('timeupdate', onTime);
      v.addEventListener('error', finish);
      if (v.readyState >= 2) start(); else v.addEventListener('canplay', start, { once: true });
    }
    // If the film cannot start promptly, the journey does not wait for it.
    timers.push(window.setTimeout(() => { if (!covered && (!v || v.paused)) finish(); }, 2600));
    const skip = () => finish();
    window.addEventListener('keydown', skip);
    return () => {
      window.removeEventListener('keydown', skip);
      v?.removeEventListener('timeupdate', onTime);
      v?.removeEventListener('error', finish);
      timers.forEach((t) => window.clearTimeout(t));
      if (!covered) montage.onCovered();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [montage]);

  if (!montage) return null;
  return (
    <div className={`montage montage-${phase}`} onClick={() => { const v = ref.current; if (v) v.currentTime = montage.end; }} role="presentation">
      <video ref={ref} src={montage.src} muted playsInline preload="auto" aria-hidden="true" />
      <span className="montage-caption">{montage.caption}</span>
      <span className="montage-skip">Click or press a key to skip</span>
    </div>
  );
}
