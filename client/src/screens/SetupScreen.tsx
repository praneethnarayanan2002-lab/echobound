import { useState } from 'react';
import { audio } from '../audio/engine';
import { MOTIFS, type InstrumentId, type Mood, type MotifId } from '../shared/music';
import { gameEvents } from '../state/events';
import { useGame } from '../state/store';

const MOODS: { id: Mood; label: string; line: string }[] = [
  { id: 'calm', label: 'Calm', line: 'Space between the notes' },
  { id: 'mysterious', label: 'Mysterious', line: 'Sparse and distant' },
  { id: 'brave', label: 'Brave', line: 'A clear, even stride' },
  { id: 'hopeful', label: 'Hopeful', line: 'Bell and pad in answer' },
];
const INSTRUMENTS: { id: InstrumentId; label: string; icon: string; line: string }[] = [
  { id: 'bell', label: 'Bell', icon: '🔔', line: 'The melody forward' },
  { id: 'pad', label: 'Soft pad', icon: '🎹', line: 'Warmth forward' },
  { id: 'pulse', label: 'Pulse', icon: '🥁', line: 'Rhythm forward' },
];

export function SetupScreen() {
  const startRun = useGame((s) => s.startRun);
  const pending = useGame((s) => s.pending);
  const soundMode = useGame((s) => s.soundMode);
  const [motifId, setMotifId] = useState<MotifId>('little_lantern');
  const [name, setName] = useState('');
  const [mood, setMood] = useState<Mood>('mysterious');
  const [instrument, setInstrument] = useState<InstrumentId>('bell');

  const preview = (id: MotifId) => {
    audio.previewMotif(id);
    gameEvents.emit({ type: 'motif-preview', motifId: id });
  };

  return (
    <main className="screen setup-screen">
      <h1 className="banner">Choose a theme</h1>
      <p className="muted center-text">Four notes that will follow you through Lumen. {soundMode === 'quiet' ? 'Quiet mode: previews are shown as light.' : 'Preview each, then pick one.'}</p>

      <div className="motif-grid" role="radiogroup" aria-label="Motif">
        {(Object.keys(MOTIFS) as MotifId[]).map((id) => {
          const m = MOTIFS[id];
          return (
            <div key={id} className={`motif-option ${motifId === id ? 'on' : ''}`} data-motif={id}>
              <button type="button" role="radio" aria-checked={motifId === id} className="motif-pick" onClick={() => { setMotifId(id); preview(id); }}>
                <span className="motif-orb" aria-hidden="true" />
                <span className="motif-title">{m.name}</span>
                <span className="motif-phrase">{m.noteNames}</span>
              </button>
              <button type="button" className="mini" onClick={() => preview(id)} aria-label={`Preview ${m.name}`}>▶ Preview</button>
            </div>
          );
        })}
      </div>

      <label className="field name-field">
        <span className="field-label">Name your motif (optional)</span>
        <input type="text" maxLength={24} value={name} placeholder={MOTIFS[motifId].name} onChange={(e) => setName(e.target.value)} />
      </label>

      <div className="setup-cols">
        <div className="field">
          <span className="field-label" id="setup-mood">Atmosphere</span>
          <div className="option-row" role="radiogroup" aria-labelledby="setup-mood">
            {MOODS.map((m) => (
              <button key={m.id} type="button" role="radio" aria-checked={mood === m.id} className={`option mood-${m.id} ${mood === m.id ? 'on' : ''}`} onClick={() => setMood(m.id)}>
                <b>{m.label}</b><span>{m.line}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <span className="field-label" id="setup-inst">Preferred sound</span>
          <div className="option-row" role="radiogroup" aria-labelledby="setup-inst">
            {INSTRUMENTS.map((i) => (
              <button key={i.id} type="button" role="radio" aria-checked={instrument === i.id} className={`option ${instrument === i.id ? 'on' : ''}`} onClick={() => setInstrument(i.id)}>
                <b><span aria-hidden="true">{i.icon}</span> {i.label}</b><span>{i.line}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <p className="muted small center-text">Mood and sound change how the journey feels. They never change your progress or your ending.</p>
      <div className="row center">
        <button type="button" className="btn btn-primary btn-large" disabled={pending} onClick={() => void startRun(motifId, name.trim(), mood, instrument)}>
          {pending ? 'Boarding…' : 'Begin'}
        </button>
      </div>
    </main>
  );
}
