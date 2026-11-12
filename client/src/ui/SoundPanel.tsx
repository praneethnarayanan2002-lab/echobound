import { hasRecordedVocals } from '../audio/vocals';
import { audio } from '../audio/engine';
import { MOTIFS, type InstrumentId, type Mood } from '../shared/music';
import { gameEvents } from '../state/events';
import { useGame } from '../state/store';
import { BeatStrip } from './BeatStrip';

const MOODS: Mood[] = ['calm', 'mysterious', 'brave', 'hopeful'];
const INSTRUMENTS: { id: InstrumentId; label: string; icon: string }[] = [
  { id: 'bell', label: 'Bell', icon: '🔔' }, { id: 'pad', label: 'Soft pad', icon: '🎹' }, { id: 'pulse', label: 'Pulse', icon: '🥁' },
];

export function SoundPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const view = useGame((s) => s.view)!;
  const settings = useGame((s) => s.settings);
  const soundMode = useGame((s) => s.soundMode);
  const setPreference = useGame((s) => s.setPreference);
  const setSetting = useGame((s) => s.setSetting);
  const { state } = view;
  const motif = MOTIFS[state.motifId];
  const quiet = soundMode === 'quiet';

  return (
    <aside className={`sound-panel ${open ? 'open' : ''}`} aria-label="Your sound" aria-hidden={!open} inert={!open}>
      <div className="sound-head">
        <h2>Your sound</h2>
        <button type="button" className="icon-btn small" onClick={onClose} aria-label="Close sound panel">✕</button>
      </div>

      <div className="field">
        <span className="field-label" id="mood-label">Mood</span>
        <div className="seg" role="radiogroup" aria-labelledby="mood-label">
          {MOODS.map((m) => (
            <button key={m} type="button" role="radio" aria-checked={state.mood === m}
              className={`chip mood-${m} ${state.mood === m ? 'on' : ''}`} onClick={() => void setPreference({ mood: m })}>
              <span className="chip-dot" aria-hidden="true" />{m}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <span className="field-label" id="inst-label">Prefer</span>
        <div className="inst-row" role="radiogroup" aria-labelledby="inst-label">
          {INSTRUMENTS.map((i) => (
            <button key={i.id} type="button" role="radio" aria-checked={state.preferredInstrument === i.id} aria-label={i.label} title={i.label}
              className={`inst inst-${i.id} ${state.preferredInstrument === i.id ? 'on' : ''}`} onClick={() => void setPreference({ preferredInstrument: i.id })}>
              <span className="inst-icon" aria-hidden="true">{i.icon}</span><span className="inst-name">{i.label}</span>
            </button>
          ))}
        </div>
      </div>

      <label className="field slider">
        <span className="field-label"><span aria-hidden="true">🔊</span> Volume</span>
        <input type="range" min={0} max={1} step={0.02} value={settings.master} style={{ ['--fill' as string]: `${settings.master * 100}%` }}
          onChange={(e) => setSetting('master', Number(e.target.value))} disabled={quiet} />
      </label>
      <label className="field slider">
        <span className="field-label"><span aria-hidden="true">🎤</span> Singing</span>
        <input type="range" min={0} max={1} step={0.02} value={settings.voice} style={{ ['--fill' as string]: `${settings.voice * 100}%` }}
          onChange={(e) => setSetting('voice', Number(e.target.value))} disabled={quiet} />
      </label>
      <label className="field slider">
        <span className="field-label"><span aria-hidden="true">⛈</span> Storm</span>
        <input type="range" min={0} max={1} step={0.02} value={settings.weather} style={{ ['--fill' as string]: `${settings.weather * 100}%` }}
          onChange={(e) => setSetting('weather', Number(e.target.value))} disabled={quiet} />
      </label>

      <div className="row">
        <button type="button" className="mini" aria-pressed={settings.muted} onClick={() => setSetting('muted', !settings.muted)} disabled={quiet}>
          {settings.muted ? '🔇 Unmute' : '🔈 Mute'}
        </button>
        <button type="button" className="mini" onClick={() => { audio.previewMotif(state.motifId); gameEvents.emit({ type: 'motif-preview', motifId: state.motifId }); }}>
          ♪ Replay motif
        </button>
      </div>
      {hasRecordedVocals() && (
        <div className="row">
          <button type="button" className="mini" aria-pressed={settings.songVoice === 'recorded'} disabled={quiet}
            onClick={() => setSetting('songVoice', settings.songVoice === 'recorded' ? 'synth' : 'recorded')}>
            Song voice: {settings.songVoice === 'recorded' ? 'recorded singer' : 'built-in singer'}
          </button>
        </div>
      )}

      <div className="motif-card">
        <div className="motif-name">{state.motifName}</div>
        <div className="motif-notes">{motif.noteNames}</div>
      </div>

      <div className="music-now">
        <span className="field-label">Now playing</span>
        <span className="music-label">{view.musicLabel}</span>
        <BeatStrip plan={view.music} />
        {quiet && <span className="quiet-tag">Quiet mode: shown as light, not played</span>}
      </div>
    </aside>
  );
}
