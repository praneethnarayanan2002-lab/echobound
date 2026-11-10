import { audio } from '../audio/engine';
import { MOTIFS, type InstrumentId, type Mood } from '../shared/music';
import { gameEvents } from '../state/events';
import { useGame } from '../state/store';
import { Meter } from './Meter';

const MOODS: Mood[] = ['calm', 'mysterious', 'brave', 'hopeful'];
const INSTRUMENTS: { id: InstrumentId; label: string; icon: string }[] = [
  { id: 'bell', label: 'Bell', icon: '🔔' }, { id: 'pad', label: 'Soft pad', icon: '🎹' }, { id: 'pulse', label: 'Pulse', icon: '🥁' },
];

export function SoundPanel() {
  const view = useGame((s) => s.view)!;
  const settings = useGame((s) => s.settings);
  const soundMode = useGame((s) => s.soundMode);
  const setPreference = useGame((s) => s.setPreference);
  const setSetting = useGame((s) => s.setSetting);
  const { state } = view;
  const motif = MOTIFS[state.motifId];

  return (
    <aside className="sound-panel" aria-label="Your sound">
      <h2>Your sound</h2>

      <div className="field">
        <span className="field-label" id="mood-label">Mood</span>
        <div className="seg" role="radiogroup" aria-labelledby="mood-label">
          {MOODS.map((m) => (
            <button key={m} type="button" role="radio" aria-checked={state.mood === m}
              className={`seg-btn mood-${m} ${state.mood === m ? 'on' : ''}`} onClick={() => void setPreference({ mood: m })}>
              {m}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <span className="field-label" id="inst-label">Prefer</span>
        <div className="seg" role="radiogroup" aria-labelledby="inst-label">
          {INSTRUMENTS.map((i) => (
            <button key={i.id} type="button" role="radio" aria-checked={state.preferredInstrument === i.id}
              className={`seg-btn ${state.preferredInstrument === i.id ? 'on' : ''}`} onClick={() => void setPreference({ preferredInstrument: i.id })}>
              <span aria-hidden="true">{i.icon}</span> {i.label}
            </button>
          ))}
        </div>
      </div>

      <label className="field">
        <span className="field-label">Volume</span>
        <input type="range" min={0} max={1} step={0.02} value={settings.master}
          onChange={(e) => setSetting('master', Number(e.target.value))} disabled={soundMode === 'quiet'} />
      </label>
      <label className="field">
        <span className="field-label">Storm</span>
        <input type="range" min={0} max={1} step={0.02} value={settings.weather}
          onChange={(e) => setSetting('weather', Number(e.target.value))} disabled={soundMode === 'quiet'} />
      </label>

      <div className="row">
        <button type="button" className="mini" aria-pressed={settings.muted} onClick={() => setSetting('muted', !settings.muted)} disabled={soundMode === 'quiet'}>
          {settings.muted ? '🔇 Unmute' : '🔊 Mute'}
        </button>
        <button type="button" className="mini" onClick={() => { audio.previewMotif(state.motifId); gameEvents.emit({ type: 'motif-preview', motifId: state.motifId }); }}>
          ♪ Replay motif
        </button>
      </div>

      <div className="motif-card">
        <div className="motif-name">{state.motifName}</div>
        <div className="motif-notes">{motif.noteNames}</div>
      </div>

      <Meter label="Trust" value={state.trust} kind="trust" />
      <Meter label="Resonance" value={state.resonance} kind="resonance" />

      <div className="music-now">
        <span className="field-label">Music</span>
        <span className="music-label">{view.musicLabel}</span>
        {soundMode === 'quiet' && <span className="quiet-tag">Quiet mode: shown, not played</span>}
      </div>
    </aside>
  );
}
