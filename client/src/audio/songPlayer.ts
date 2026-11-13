import * as Tone from 'tone';
import { audio } from './engine';
import { createVoice, type Voice } from './instruments';
import { Orchestra } from './orchestra';
import { sfx } from './sfx';
import { songBeat, songDuration, songSeconds, type Song, type SongInstrument } from './song';
import { vocalUrl } from './vocals';
import { CHOIR_VOICE, KEEPER_VOICE, LEAD_VOICE, MOTHER_VOICE, SingingVoice } from './voice';

/** How far the singers sit above the band. The song is a voice with accompaniment. */
const VOICE_LIFT = 1.25;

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
  private singers: Partial<Record<'lead' | 'second' | 'choir' | 'mother', SingingVoice>> = {};
  /** Recorded vocal clips, one per line that has one. */
  private orchestra: Orchestra | null = null;
  private voiceBus: Tone.Gain | null = null;
  private voiceFader: Tone.Gain | null = null;
  private voiceReverb: Tone.Reverb | null = null;
  private clips: Tone.Player[] = [];
  private clipGains: Tone.Gain[] = [];
  private clipFilters: Tone.Filter[] = [];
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
    // Singers share one bus with a hall of their own, sent to the game's voice level and not through
    // the music: the singing is never dipped by thunder or lost when the band swells, and the
    // player can turn it up or down on its own.
    const voiceFader = new Tone.Gain(0).connect(audio.voiceBus);
    this.voiceFader = voiceFader;
    const voiceHall = new Tone.Reverb({ decay: 2.4, preDelay: 0.02, wet: 0.2 }).connect(voiceFader);
    this.voiceReverb = voiceHall;
    await voiceHall.ready;
    if (this.stopped) return;
    const voices = new Tone.Gain(VOICE_LIFT).connect(voiceHall);
    this.voiceBus = voices;
    voices.connect(this.voiceMeter);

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
    this.orchestra = new Orchestra(hall, this.bandMeter);
    this.singers.lead = new SingingVoice(LEAD_VOICE, voices);
    if (used.has('second')) this.singers.second = new SingingVoice(KEEPER_VOICE, voices);
    if (used.has('choir')) this.singers.choir = new SingingVoice(CHOIR_VOICE, voices, 4);

    // Lines that have a recorded clip are sung by it. Clips are loaded before anything is scheduled.
    const recorded = this.song.lines.map((l) => (l.vocal ? l : null));
    if (used.has('mother')) this.singers.mother = new SingingVoice(MOTHER_VOICE, voices);
    const players = recorded.map((l) => {
      if (!l?.vocal) return null;
      // A recording is trimmed of rumble and hiss, and never boosted far: boosting a quiet take raises its noise with it.
      const gain = new Tone.Gain(Math.min(1.25, l.vocal.gain) * 0.85).connect(voices);
      const air = new Tone.Filter({ type: 'lowpass', frequency: 8500, rolloff: -12 }).connect(gain);
      const body = new Tone.Filter({ type: 'highpass', frequency: 110, rolloff: -12 }).connect(air);
      const player = new Tone.Player(vocalUrl(l.vocalId)).connect(body);
      this.clips.push(player);
      this.clipGains.push(gain);
      this.clipFilters.push(air, body);
      return player;
    });
    if (this.clips.length) {
      try { await Tone.loaded(); } catch { /* a clip failed to load: its line falls back to the built-in voice */ }
      if (this.stopped) return;
    }

    const t0 = Tone.now() + 0.5;
    this.startAt = t0;
    for (const f of [fader, voiceFader]) {
      f.gain.setValueAtTime(0, Tone.now());
      f.gain.linearRampToValueAtTime(1, t0);
    }
    players.forEach((player, li) => {
      // A line starts half a beat before its downbeat (the pickup). The recording's singing lands on
      // the downbeat itself, so the clip starts early by however long it takes to begin singing.
      const line = this.song.lines[li];
      if (player?.loaded) player.start(Math.max(Tone.now(), t0 + songSeconds(this.song, line.startBeat + 0.5) - (line.vocal?.onset ?? 0)));
    });
    // With recorded singing there is one kind of voice only. The synthesized singers (second voice,
    // choir, the older voice) stay silent, so nothing buzzes against the recording.
    const recordedSong = players.some((pl) => pl?.loaded);
    for (const n of this.song.notes) {
      // The sung tune of a line is left to its recording when it has one.
      if (n.tune && n.line !== undefined && players[n.line]?.loaded) continue;
      if (recordedSong && (n.inst === 'second' || n.inst === 'choir' || n.inst === 'mother')) continue;
      const at = t0 + songSeconds(this.song, n.beat);
      const seconds = songSeconds(this.song, n.beat + n.dur) - songSeconds(this.song, n.beat);
      this.play(n.inst, n.midi, n.vowel ?? 'a', at, seconds, n.vel);
    }
    // The great bell lands on the last note. A lullaby ending leaves it out.
    // It is rung from `beat()` a moment ahead of time, so a skipped song never rings late.
    // Only Restore rings the great bell. In Remix it stays silent and the storm answers; in Quiet it rests.
    if (this.song.ending === 'restore' && this.song.lines.some((l) => l.part === 'bell')) {
      this.bellAt = t0 + songSeconds(this.song, this.song.answerBeat);
    }
    const end = t0 + songDuration(this.song);
    for (const f of [fader, voiceFader]) {
      f.gain.setValueAtTime(1, end - 1.2);
      f.gain.linearRampToValueAtTime(0, end + 1.8);
    }
  }

  private play(inst: SongInstrument, midi: number[], vowel: 'a' | 'e' | 'i' | 'o' | 'u', at: number, seconds: number, vel: number) {
    if (inst === 'bell' || inst === 'pad' || inst === 'pulse') this.voices[inst]?.trigger(midi, seconds * 0.95, at, vel);
    else if (inst === 'strings' || inst === 'harp' || inst === 'timpani' || inst === 'swell') this.orchestra?.play(inst, midi, seconds * 0.97, at, vel);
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
      this.voiceFader?.gain.cancelScheduledValues(now);
      this.voiceFader?.gain.rampTo(0, 0.35);
      for (const g of [...this.instGains, ...(this.orchestra?.gains ?? [])]) g.gain.rampTo(0, 0.35);
    }
    const release = () => {
      for (const v of Object.values(this.voices)) v?.dispose();
      for (const s of Object.values(this.singers)) s?.dispose();
      this.orchestra?.dispose();
      this.voiceBus?.dispose();
      for (const c of this.clips) { c.stop(); c.dispose(); }
      for (const g of this.clipGains) g.dispose();
      for (const f of this.clipFilters) f.dispose();
      for (const g of this.instGains) g.dispose();
      this.reverb?.dispose();
      this.voiceReverb?.dispose();
      this.voiceFader?.dispose();
      this.voiceMeter?.dispose();
      this.bandMeter?.dispose();
      fader?.dispose();
    };
    if (this.sounding) window.setTimeout(release, 700); else release();
  }
}
