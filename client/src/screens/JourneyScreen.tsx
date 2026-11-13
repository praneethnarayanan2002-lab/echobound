import { motion } from 'framer-motion';
import { audio } from '../audio/engine';
import { gameEvents } from '../state/events';
import { useGame } from '../state/store';
import { Banner } from '../ui/Banner';
import { MagicText } from '../ui/MagicText';

const MILESTONE_ART = ['grove-960', 'bridge-960', 'tower-960'];
const ENDING_ART: Record<string, string> = { E_RESTORE: 'restore-960', E_REMIX: 'remix-960', E_QUIET: 'quiet-960' };
const ENDING_ALT: Record<string, string> = {
  E_RESTORE: 'The old bell shining amber above Lumen, rings of light moving through the valley',
  E_REMIX: 'Jade and violet rings of glass around the bell chamber while the old bell rests',
  E_QUIET: 'A silent bell framing a lavender sunrise over Lumen and its still river',
};
const MILESTONE_PLACE = ['Lantern Grove', 'Echo Bridge', 'Glass Tower'];

export function JourneyScreen() {
  const journey = useGame((s) => s.journey)!;
  const replay = useGame((s) => s.replay);
  const openSong = useGame((s) => s.openSong);
  const columns = journey.layers.map((l) => l.location);

  return (
    <main className={`screen journey-screen ending-${journey.endingId}`}>
      <motion.article className="journey-card parchment" aria-label="Your journey"
        initial={{ opacity: 0, y: 50, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.8, ease: [0.2, 0.9, 0.25, 1] }}>
        <Banner title="Your Journey" />
        <div className="journey-art" style={{ backgroundImage: `url(/art/${ENDING_ART[journey.endingId] ?? 'quiet-960'}.webp)` }} role="img" aria-label={ENDING_ALT[journey.endingId] ?? ''}>
          <h2 className="ending-title"><MagicText text={journey.endingTitle} delay={0.5} step={0.05} /></h2>
        </div>
        <p className="ending-line">{journey.endingLine}</p>

        <div className="journey-motif">
          <span className="motif-name">{journey.motifName}</span>
          <span className="motif-notes">{journey.motifNotes}</span>
          <button type="button" className="mini" onClick={() => { audio.previewMotif(journey.motifId); gameEvents.emit({ type: 'motif-preview', motifId: journey.motifId }); }}>♪ Hear it once more</button>
        </div>

        <section className="journey-song" aria-label="Your song">
          <h3>{journey.song.title}</h3>
          <ol>
            {journey.song.lines.map((l, i) => <li key={i} className={`part-${l.part}`}><i>{l.text.replace(/-/g, '')}</i><span>{l.place}</span></li>)}
          </ol>
          <button type="button" className="btn btn-primary" onClick={openSong}>♪ Play your song</button>
        </section>

        <h3>Three choices that shaped it</h3>
        <ol className="milestones">
          {journey.keyChoices.map((c, i) => (
            <motion.li key={i} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9 + i * 0.18 }}>
              <span className="mile-art" style={{ backgroundImage: `url(/art/${MILESTONE_ART[i]}.webp)` }} aria-hidden="true" />
              <span className="mile-place">{MILESTONE_PLACE[i]}</span>
              <span className="mile-text">{c}</span>
            </motion.li>
          ))}
        </ol>

        <h3>The layers you added</h3>
        <div className="layer-chart" role="table" aria-label="Musical layers by location">
          <div className="layer-row layer-head" role="row">
            <span role="columnheader" className="layer-name">Layer</span>
            {columns.map((c) => <span key={c} role="columnheader">{c}</span>)}
          </div>
          {journey.layers.map((l, row) => (
            <div key={row} className={`layer-row layer-${l.instrument ?? 'all'}`} role="row" title={l.description}>
              <span role="rowheader" className="layer-name">{l.layer}</span>
              {columns.map((c, col) => {
                // A layer sounds from the place it joined onward. Quiet lets most of them fall away.
                const joined = col >= row;
                const kept = journey.layers[journey.layers.length - 1].present || col < columns.length - 1 || row === 0 || row === journey.layers.length - 1;
                const on = joined && kept;
                return <span key={c} role="cell" className={`layer-dot ${on ? 'on' : joined ? 'faded' : ''}`} aria-label={on ? 'playing' : joined ? 'fell away' : 'not yet'} />;
              })}
            </div>
          ))}
        </div>
        <ul className="layer-notes">
          {journey.layers.map((l, i) => <li key={i}><b>{l.location}.</b> {l.description}</li>)}
        </ul>

        <p className="scores">♥ Trust {journey.trust} · ◈ Resonance {journey.resonance}</p>
        <p className="closing">{journey.closing}</p>
        <div className="row center">
          <button type="button" className="btn btn-primary btn-large" onClick={replay}>Play again</button>
        </div>
        {/* Required by the CC-BY 4.0 licence of the soundtrack's main track (see Echobound_Art/music/CREDITS.md). */}
        <p className="music-credit">
          Music: <a href="https://opengameart.org/content/epic-orchestral-fantasy-theme" target="_blank" rel="noreferrer">Epic Orchestral Fantasy Theme</a> by
          Markus Lindner, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>;{' '}
          <a href="https://opengameart.org/content/adventure-intro-title-cinematic-epic" target="_blank" rel="noreferrer">Adventure Intro Title</a> by nene, CC0.
          Both retuned and looped for this game.
        </p>
      </motion.article>
    </main>
  );
}
