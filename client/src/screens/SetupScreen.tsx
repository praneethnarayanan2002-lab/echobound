import { motion } from 'framer-motion';
import { useState } from 'react';
import { audio } from '../audio/engine';
import { MOTIFS, type InstrumentId, type Mood, type MotifId } from '../shared/music';
import { gameEvents } from '../state/events';
import { useGame } from '../state/store';
import { Banner } from '../ui/Banner';

const MOODS: { id: Mood; label: string; line: string }[] = [
  { id: 'calm', label: 'Calm', line: 'Space between the notes' },
  { id: 'mysterious', label: 'Mysterious', line: 'Sparse and distant' },
  { id: 'brave', label: 'Brave', line: 'A clear, even stride' },
  { id: 'hopeful', label: 'Hopeful', line: 'Bell and pad in answer' },
];
const INSTRUMENTS: { id: InstrumentId; label: string; icon: string; line: string }[] = [
  { id: 'bell', label: 'Bell', icon: '🔔', line: 'Melody forward' },
  { id: 'pad', label: 'Soft pad', icon: '🎹', line: 'Warmth forward' },
  { id: 'pulse', label: 'Pulse', icon: '🥁', line: 'Rhythm forward' },
];
const ORDER: MotifId[] = ['little_lantern', 'night_window', 'river_letter'];

export function SetupScreen() {
  const startRun = useGame((s) => s.startRun);
  const pending = useGame((s) => s.pending);
  const soundMode = useGame((s) => s.soundMode);
  const reducedMotion = useGame((s) => s.settings.reducedMotion);
  const [leaving, setLeaving] = useState(false);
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
      <Banner title="Choose a Theme" />
      <p className="lede">
        Four notes that will follow you through Lumen. {soundMode === 'quiet' ? 'In quiet mode each preview is shown as light.' : 'Tap a card to hear it.'}
      </p>

      <div className="motif-grid" role="radiogroup" aria-label="Motif">
        {ORDER.map((id, i) => {
          const m = MOTIFS[id];
          const on = motifId === id;
          return (
            <motion.button
              key={id} type="button" role="radio" aria-checked={on} data-motif={id}
              className={`motif-card-pick ${on ? 'on' : ''}`}
              initial={{ opacity: 0, y: 40, rotate: (i - 1) * 3 }} animate={{ opacity: 1, y: on ? -10 : 0, rotate: 0 }}
              transition={{ delay: 0.15 + i * 0.12, type: 'spring', stiffness: 160, damping: 16 }}
              whileHover={{ y: -12, scale: 1.03 }} whileTap={{ scale: 0.97 }}
              onClick={() => { setMotifId(id); preview(id); }}
            >
              <span className="motif-art" style={{ backgroundImage: `url(/art/card_${id}.webp)` }} aria-hidden="true">
                <span className="motif-orb" data-orb={id} />
              </span>
              <span className="motif-title">{m.name}</span>
              <span className="motif-phrase">{m.noteNames}</span>
              <span className="motif-flourish" aria-hidden="true">❦</span>
              {on && <span className="motif-chosen">Chosen</span>}
            </motion.button>
          );
        })}
      </div>

      <div className="setup-panel">
        <label className="field name-field">
          <span className="field-label">Name your motif <i>(optional)</i></span>
          <input type="text" maxLength={24} value={name} placeholder={MOTIFS[motifId].name} onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="field">
          <span className="field-label" id="setup-mood">Atmosphere</span>
          <div className="option-row" role="radiogroup" aria-labelledby="setup-mood">
            {MOODS.map((m) => (
              <button key={m.id} type="button" role="radio" aria-checked={mood === m.id} className={`option mood-${m.id} ${mood === m.id ? 'on' : ''}`} onClick={() => setMood(m.id)}>
                <b><span className="chip-dot" aria-hidden="true" />{m.label}</b><span>{m.line}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <span className="field-label" id="setup-inst">Preferred sound</span>
          <div className="option-row three" role="radiogroup" aria-labelledby="setup-inst">
            {INSTRUMENTS.map((i) => (
              <button key={i.id} type="button" role="radio" aria-checked={instrument === i.id} className={`option ${instrument === i.id ? 'on' : ''}`} onClick={() => setInstrument(i.id)}>
                <b><span aria-hidden="true">{i.icon}</span> {i.label}</b><span>{i.line}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <p className="fineprint">Mood and sound change how the journey feels. They never change your progress or your ending.</p>
      <div className="row center">
        <button type="button" className="btn btn-primary btn-large" disabled={pending || leaving} onClick={() => {
          // The chosen orb flies into the lantern, then the journey starts.
          setLeaving(true);
          gameEvents.emit({ type: 'motif-chosen', motifId });
          window.setTimeout(() => void startRun(motifId, name.trim(), mood, instrument), reducedMotion ? 0 : 750);
        }}>
          {pending || leaving ? 'Boarding…' : 'Begin'}
        </button>
      </div>
    </main>
  );
}
