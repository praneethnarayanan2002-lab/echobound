import { motion } from 'framer-motion';
import { useGame } from '../state/store';

/**
 * Lettering that arrives as light: each glyph rises out of a blur with a gold flare,
 * then settles. Screen readers get the plain string once.
 */
export function MagicText({ text, className = '', delay = 0, step = 0.035, as = 'span' }: {
  text: string; className?: string; delay?: number; step?: number; as?: 'span' | 'div';
}) {
  const reduced = useGame((s) => s.settings.reducedMotion);
  const Tag = as;
  if (reduced) return <Tag className={className}>{text}</Tag>;
  const words = text.split(' ');
  let n = 0;
  return (
    <Tag className={`magic-text ${className}`} aria-label={text}>
      {words.map((word, wi) => (
        <span key={wi} className="magic-word" aria-hidden="true">
          {Array.from(word).map((ch) => {
            const i = n++;
            return (
              <motion.span
                key={i}
                className="magic-letter"
                initial={{ opacity: 0, y: 12, scale: 1.25, filter: 'blur(7px)' }}
                animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
                transition={{ duration: 0.55, delay: delay + i * step, ease: [0.2, 0.9, 0.25, 1] }}
                style={{ animationDelay: `${delay + i * step}s` }}
              >
                {ch}
              </motion.span>
            );
          })}
          {wi < words.length - 1 ? ' ' : ''}
        </span>
      ))}
    </Tag>
  );
}
