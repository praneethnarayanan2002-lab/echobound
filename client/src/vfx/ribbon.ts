import { Graphics } from 'pixi.js';
import { audio } from '../audio/engine';
import { backdrop } from '../scene/backdrop';
import { stage } from './stage';

/**
 * The waveform ribbon: the sound itself drawn as a line of light along the horizon.
 * In quiet mode there is no audio to read, so it is drawn from the same note events
 * every other visual uses.
 */
const POINTS = 96;

class Ribbon {
  private g = new Graphics();
  private built = false;
  private env = 0;      // quiet-mode envelope, bumped by notes
  private phase = 0;
  private level = 0;

  install() {
    if (this.built) return;
    this.built = true;
    this.g.blendMode = 'add';
    stage.fx.addChildAt(this.g, 1);
    audio.notes.on((e) => { this.env = Math.min(1, this.env + 0.35 + e.velocity * 0.5); });
    stage.onRender((_i, time, frameMs) => this.draw(time, frameMs / 1000));
  }

  private draw(time: number, dt: number) {
    this.env *= Math.max(0, 1 - dt * 1.6);
    const wave = audio.waveform();
    const loud = wave ? audio.loudness() : this.env * 0.6;
    this.level += (loud - this.level) * Math.min(1, dt * 6);
    const show = backdrop.hasAnchor('horizon') && this.level > 0.04 && stage.density >= 0.5;
    this.g.visible = show;
    if (!show) return;
    const W = stage.width, y0 = backdrop.anchor('horizon').y;
    const amp = 10 + this.level * 70;
    this.phase += dt * (2 + this.level * 6);
    const g = this.g;
    g.clear();
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i <= POINTS; i++) {
        const t = i / POINTS;
        // Real waveform when there is one; otherwise a travelling wave shaped by the note envelope.
        const sample = wave ? wave[Math.floor(t * (wave.length - 1))] * 3.2 : Math.sin(t * 22 - this.phase * 2) * Math.sin(t * 5 + time) * this.env;
        const fade = Math.sin(t * Math.PI); // pinned at the screen edges
        const y = y0 + sample * amp * fade + Math.sin(t * 9 + time * 0.8) * 3;
        if (i === 0) g.moveTo(0, y); else g.lineTo(t * W, y);
      }
      // It is only as visible as the sound is loud: silence leaves no line across the scene.
      g.stroke(pass === 0 ? { width: 7, color: 0x7df3ff, alpha: this.level * 0.22 } : { width: 1.6, color: 0xfff0c8, alpha: Math.min(0.8, this.level * 0.9) });
    }
  }
}

export const ribbon = new Ribbon();

if (import.meta.hot) import.meta.hot.accept(() => window.location.reload());
