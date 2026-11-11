import { useEffect, useState } from 'react';
import { audio } from '../audio/engine';

const FILMS = [
  { id: 'intro', title: 'The Town That Lost Its Last Note', note: 'The opening. 28 seconds, narrated.', captions: true },
  { id: 'across-lumen', title: 'Across Lumen', note: 'The Keeper runs the glass bridge. 16 seconds.', captions: false },
  { id: 'homecoming', title: 'Hidden Homecoming', note: 'An earlier cut of the opening. 30 seconds, narrated.', captions: true },
  { id: 'first-cut', title: 'First Cut', note: 'The very first intro. 30 seconds.', captions: false },
] as const;

/** A small gallery of the game's films. Each plays with sound when the player presses it. */
export function Cinematics({ onClose }: { onClose: () => void }) {
  const [playing, setPlaying] = useState<(typeof FILMS)[number] | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { if (playing) setPlaying(null); else onClose(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [playing, onClose]);

  useEffect(() => { audio.hush(!!playing); return () => audio.hush(false); }, [playing]);

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Cinematics" onClick={() => (playing ? setPlaying(null) : onClose())}>
      {playing ? (
        <div className="film-player" onClick={(e) => e.stopPropagation()}>
          <video src={`/video/${playing.id}.mp4`} poster={`/video/${playing.id}.jpg`} controls autoPlay playsInline>
            {playing.captions && <track kind="captions" srcLang="en" label="English" src={`/video/${playing.id}.en.vtt`} />}
          </video>
          <div className="row center"><button type="button" className="btn btn-night" onClick={() => setPlaying(null)}>Back to the films</button></div>
        </div>
      ) : (
        <div className="sheet films" onClick={(e) => e.stopPropagation()}>
          <h2>Cinematics</h2>
          <ul className="film-list">
            {FILMS.map((f) => (
              <li key={f.id}>
                <button type="button" className="film" onClick={() => setPlaying(f)}>
                  <span className="film-poster" style={{ backgroundImage: `url(/video/${f.id}.jpg)` }} aria-hidden="true"><span className="film-play">▶</span></span>
                  <span className="film-title">{f.title}</span>
                  <span className="film-note">{f.note}</span>
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="btn btn-night" onClick={onClose} autoFocus>Close</button>
        </div>
      )}
    </div>
  );
}
