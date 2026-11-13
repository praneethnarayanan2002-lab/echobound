import { useEffect, useMemo, useRef, useState } from 'react';
import { hasAsset } from '../assets';
import { audio } from '../audio/engine';
import { PART_NAMES, buildSong, type PartId } from '../audio/song';
import { SongPlayer } from '../audio/songPlayer';
import { vocalsFor } from '../audio/vocals';
import { useGame } from '../state/store';
import { SongStage } from '../three/songStage';
import { stage } from '../vfx/stage';
import { storm } from '../weather/storm';
import { FxClip } from './FxClip';
import { LastNoteTitle } from './LastNoteTitle';
import { TownWake } from './TownWake';
import { WAKE_BEATS as WAKE } from '../shared/townWake';
import { LyricLine } from './LyricLine';
import { warmImages } from './preload';

const PARTS: PartId[] = ['melody', 'harmony', 'rhythm', 'voice', 'bell'];
const PLATE: Record<string, string> = { E_RESTORE: 'restore', E_REMIX: 'remix', E_QUIET: 'quiet' };
/** Who is shown, anime-style, as each part joins: a panel cuts across the screen with their portrait. */
const CUT_INS: Record<string, { art: string; name: string; painted?: string }> = {
  melody: { art: 'char_traveler_playing', name: 'The Traveler', painted: 'traveler-singing' },
  'harmony:moth': { art: 'char_moth_up', name: 'The Lantern Moth', painted: 'moth' },
  'harmony:lantern': { art: 'prop_lantern', name: 'The Brightest Lantern' },
  'rhythm:pulse': { art: 'char_traveler_tapping', name: 'A Steady Pulse' },
  'rhythm:echo': { art: 'char_echo', name: 'The Echo', painted: 'echo' },
  'voice:keeper': { art: 'char_keeper_walking', name: 'The Tower Keeper', painted: 'keeper-singing' },
  'voice:crystal': { art: 'prop_crystal', name: 'The Resonance Crystal' },
};
/** The picture for a cut-in: the painted close-up when the art pack has one, else the sprite. */
const cutInArt = (c: { art: string; painted?: string }) => (c.painted && hasAsset('cutins', c.painted) ? { url: `/art/cutins/${c.painted}.webp`, wide: true } : { url: `/art/${c.art}.webp`, wide: false });

/**
 * The finale: the song the player wrote, performed once. It is staged to be grand, not fast:
 * the painted bell hangs in depth, each part arrives with a character panel that takes its time,
 * the words rise into place and turn gold syllable by syllable with the singing, then make
 * room for the bell's answer.
 * It ends on its own, or with Skip.
 */
export function SongPerformance() {
  const cue = useGame((s) => s.song);
  const close = useGame((s) => s.closeSong);
  const settings = useGame((s) => s.settings);
  const soundMode = useGame((s) => s.soundMode);
  const host = useRef<HTMLDivElement>(null);
  const leaveRef = useRef<() => void>(() => {});
  const song = useMemo(() => (cue ? buildSong(cue.input, cue.motifId, vocalsFor(settings.songVoice)) : null), [cue, settings.songVoice]);
  /** How many syllables have been sung, which line is current, and which parts have joined. */
  const [sung, setSung] = useState(0);
  const [lineIndex, setLineIndex] = useState(-1);
  const [joined, setJoined] = useState(0);
  const [progress, setProgress] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [struck, setStruck] = useState(false);
  /** True once the town film has nearly played out: the moment its title is written. */
  const [titled, setTitled] = useState(false);
  /** True once the town's light has finished spreading and the film of the town awake takes over. */
  const [filmOn, setFilmOn] = useState(false);
  const playerRef = useRef<SongPlayer | null>(null);
  /** Where the song is: the silence before it, the storm's break, her voice joining, the way home, the town. */
  const [moment, setMoment] = useState<'silence' | 'song' | 'storm' | 'mother' | 'home' | 'town'>('silence');

  useEffect(() => {
    if (!song || !cue || !host.current) return;
    setSung(0); setLineIndex(-1); setJoined(0); setProgress(0); setLeaving(false); setStruck(false); setTitled(false); setFilmOn(false); setMoment('silence');
    const plate = PLATE[cue.endingId] ?? 'restore';
    // Everyone who will cut across the screen is made ready before the first line.
    warmImages([...song.lines.map((l) => CUT_INS[l.part === 'melody' ? 'melody' : `${l.part}:${l.layer}`]).filter(Boolean).map((c) => cutInArt(c).url),
      hasAsset('cutins', 'mother-singing') ? '/art/cutins/mother-singing.webp' : null, hasAsset('scenes', 'townsfolk') ? '/art/scene-townsfolk.webp' : null]);
    const player = new SongPlayer(song);
    playerRef.current = player;
    // A fresh canvas for every performance: a WebGL context is not reused once it has been released.
    const canvas = document.createElement('canvas');
    canvas.className = 'song-canvas';
    host.current.appendChild(canvas);
    // Without WebGL the song still plays and the words still light; only the stage is missing.
    let world: SongStage | null = null;
    try {
      world = new SongStage(canvas, song, {
        plateUrl: `/art/${plate}-960.webp`, depthUrl: `/art/${plate}-depth.webp`, quality: stage.tier, still: settings.reducedMotion,
      });
    } catch (e) {
      console.warn('[song] 3D stage unavailable:', (e as Error).message);
    }
    void player.start();
    if (import.meta.env.DEV) (window as unknown as { __echobound: Record<string, unknown> }).__echobound.song = { player, world };
    // Once the stage has faded in over it, the painted world stops drawing.
    const rest = window.setTimeout(() => stage.suspend(true), 900);

    const starts = song.lines.flatMap((l) => l.syllables.map((s) => s.beat));
    const partOrder = PARTS.filter((p) => song.lines.some((l) => l.part === p));
    let last = performance.now(), done = false, raf = 0, timer = 0;
    let shownSung = 0, shownLine = -1, shownJoined = 0, shownProgress = 0, shownStruck = false, shownTitled = false, shownFilm = false, shownMoment = 'silence', coveredStage = false;
    // With motion, the town wakes step by step (see WAKE). Without it, the pictures simply follow one another.
    const wake = !settings.reducedMotion && hasAsset('scenes', 'town-lit');
    // The town film shows gold light pouring from the bell tower, so Remix (the bell silent) goes without it.
    const film = hasAsset('fx', 'town-wakes') && !settings.reducedMotion && song.ending !== 'remix';
    const townAfter = wake || film ? WAKE.street : 7, titleAfter = film ? WAKE.title : WAKE.titleNoFilm;
    const hasBell = song.lines.some((l) => l.part === 'bell');
    const leave = () => {
      if (done) return;
      done = true;
      setLeaving(true);
      player.stop();
      stage.suspend(false);
      window.setTimeout(close, 800);
    };
    leaveRef.current = leave;
    const tick = () => {
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const beat = player.beat();
      world?.update(beat, audio.paused ? 0 : dt);
      let n = 0;
      while (n < starts.length && starts[n] <= beat) n++;
      if (n !== shownSung) { shownSung = n; setSung(n); }
      let li = -1;
      song.lines.forEach((l, i) => { if (beat >= l.startBeat - 1.5) li = i; });
      if (li !== shownLine) { shownLine = li; setLineIndex(li); }
      const j = partOrder.filter((p) => beat >= song.partBeats[p] - 0.5).length;
      if (j !== shownJoined) { shownJoined = j; setJoined(j); }
      const pr = Math.round(Math.min(1, Math.max(0, beat / song.totalBeats)) * 200) / 200;
      if (pr !== shownProgress) { shownProgress = pr; setProgress(pr); }
      if (hasBell && !shownStruck && beat >= song.partBeats.bell) {
        shownStruck = true; setStruck(true);
        // Remix: thunder breaks into the space where the old bell would have answered.
        if (song.ending === 'remix') storm.strike({ close: true });
      }
      if (song.codaBeat !== null && !shownTitled && beat >= song.codaBeat + titleAfter) { shownTitled = true; setTitled(true); }
      if (film && song.codaBeat !== null && !shownFilm && beat >= song.codaBeat + WAKE.film) { shownFilm = true; setFilmOn(true); }
      // Once the town has faded in over the stage, the stage stops drawing: two full pictures at once is wasted work.
      if (wake && song.codaBeat !== null && !coveredStage && beat >= song.codaBeat + 1.6) { coveredStage = true; world?.cover(true); }
      const m = song.codaBeat !== null && beat >= song.codaBeat + townAfter ? 'town' : song.codaBeat !== null && beat >= song.codaBeat ? 'home'
        : song.motherBeat !== null && beat >= song.motherBeat ? 'mother' : song.breakBeats && beat >= song.breakBeats[0] && beat < song.breakBeats[1] ? 'storm'
        : beat >= song.lines[0].startBeat - 1.5 ? 'song' : 'silence';
      if (m !== shownMoment) {
        // The storm announces itself with thunder.
        if (m === 'storm') storm.strike({ close: true });
        shownMoment = m; setMoment(m);
      }
      if (beat >= song.totalBeats) leave();
    };
    // A hidden development pane throttles animation frames; the keep-alive loop uses a timer instead.
    if (stage.keepAlive) timer = window.setInterval(tick, 16);
    else { const loop = () => { tick(); raf = requestAnimationFrame(loop); }; raf = requestAnimationFrame(loop); }
    const onResize = () => world?.resize();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); leave(); } };
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.clearTimeout(rest);
      window.clearInterval(timer);
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKey, true);
      player.stop();
      world?.dispose();
      canvas.remove();
      stage.suspend(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [song]);

  if (!cue || !song) return null;
  const partOrder = PARTS.filter((p) => song.lines.some((l) => l.part === p));
  const newest = joined > 0 ? song.lines.find((l) => l.part === partOrder[joined - 1]) : null;
  let counted = 0;
  const quiet = soundMode === 'quiet' || settings.muted;
  // The film of the town waking takes the screen for the way home, unless motion is reduced.
  const townFilm = hasAsset('fx', 'town-wakes') && !settings.reducedMotion && song.ending !== 'remix';
  const wake = !settings.reducedMotion && hasAsset('scenes', 'town-lit');
  /** One score clock drives every new light, hinge, step and camera movement. */
  const wakeClock = () => {
    const p = playerRef.current;
    return p && song.codaBeat !== null ? p.beat() - song.codaBeat : -10;
  };
  const streetWake = wake && hasAsset('scenes', 'street-closed') && hasAsset('scenes', 'street-doors');
  const home = moment === 'home' || moment === 'town';
  // The town scenes are built well before they are seen, one at a time, while the song is under way
  // (the third part, then the fourth). Built at the bell's answer, they held up the climax's frame.
  const buildTown = joined >= 3 || struck || home, buildStreet = joined >= 4 || struck || home;
  const cutIn = newest && newest.part !== 'bell' ? CUT_INS[newest.part === 'melody' ? 'melody' : `${newest.part}:${newest.layer}`] : null;

  return (
    <div className={`song-stage ending-${song.ending} moment-${moment} ${townFilm || wake ? 'has-town-film' : ''} ${leaving ? 'leaving' : ''} ${struck ? 'struck' : ''} ${settings.reduceFlashes ? 'no-flash' : ''}`} role="dialog" aria-modal="true" aria-label={`Your song: ${song.title}`}>
      <div ref={host} className="song-canvas-host" aria-hidden="true" />
      <div className="song-shade" aria-hidden="true" />
      {moment === 'home' && !townFilm && !wake ? <FxClip name="light-rays" opacity={0.7} /> : null}
      {moment === 'storm' && <div className="song-storm" aria-hidden="true" />}
      {moment === 'storm' && <FxClip name="lightning" loop={false} />}
      <div className="song-silence" aria-hidden="true" />
      <div className="song-halftone" aria-hidden="true" />
      {/* Her voice joins: the memory opens beside the bell. */}
      {(moment === 'mother') && hasAsset('cutins', 'mother-singing') && (
        <div className="song-mother" aria-hidden="true">
          <img src="/art/cutins/mother-singing.webp" alt="" draggable={false} />
          <p>She is singing with you.</p>
        </div>
      )}
      {/* Home: the town comes out to listen. */}
      {/* Films of the finale's three great moments are used when they exist; the stage and stills otherwise. */}
      {struck && song.ending === 'restore' && moment !== 'home' && moment !== 'town' && hasAsset('fx', 'bell-rings') && <video className="song-film" src="/video/bell-rings.mp4" autoPlay muted playsInline aria-hidden="true" />}
      {/* The town-waking film stays up, holding its last frame, while the townsfolk fade in over it. */}
      {/* The bell's light spreads through the sleeping town. Made ready early, hidden, so it starts without a catch. */}
      {wake && buildTown && (
        <TownWake scene="town" clock={wakeClock} shown={home} active={!filmOn} reduceFlashes={settings.reduceFlashes} groups={song.ending === 'remix'} />
      )}
      {/* The town awake: the film starts from the fully lit town the light has just left, and holds its last frame. */}
      {townFilm && filmOn && home && <video className="song-film quick" src="/video/town-wakes.mp4" autoPlay muted playsInline aria-hidden="true" />}
      {/* Then one street: the light arrives, the doors open, and the people are there. */}
      {streetWake && hasAsset('scenes', 'townsfolk') && buildStreet && !hasAsset('fx', 'townsfolk') && (
        <TownWake scene="street" clock={wakeClock} shown={moment === 'town'} reduceFlashes={settings.reduceFlashes} groups={song.ending === 'remix'} />
      )}
      {moment === 'town' && (hasAsset('fx', 'townsfolk') || (hasAsset('scenes', 'townsfolk') && !streetWake)) && (
        <div className={`song-town ${wake && !hasAsset('fx', 'townsfolk') ? 'waking' : ''}`} aria-hidden="true">
          {hasAsset('fx', 'townsfolk')
            ? <video className="song-film" src="/video/townsfolk.mp4" autoPlay muted playsInline />
            : <div className="song-town-picture" style={{ backgroundImage: 'url(/art/scene-townsfolk.webp)' }} />}
          <p>All over Lumen, people step outside and look up.</p>
        </div>
      )}
      {/* The title waits for the town to be awake: over the film's last frame, or over the lit town. */}
      {(townFilm || wake ? titled : struck) && moment !== 'town' && <LastNoteTitle onFilm={townFilm || wake} />}
      {cutIn && newest && (
        <div key={`cut-${newest.part}`} className={`cut-in part-${newest.part} ${joined % 2 ? 'from-left' : 'from-right'}`} aria-hidden="true">
          <div className="cut-in-band">
            <div className="cut-in-lines" />
            <img className={cutInArt(cutIn).wide ? 'wide' : ''} src={cutInArt(cutIn).url} alt="" draggable={false} />
            <p className="cut-in-text"><span>{PART_NAMES[newest.part]}</span><strong>{cutIn.name}</strong></p>
          </div>
        </div>
      )}

      <header className="song-head">
        <p className="song-kicker">The song you wrote in Lumen</p>
        <h2 className={`song-title gold-title ${lineIndex >= 0 ? 'small' : ''}`} data-text={song.title}>{song.title}</h2>
        {quiet && <p className="song-quiet">Quiet mode: the song is shown, not played.</p>}
      </header>

      <ol className="song-parts" aria-label="Parts of the song">
        {partOrder.map((p, i) => (
          <li key={p} className={`song-part part-${p} ${i < joined ? 'on' : ''}`}>
            <span className="song-part-dot" aria-hidden="true" />{PART_NAMES[p]}
          </li>
        ))}
      </ol>
      {newest && <p className="song-note" key={newest.part}><b>{newest.place}.</b> {newest.note}</p>}

      <div className="song-lyrics" aria-live="off">
        {song.lines.map((line, li) => {
          const base = counted;
          counted += line.syllables.length;
          const state = li === lineIndex ? 'now' : li === lineIndex - 1 ? 'before' : li < lineIndex ? 'gone' : 'ahead';
          return (
            <p key={li} className={`song-line line-${state} part-${line.part}`} aria-hidden={state !== 'now'}>
              <LyricLine syllables={line.syllables} sung={Math.max(0, sung - base)} />
            </p>
          );
        })}
      </div>
      {/* Screen readers get the whole lyric once, not syllable by syllable. */}
      <p className="sr-only">{song.lines.map((l) => l.syllables.map((s, k) => (s.wordStart && k > 0 ? ' ' : '') + s.text).join('')).join('. ')}.</p>

      <div className="song-bar" aria-hidden="true"><span style={{ width: `${progress * 100}%` }} /></div>
      <button type="button" className="btn btn-night song-skip" onClick={() => leaveRef.current()} autoFocus>Skip the song</button>
    </div>
  );
}
