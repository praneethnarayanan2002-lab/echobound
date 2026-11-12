/**
 * "The Last Note", as the film of the town waking comes to rest. It arrives like something
 * dreamed. The ribbon of gold light that crossed the town in the film carries on out of the
 * picture: it flies in from the bell tower with a star at its head, and each letter of the
 * title is struck into being as it passes. The ribbon settles under the words as a flourish,
 * the way the game's own title has one. Stars wake around it, notes of music drift up out of
 * the letters, stardust falls, and the whole title floats a little, as if on the sound.
 *
 * Without the film (reduced motion, or no clip) the same title is shown plainly on the last note.
 */
const WORDS = ['The', 'Last', 'Note'];
const FLIGHT = 'M1225 128 C 1010 60, 640 120, 520 300 C 430 440, 600 520, 760 470 C 900 425, 860 300, 720 330 C 520 372, 330 520, 330 600';
const FLOURISH = 'M330 600 C 480 668, 760 560, 980 600 C 1120 626, 1230 640, 1300 596 C 1340 570, 1300 540, 1262 566';
const NOTES = ['♪', '♫', '♩', '♪', '♬', '♫', '♪', '♩', '♫'];
/** A fixed scatter: the same sky every time, but never a grid. */
const spot = (i: number, a: number, b: number) => ((i * a + b) % 100) / 100;

export function LastNoteTitle({ onFilm }: { onFilm: boolean }) {
  if (!onFilm) return <p className="song-last gold-title" data-text="The Last Note" aria-hidden="true">The Last Note</p>;
  let i = 0;
  return (
    <div className="last-note" aria-hidden="true">
      {/* A soft pool of light for the words to rest in. */}
      <div className="last-note-dream" />
      {/* Stars waking around the title. */}
      <div className="last-note-stars">
        {Array.from({ length: 30 }, (_, k) => (
          <i key={k} style={{ left: `${8 + spot(k, 37, 11) * 84}%`, top: `${14 + spot(k, 53, 29) * 66}%`, ['--s' as string]: `${0.5 + spot(k, 71, 7) * 1.3}`, animationDelay: `${0.5 + spot(k, 29, 3) * 2.6}s` }} />
        ))}
      </div>
      {/* The ribbon: from the tower at the upper right, a loop, then a long stroke beneath the words. */}
      <svg className="last-note-ribbon" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="ribbon-gold" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#ffb648" /><stop offset="0.5" stopColor="#fff6d6" /><stop offset="1" stopColor="#ffc861" />
          </linearGradient>
          <radialGradient id="ribbon-head">
            <stop offset="0" stopColor="#ffffff" /><stop offset="0.35" stopColor="#fff1c2" stopOpacity="0.85" /><stop offset="1" stopColor="#ffc861" stopOpacity="0" />
          </radialGradient>
          <path id="ribbon-flight-path" d={FLIGHT} />
          <path id="ribbon-flourish-path" d={FLOURISH} />
        </defs>
        {/* The flight in, which fades once it has passed. */}
        <path className="ribbon-flight glow" pathLength={1} d={FLIGHT} />
        <path className="ribbon-flight core" pathLength={1} d={FLIGHT} />
        {/* The flourish it leaves under the title. */}
        <path className="ribbon-flourish glow" pathLength={1} d={FLOURISH} />
        <path className="ribbon-flourish core" pathLength={1} d={FLOURISH} />
        {/* The star at the ribbon's head: along the flight, then along the flourish, then gone. */}
        <g className="ribbon-head">
          <circle r="46" fill="url(#ribbon-head)" />
          <path d="M0 -30 L6 -6 L30 0 L6 6 L0 30 L-6 6 L-30 0 L-6 -6 Z" fill="#fffdf2" />
          <animateMotion dur="1.25s" begin="0s" fill="freeze" calcMode="spline" keyTimes="0;1" keySplines="0.5 0 0.3 1"><mpath href="#ribbon-flight-path" /></animateMotion>
          <animateMotion dur="0.95s" begin="1.2s" fill="freeze" calcMode="spline" keyTimes="0;1" keySplines="0.3 0 0.2 1"><mpath href="#ribbon-flourish-path" /></animateMotion>
        </g>
      </svg>
      <div className="last-note-float">
        <p className="last-note-words lyric">
          {WORDS.map((word, w) => (
            <span className={`lyric-word ${w === 0 ? 'small' : ''}`} key={w}>
              {Array.from(word).map((ch) => {
                const style = { ['--i' as string]: i++ };
                return <span className="ltr" key={i} style={style} data-text={ch}>{ch}</span>;
              })}
            </span>
          ))}
          <span className="last-note-glint" />
        </p>
        {/* Notes of music rising out of the letters. */}
        <div className="last-note-notes">
          {NOTES.map((n, k) => (
            <i key={k} style={{ left: `${14 + (k / (NOTES.length - 1)) * 72}%`, ['--drift' as string]: `${(spot(k, 41, 17) - 0.5) * 9}vw`, ['--turn' as string]: `${(spot(k, 59, 5) - 0.5) * 50}deg`, fontSize: `${1 + spot(k, 23, 13) * 0.9}em`, animationDelay: `${1.7 + k * 0.17}s` }}>{n}</i>
          ))}
        </div>
        {/* Stardust falling from them. */}
        <div className="last-note-dust">
          {Array.from({ length: 34 }, (_, k) => (
            <i key={k} style={{ left: `${10 + spot(k, 67, 19) * 80}%`, ['--fall' as string]: `${8 + spot(k, 31, 9) * 16}vh`, ['--sway' as string]: `${(spot(k, 47, 23) - 0.5) * 6}vw`, animationDelay: `${1.5 + spot(k, 13, 1) * 1.9}s` }} />
          ))}
        </div>
      </div>
    </div>
  );
}
