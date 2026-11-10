import { useEffect, useRef, useState } from 'react';
import * as Tone from 'tone';
import { audio } from '../audio/engine';
import { buildPlan, type ArrangementId } from '../audio/plans';
import { NOTE_COLORS } from '../shared/music';
import { stage } from '../vfx/stage';
import { playThunder } from '../weather/thunderAudio';
import { DebugOverlay, debugExtras } from '../ui/DebugOverlay';

const ORDER: ArrangementId[] = ['solo_bell', 'bell_pad', 'full'];
const LABEL: Record<ArrangementId, string> = {
  solo_bell: 'single bell', bell_pad: 'bell + pad', full: 'bell + pad + pulse', finale: 'finale', remix: 'remix', quiet: 'quiet',
};

/**
 * Phase 1 proof page. Not part of the game: it exists to prove the three risks
 * (audio scheduling, pooled particles with bloom, one clock for picture and sound).
 */
export function SpikePage() {
  const host = useRef<HTMLDivElement>(null);
  const [started, setStarted] = useState(audio.started);
  const [playing, setPlaying] = useState(false);
  const [arr, setArr] = useState(0);
  const [storm, setStorm] = useState(false);
  const [bloom, setBloom] = useState(true);
  const [lag, setLag] = useState<string>('—');
  const stormRef = useRef(false);
  const flash = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let disposed = false;
    const cleanups: Array<() => void> = [];
    void stage.init(host.current!).then(() => {
      if (disposed) return;
      // Spike A: keep ~2,000 pooled particles alive and moving.
      cleanups.push(stage.onStep(() => {
        if (!stormRef.current) return;
        const need = Math.min(40, 2000 - stage.glow.active);
        for (let i = 0; i < need; i++) {
          const hue = Math.random();
          stage.glow.spawn({
            x: Math.random() * stage.width, y: stage.height + 10,
            vx: (Math.random() - 0.5) * 60, vy: -40 - Math.random() * 120,
            ay: -6, wander: 60, drag: 0.15,
            life: 4 + Math.random() * 5, size: 6 + Math.random() * 16, endSize: 2,
            color: hue < 0.33 ? 0xffc46b : hue < 0.66 ? 0x62e8ff : 0xff6fb5,
            alpha: 0.75, twinkle: 0.4 + Math.random(),
          });
        }
      }));
    });

    // Spike B: a visual event fired from the Tone.js note callback via the draw clock.
    let lagSum = 0, lagN = 0;
    cleanups.push(audio.notes.on((e) => {
      const offMs = (Tone.immediate() - e.audioTime) * 1000;
      lagSum += Math.abs(offMs); lagN++;
      setLag(`${offMs.toFixed(1)} ms (avg |${(lagSum / lagN).toFixed(1)}|)`);
      if (e.instrument !== 'bell') return;
      const color = NOTE_COLORS[e.motifIndex >= 0 ? e.motifIndex : 0];
      const cx = stage.width * (0.3 + 0.13 * (e.motifIndex >= 0 ? e.motifIndex : Math.random() * 3));
      const cy = stage.height * 0.42;
      for (let i = 0; i < 90; i++) {
        const a = Math.random() * 6.283, sp = 60 + Math.random() * 320;
        stage.glow.spawn({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, ay: 120, drag: 1.6,
          life: 0.7 + Math.random() * 0.9, size: 10 + Math.random() * 14, endSize: 1, color, fadeIn: 0.02 });
      }
      stage.glow.spawn({ x: cx, y: cy, life: 0.5, size: 260, endSize: 420, color, alpha: 0.55, fadeIn: 0.05 });
      if (flash.current) {
        flash.current.style.transition = 'none';
        flash.current.style.opacity = '0.9';
        flash.current.style.background = `#${color.toString(16).padStart(6, '0')}`;
        requestAnimationFrame(() => { if (flash.current) { flash.current.style.transition = 'opacity 500ms ease-out'; flash.current.style.opacity = '0'; } });
      }
    }));
    debugExtras['draw lag'] = () => lag;
    return () => { disposed = true; cleanups.forEach((c) => c()); delete debugExtras['draw lag']; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { debugExtras['draw lag'] = () => lag; }, [lag]);

  const begin = async () => { await audio.start(); setStarted(true); };
  const play = async () => {
    if (!audio.started) await begin();
    audio.playPlan(buildPlan('little_lantern', 'hopeful', ORDER[arr]));
    setPlaying(true);
  };
  const change = () => {
    const next = (arr + 1) % ORDER.length;
    setArr(next);
    audio.playPlan(buildPlan('little_lantern', 'hopeful', ORDER[next]));
  };
  const stop = () => { audio.stopMusic(); setPlaying(false); };
  const thunder = async (distance: number) => {
    if (!audio.started) await begin();
    const pan = Math.random() * 2 - 1;
    playThunder({ distance, pan });
    if (flash.current) {
      flash.current.style.transition = 'none';
      flash.current.style.background = '#bfeaff';
      flash.current.style.opacity = String(0.55 * (1 - distance * 0.7));
      requestAnimationFrame(() => { if (flash.current) { flash.current.style.transition = 'opacity 380ms ease-out'; flash.current.style.opacity = '0'; } });
    }
  };

  return (
    <div className="spike-root">
      <div ref={host} className="vfx-host" />
      <div ref={flash} className="spike-flash" />
      <main className="spike-panel">
        <h1>ECHOBOUND <span>phase 1 proof</span></h1>

        <section>
          <h2>Sound proof</h2>
          <p>Motif <b>Little Lantern</b> (A4 → C5 → E5 → D5) at 88 BPM. Arrangement: <b>{LABEL[ORDER[arr]]}</b>.</p>
          <div className="row">
            <button onClick={play} disabled={playing}>Play motif</button>
            <button onClick={change} disabled={!playing}>Change arrangement</button>
            <button onClick={stop} disabled={!playing}>Stop</button>
          </div>
          <p className="hint">Changes land on the next bar and crossfade over one bar. Stop leaves no hanging notes.</p>
        </section>

        <section>
          <h2>Spike A · 2,000 pooled particles with bloom</h2>
          <div className="row">
            <button onClick={() => { stormRef.current = !storm; setStorm(!storm); }}>{storm ? 'Stop particles' : 'Start 2,000 particles'}</button>
            <button onClick={() => { stage.setBloom(!bloom); setBloom(!bloom); }}>Bloom: {bloom ? 'on' : 'off'}</button>
          </div>
          <p className="hint">Watch fps and particle count in the overlay (top right).</p>
        </section>

        <section>
          <h2>Spike B · visual fired from a note callback</h2>
          <p>Each bell note bursts in its fixed color the instant it sounds. Draw offset from audio time: <b>{lag}</b></p>
          <p className="hint">Press “Play motif” above. The burst and the bell strike should feel like one event.</p>
        </section>

        <section>
          <h2>Spike C · synthesized thunder</h2>
          <div className="row">
            <button onClick={() => thunder(0.05)}>Close strike</button>
            <button onClick={() => thunder(0.5)}>Mid-distance</button>
            <button onClick={() => thunder(0.95)}>Far rumble</button>
          </div>
          <p className="hint">No audio files. Every clap is randomized. A close strike ducks the music.</p>
        </section>
        {!started && <p className="hint">Audio starts on your first click, never before.</p>}
      </main>
      <DebugOverlay initiallyOpen />
    </div>
  );
}
