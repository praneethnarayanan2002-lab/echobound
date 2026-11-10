import { useGame } from '../state/store';

export function TitleScreen() {
  const begin = useGame((s) => s.begin);
  const booted = useGame((s) => s.booted);
  const starting = useGame((s) => s.starting);
  const saved = useGame((s) => s.savedRun);
  const canResume = !!saved;

  return (
    <main className="screen title-screen">
      <div className="title-block">
        <h1 className="game-title">ECHOBOUND</h1>
        <p className="game-subtitle">The Town That Lost Its Last Note</p>
        <p className="tagline">A town has lost its last note. Will you bring it back?</p>
      </div>

      <div className="title-actions">
        {canResume && (
          <div className="resume-block">
            <p className="resume-note">
              Saved journey: <b>{saved.scene.title}</b> · scene {saved.scene.sceneNumber} of {saved.scene.totalScenes} · {saved.state.motifName}
            </p>
            <div className="row center">
              <button type="button" className="btn btn-primary" disabled={!booted || starting} onClick={() => void begin('sound', true)}>Continue with sound</button>
              <button type="button" className="btn" disabled={!booted || starting} onClick={() => void begin('quiet', true)}>Continue in quiet mode</button>
            </div>
          </div>
        )}
        <div className="row center">
          <button type="button" className={`btn ${canResume ? '' : 'btn-primary'}`} disabled={!booted || starting} onClick={() => void begin('sound', false)}>
            {canResume ? 'New journey with sound' : 'Begin with sound'}
          </button>
          <button type="button" className="btn" disabled={!booted || starting} onClick={() => void begin('quiet', false)}>
            {canResume ? 'New journey in quiet mode' : 'Begin in quiet mode'}
          </button>
        </div>
        <p className="muted small">{starting ? 'Tuning the bell…' : 'Headphones optional. No musical experience required.'}</p>
      </div>
    </main>
  );
}
