import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { backdrop } from '../scene/backdrop';
import { useGame } from '../state/store';
import { MagicText } from '../ui/MagicText';

/** `tall` = the screen is too narrow to show the painted title, so lettering is drawn here instead. */
export function TitleScreen({ tall }: { tall: boolean }) {
  const begin = useGame((s) => s.begin);
  const booted = useGame((s) => s.booted);
  const starting = useGame((s) => s.starting);
  const saved = useGame((s) => s.savedRun);
  const canResume = !!saved;
  const off = !booted || starting;
  const watchIntro = useGame((s) => s.watchIntro);
  const settings = useGame((s) => s.settings);
  const setSetting = useGame((s) => s.setSetting);
  const shown = useTitleArt();

  return (
    <main className={`screen title-screen ${tall ? 'title-tall' : ''} ${shown ? 'shown' : 'waiting'}`}>
      {/* The title is drawn in light: a sweep uncovers it left to right, its glow breathes, and a shimmer
          crosses the letters. Every layer is pre-drawn and only moved or faded, so nothing is repainted
          while it animates. It starts once the logo and the painting behind it have both arrived. */}
      <div className="title-logo" role="img" aria-label="Echobound: The Town That Lost Its Last Note">
        {shown && (
          <div className="title-logo-wipe" aria-hidden="true">
            <div className="title-logo-art">
              <img src="/art/title.webp" alt="" className="title-logo-shadow" draggable={false} />
              <img src="/art/title.webp" alt="" className="title-logo-glow" draggable={false} />
              <img src="/art/title.webp" alt="" className="title-logo-img" draggable={false} />
              <span className="title-logo-shine"><i /></span>
            </div>
            <span className="title-logo-edge" />
          </div>
        )}
      </div>
      <h1 className="sr-only">ECHOBOUND: The Town That Lost Its Last Note</h1>
      {!shown && <p className="title-waiting" aria-live="polite">Lighting the lamps…</p>}

      {shown && <motion.div className="title-actions" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9, duration: 0.9, ease: 'easeOut' }}>
        <p className="tagline"><MagicText text="A town has lost its last note. Will you bring it back?" delay={1.2} step={0.028} /></p>
        {canResume && (
          <div className="resume-block">
            <p className="resume-note">
              Saved journey · <b>{saved.scene.title}</b> · scene {saved.scene.sceneNumber} of {saved.scene.totalScenes} · <i>{saved.state.motifName}</i>
            </p>
            <div className="row center">
              <button type="button" className="btn btn-primary" disabled={off} onClick={() => void begin('sound', true)}>Continue with sound</button>
              <button type="button" className="btn btn-night" disabled={off} onClick={() => void begin('quiet', true)}>Continue in quiet mode</button>
            </div>
          </div>
        )}
        <div className="row center">
          <button type="button" className={`btn ${canResume ? 'btn-night' : 'btn-primary btn-large'}`} disabled={off} onClick={() => void begin('sound', false)}>
            {canResume ? 'New journey with sound' : 'Begin with sound'}
          </button>
          <button type="button" className={`btn btn-night ${canResume ? '' : 'btn-large'}`} disabled={off} onClick={() => void begin('quiet', false)}>
            {canResume ? 'New journey in quiet mode' : 'Begin in quiet mode'}
          </button>
        </div>
        <p className="title-note">{starting ? 'Tuning the bell…' : 'Headphones optional. No musical experience required.'}</p>
        <div className="row center title-options">
          <button type="button" className="mini" onClick={watchIntro}>▶ Watch the intro</button>
          <button type="button" className="mini" aria-pressed={settings.reducedMotion} onClick={() => setSetting('reducedMotion', !settings.reducedMotion)}>
            Reduce motion: {settings.reducedMotion ? 'on' : 'off'}
          </button>
          <button type="button" className="mini" aria-pressed={settings.reduceFlashes} onClick={() => setSetting('reduceFlashes', !settings.reduceFlashes)}>
            Reduce flashes: {settings.reduceFlashes ? 'on' : 'off'}
          </button>
        </div>
      </motion.div>}
    </main>
  );
}

/**
 * True once the logo is decoded and the painting behind the title is on screen, so the opening plays
 * as one piece instead of arriving in parts. A slow connection gets the title anyway after a few seconds.
 */
let titleArtSeen = false;
function useTitleArt(): boolean {
  const [shown, setShown] = useState(titleArtSeen);
  useEffect(() => {
    if (titleArtSeen) return;
    let live = true;
    const done = () => { if (live && !titleArtSeen) { titleArtSeen = true; setShown(true); } };
    const logo = new Image();
    logo.src = '/art/title.webp';
    void Promise.all([logo.decode().catch(() => undefined), backdrop.whenReady()]).then(done);
    const fallback = window.setTimeout(done, 3500);
    return () => { live = false; window.clearTimeout(fallback); };
  }, []);
  return shown;
}
