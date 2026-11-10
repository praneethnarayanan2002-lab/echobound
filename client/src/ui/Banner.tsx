import { MagicText } from './MagicText';

/** The cream title plaque from the concept art: double rule, corner diamonds, flourishes. */
export function Banner({ title, kicker, level = 1, animateKey }: { title: string; kicker?: string; level?: 1 | 2; animateKey?: string }) {
  const H = level === 1 ? 'h1' : 'h2';
  return (
    <div className="banner-plaque" data-banner>
      <span className="banner-gem banner-gem-l" aria-hidden="true">✦</span>
      <div className="banner-text">
        {kicker && <span className="banner-kicker">{kicker}</span>}
        <H className="banner-title"><MagicText key={animateKey ?? title} text={title} /></H>
      </div>
      <span className="banner-gem banner-gem-r" aria-hidden="true">✦</span>
    </div>
  );
}
