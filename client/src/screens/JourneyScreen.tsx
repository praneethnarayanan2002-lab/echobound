import { audio } from '../audio/engine';
import { gameEvents } from '../state/events';
import { useGame } from '../state/store';

export function JourneyScreen() {
  const journey = useGame((s) => s.journey)!;
  const replay = useGame((s) => s.replay);

  return (
    <main className={`screen journey-screen ending-${journey.endingId}`}>
      <article className="journey-card" aria-label="Your journey">
        <h1 className="banner">Your journey</h1>
        <h2 className="ending-title">{journey.endingTitle}</h2>
        <p className="ending-line">{journey.endingLine}</p>

        <div className="journey-motif">
          <span className="motif-name">{journey.motifName}</span>
          <span className="motif-notes">{journey.motifNotes}</span>
          <button type="button" className="mini" onClick={() => { audio.previewMotif(journey.motifId); gameEvents.emit({ type: 'motif-preview', motifId: journey.motifId }); }}>♪ Hear it once more</button>
        </div>

        <h3>Three choices that shaped it</h3>
        <ol className="key-choices">
          {journey.keyChoices.map((c, i) => <li key={i}>{c}</li>)}
        </ol>

        <h3>The layers you added</h3>
        <ol className="layers">
          {journey.layers.map((l, i) => (
            <li key={i} className={`layer ${l.present ? '' : 'layer-absent'} layer-${l.instrument ?? 'none'}`}>
              <span className="layer-where">{l.location}</span>
              <span className="layer-what">{l.layer}</span>
              <span className="layer-desc">{l.description}</span>
            </li>
          ))}
        </ol>

        <p className="scores">Trust {journey.trust} · Resonance {journey.resonance}</p>
        <p className="closing">{journey.closing}</p>
        <div className="row center">
          <button type="button" className="btn btn-primary btn-large" onClick={replay}>Play again</button>
        </div>
      </article>
    </main>
  );
}
