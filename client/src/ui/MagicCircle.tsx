import { useMemo } from 'react';
import { hasAsset } from '../assets';
import type { PartId } from '../audio/song';
import { circleArt } from './circleArt';

/**
 * A turning magic circle for one part of the song: three rings, each at its own speed and
 * direction. `drawn` plays the circle in, as if being inscribed.
 */
export function MagicCircle({ part, className = '', flat = false }: { part: PartId; className?: string; flat?: boolean }) {
  const art = useMemo(() => circleArt(part), [part]);
  const painted = hasAsset('circles', `${part}-outer`) && hasAsset('circles', `${part}-middle`) && hasAsset('circles', `${part}-center`);
  return (
    <div className={`magic-circle part-${part} ${flat ? 'flat' : ''} ${className}`} aria-hidden="true">
      {(['outer', 'middle', 'center'] as const).map((ring) => painted
        ? <img key={ring} className={`mc-ring mc-${ring}`} src={`/art/circles/${part}-${ring}.webp`} alt="" draggable={false} />
        : <div key={ring} className={`mc-ring mc-${ring}`} dangerouslySetInnerHTML={{ __html: art[ring] }} />)}
    </div>
  );
}
