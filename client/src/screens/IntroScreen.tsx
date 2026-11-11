import { useEffect, useRef, useState } from 'react';
import { audio } from '../audio/engine';
import { useGame } from '../state/store';

/**
 * The opening film, and the only one the game plays in full. It runs when a new journey
 * begins (or from "Watch the intro" on the title), with narration when sound is on and
 * captions when it is not. Skip, Escape, Enter, or the end of the film moves on.
 */
export function IntroScreen() {
  const finish = useGame((s) => s.finishIntro);
  const soundMode = useGame((s) => s.soundMode);
  const settings = useGame((s) => s.settings);
  const ref = useRef<HTMLVideoElement>(null);
  const quiet = soundMode === 'quiet' || settings.muted;
  const [captions, setCaptions] = useState(quiet);
  const [silent, setSilent] = useState(quiet);
  const [progress, setProgress] = useState(0);
  const [leaving, setLeaving] = useState(false);

  const leave = () => {
    if (leaving) return;
    setLeaving(true);
    ref.current?.pause();
    window.setTimeout(finish, 450);
  };

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    // The game's own sound steps back while the film plays.
    audio.hush(true);
    v.muted = quiet;
    v.volume = Math.min(1, settings.master);
    v.play().catch(() => { v.muted = true; setSilent(true); setCaptions(true); v.play().catch(leave); });
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); leave(); } };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); audio.hush(false); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { if (ref.current) ref.current.muted = silent; }, [silent]);

  useEffect(() => {
    const track = ref.current?.textTracks[0];
    if (track) track.mode = captions ? 'showing' : 'hidden';
  }, [captions]);

  return (
    <main className={`intro-screen ${leaving ? 'leaving' : ''}`}>
      <video
        ref={ref} className="intro-video" src="/video/intro.mp4" poster="/video/intro.jpg" playsInline preload="auto"
        onEnded={leave} onError={leave}
        onTimeUpdate={(e) => setProgress(e.currentTarget.currentTime / (e.currentTarget.duration || 28))}
        onLoadedMetadata={(e) => { const t = e.currentTarget.textTracks[0]; if (t) t.mode = captions ? 'showing' : 'hidden'; }}
        aria-label="Opening cinematic: a traveler arrives in Lumen, remembers it, and turns toward the bell tower."
      >
        <track kind="captions" srcLang="en" label="English" src="/video/intro.en.vtt" default={quiet} />
      </video>
      <div className="intro-bar" aria-hidden="true"><span style={{ width: `${Math.min(100, progress * 100)}%` }} /></div>
      <div className="intro-controls">
        <button type="button" className="mini" aria-pressed={!silent} onClick={() => setSilent(!silent)}>Sound: {silent ? 'off' : 'on'}</button>
        <button type="button" className="mini" aria-pressed={captions} onClick={() => setCaptions(!captions)}>Captions: {captions ? 'on' : 'off'}</button>
        <button type="button" className="btn btn-night" onClick={leave} autoFocus>Skip intro</button>
      </div>
    </main>
  );
}
