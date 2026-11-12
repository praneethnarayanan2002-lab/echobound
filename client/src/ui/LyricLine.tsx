import { Fragment } from 'react';
import type { SungSyllable } from '../audio/song';

/**
 * One sung line, lettered like the game's title: small capitals filled with the title's own
 * gold. The letters are not printed. Each one flies in from deep in the picture, turning, and
 * lands in its place; a syllable's letters then lift toward the viewer and catch light as it
 * is sung. Everything here moves with transforms and opacity only, so it stays smooth.
 */
export function LyricLine({ syllables, sung, className = '' }: { syllables: SungSyllable[]; sung: number; className?: string }) {
  // Words are kept whole, so a line never breaks inside one.
  const words: { syl: SungSyllable; index: number }[][] = [];
  syllables.forEach((syl, index) => {
    if (syl.wordStart || words.length === 0) words.push([]);
    words[words.length - 1].push({ syl, index });
  });
  let letter = 0;
  return (
    <span className={`lyric ${className}`}>
      {words.map((word, w) => (
        <Fragment key={w}>{w > 0 ? ' ' : ''}<span className="lyric-word">
          {word.map(({ syl, index }) => (
            <span key={index} className={`syl ${index < sung ? 'sung' : ''}`}>
              {Array.from(syl.text).map((ch, k) => {
                const i = letter++;
                // Each letter's own way in: a different side, tilt, and depth, fixed by its place in the line.
                const style = { ['--i' as string]: i, ['--dx' as string]: `${((i * 53) % 9) - 4}em`, ['--ry' as string]: `${((i * 71) % 140) - 70}deg`, ['--rx' as string]: `${((i * 37) % 90) - 20}deg` };
                return <span className="ltr" key={k} style={style} data-text={ch}>{ch}</span>;
              })}
            </span>
          ))}
        </span></Fragment>
      ))}
    </span>
  );
}
