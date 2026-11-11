import * as Tone from 'tone';
import { audio } from './engine';
import { createVoice, type Voice } from './instruments';
import { sfx } from './sfx';
import { songBeat, songDuration, songSeconds, type Song, type SongInstrument } from './song';
import { CHOIR_VOICE, KEEPER_VOICE, LEAD_VOICE, SingingVoice } from './voice';

/**
 * Plays one song from start to finish, once. With sound on, every note is scheduled on the
 * audio clock and `beat()` reads that same clock, so pictures and words stay with the music
 * (and stop with it when the game pauses). In quiet mode nothing sounds and a silent clock
 * runs at the same tempo.
 */
export class SongPlayer {
  readonly song: Song;
  private startAt = 0;
  private quietSeconds = 0;
  private quietLast = 0;
  private sounding = false;
  private stopped = false;
  private fader: Tone.Gain | null = null;
  private reverb: Tone.Reverb | null = null;
  private voices: Partial<Record<'bell' | 'pad' | 'pulse', Voice>> = {};
  private singers: Partial<Record<'lead' | 'second' | 'choir', SingingVoice>> = {};
  private instGains: Tone.Gain[] = [];
  private voiceMeter: Tone.Meter | null = null;
  private bandMeter: Tone.Meter | null = null;
  private bellAt = 0;
  private bellRung = false;

  constructor(song: Song) { this.song = song; }

  /** Build the instruments and schedule every note. Resolves when the song is about to begin. */
  async start(): Promise<void> {
    this.sounding = audio.started && audio.mode === 'sound';
    if (!this.sounding) { this.quietLast = performance.now(); return; }

    // The scene's own loop steps aside for the song.
    audio.stopMusic(0.9);
    const fader = new Tone.Gain(0).connect(audio.musicDuck);
    this.fader = fader;
    const hall = new Tone.Reverb({ decay: 3.0, preDelay: 0.03, wet: 0.28 }).connect(fader);
    this.reverb = hall;
    await hall.ready;
    if (this.stopped) return;
    this.voiceMeter = new Tone.Meter({ smoothing: 0.9 });
    this.bandMeter = new Tone.Meter({ smoothing: 0.9 });
    hall.connect(this.voiceMeter);

    // The band sits under the singers: this is a song with accompaniment, not the other way round.
    const levels = { bell: -19, pad: -20, pulse: -15 } as const;
    for (const id of ['bell', 'pad', 'pulse'] as const) {
      const v = createVoice(id);
      const g = new Tone.Gain(Tone.dbToGain(levels[id])).connect(audio.rack.inputs[id]);
      v.output.connect(g);
      g.connect(this.bandMeter);
      this.voices[id] = v;
      this.instGains.push(g);
    }
    const used = new Set(this.song.notes.map((n) => n.inst));
    this.singers.lead = new SingingVoice(LEAD_VOICE, hall);
    if (used.has('second')) this.singers.second = new SingingVoice(KEEPER_VOICE, hall);
    if (used.has('choir')) this.singers.choir = new SingingVoice(CHOIR_VOICE, hall, 4);

    const t0 = Tone.now() + 0.5;
    this.startAt = t0;
    fader.gain.setValueAtTime(0, Tone.now());
    fader.gain.linearRampToValueAtTime(1, t0);
    for (const n of this.song.notes) {
      const at = t0 + songSeconds(this.song, n.beat);
      const seconds = songSeconds(this.song, n.beat + n.dur) - songSeconds(this.song, n.beat);
      this.play(n.inst, n.midi, n.vowel ?? 'a', at, seconds, n.vel);
    }
    // The great bell lands on the last note. A lullaby ending leaves it out.
    // It is rung from `beat()` a moment ahead of time, so a skipped song never rings late.
    if (this.song.ending !== 'quiet' && this.song.lines.some((l) => l.part === 'bell')) {
      this.bellAt = t0 + songSeconds(this.song, this.song.lastNoteBeat);
    }
    const end = t0 + songDuration(this.song);
    fader.gain.setValueAtTime(1, end - 1.2);
    fader.gain.linearRampToValueAtTime(0, end + 1.8);
  }

  private play(inst: SongInstrument, midi: number[], vowel: 'a' | 'e' | 'i' | 'o' | 'u', at: number, seconds: number, vel: number) {
    if (inst === 'bell' || inst === 'pad' || inst === 'pulse') this.voices[inst]?.trigger(midi, seconds * 0.95, at, vel);
    else this.singers[inst]?.sing(midi, vowel, at, seconds, vel);
  }

  /** The beat that is sounding right now. Negative just before the first note. */
  beat(): number {
    if (this.sounding) {
      if (!this.startAt) return -1;
      const now = Tone.immediate();
      if (this.bellAt && !this.bellRung && !this.stopped && now >= this.bellAt - 0.5) { this.bellRung = true; sfx.greatBell(this.bellAt); }
      return songBeat(this.song, now - this.startAt);
    }
    const now = performance.now();
    if (!audio.paused && !document.hidden) this.quietSeconds += Math.min(0.1, (now - this.quietLast) / 1000);
    this.quietLast = now;
    return songBeat(this.song, this.quietSeconds - 0.5);
  }

  /** Loudness of the singers and of the instruments, in decibels, for checking the balance. */
  levels(): { voice: number; band: number } | null {
    if (!this.voiceMeter || !this.bandMeter) return null;
    return { voice: Math.round(this.voiceMeter.getValue() as number), band: Math.round(this.bandMeter.getValue() as number) };
  }

  get finished(): boolean { return this.beat() >= this.song.totalBeats; }

  /** Stop now (skip, or leaving the screen) and release everything after a short fade. */
  stop() {
    if (this.stopped) return;
    this.stopped = true;
    const fader = this.fader;
    if (fader) {
      const now = Tone.now();
      fader.gain.cancelScheduledValues(now);
      fader.gain.setValueAtTime(fader.gain.value, now);
      fader.gain.linearRampToValueAtTime(0, now + 0.35);
      for (const g of this.instGains) g.gain.rampTo(0, 0.35);
    }
    const release = () => {
      for (const v of Object.values(this.voices)) v?.dispose();
      for (const s of Object.values(this.singers)) s?.dispose();
      for (const g of this.instGains) g.dispose();
      this.reverb?.dispose();
      this.voiceMeter?.dispose();
      this.bandMeter?.dispose();
      fader?.dispose();
    };
    if (this.sounding) window.setTimeout(release, 700); else release();
  }
}
