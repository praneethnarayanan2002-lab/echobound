import { hasAsset } from '../assets';
import { useGame } from '../state/store';

/**
 * A short clip of light on black, laid over the picture so only the light shows. Used for
 * drifting gold dust, rays, embers, fog, and bursts. Renders nothing when the clip is not in
 * the art pack, or when motion is reduced.
 */
export function FxClip({ name, loop = true, opacity = 1, className = '' }: { name: string; loop?: boolean; opacity?: number; className?: string }) {
  const reduced = useGame((s) => s.settings.reducedMotion);
  const reduceFlashes = useGame((s) => s.settings.reduceFlashes);
  const flashing = name === 'lightning' || name === 'magic-burst' || name === 'shockwave';
  if (!hasAsset('fx', name) || reduced || (flashing && reduceFlashes)) return null;
  return <video className={`fx-clip ${className}`} src={`/video/fx/${name}.mp4`} autoPlay muted playsInline loop={loop} style={{ opacity }} aria-hidden="true" />;
}
