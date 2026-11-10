import * as Tone from 'tone';
import { beatToTransportTime, MOTIFS, SECONDS_PER_BEAT, type InstrumentId, type MusicPlan, type NoteEvent } from '../shared/music';
import { createVoice, type InstrumentRack, type Voice } from './instruments';
import type { Emitter } from './events';
import type { NoteVisualEvent } from './events';

export interface FlatNote {
  beat: number;
  instrument: InstrumentId;
  event: NoteEvent;
  /** Position in the motif (0..3) for the bell notes that carry it, else -1 */
  motifIndex: number;
}

/** Flatten a plan into time-ordered notes and tag the four bell notes that carry the motif. */
export function flattenPlan(plan: MusicPlan): FlatNote[] {
  const motif = MOTIFS[plan.motifId];
  const out: FlatNote[] = [];
  for (const track of plan.tracks) {
    let cursor = 0;
    for (const e of [...track.events].sort((a, b) => a.beat - b.beat)) {
      let motifIndex = -1;
      if (track.instrumentId === 'bell' && cursor < 4 && Math.max(...e.midiNotes) === motif.midi[cursor]) motifIndex = cursor++;
      out.push({ beat: e.beat, instrument: track.instrumentId, event: e, motifIndex });
    }
  }
  return out.sort((a, b) => a.beat - b.beat);
}

/**
 * A compiled arrangement owns its instruments, track gains, and Tone.Parts.
 * It is created for one scene, started at a bar boundary, and disposed after
 * the crossfade out. Nothing in here is shared between arrangements.
 */
export class Arrangement {
  readonly voices: Voice[] = [];
  readonly trackGains: Tone.Gain[] = [];
  readonly faders: Tone.Gain[] = [];
  readonly parts: Tone.Part[] = [];
  readonly plan: MusicPlan;
  /** Audio time this arrangement begins sounding. */
  startsAt = 0;
  readonly eventCount: number;
  private disposed = false;

  constructor(plan: MusicPlan, rack: InstrumentRack, noteEmitter: Emitter<NoteVisualEvent>) {
    this.plan = plan;
    let count = 0;
    const motif = MOTIFS[plan.motifId];
    let motifCursor = 0;

    for (const track of plan.tracks) {
      // voice → bounded track gain → crossfade fader → shared effect rack for that instrument
      const inst = createVoice(track.instrumentId);
      const fader = new Tone.Gain(0).connect(rack.inputs[track.instrumentId]);
      const gain = new Tone.Gain(Tone.dbToGain(track.gainDb)).connect(fader);
      inst.output.connect(gain);
      this.voices.push(inst);
      this.trackGains.push(gain);
      this.faders.push(fader);

      const sorted = [...track.events].sort((a, b) => a.beat - b.beat);
      const values = sorted.map((e) => {
        let motifIndex = -1;
        if (track.instrumentId === 'bell' && motifCursor < 4 && Math.max(...e.midiNotes) === motif.midi[motifCursor]) {
          motifIndex = motifCursor++;
        }
        return { time: beatToTransportTime(e.beat), event: e, motifIndex };
      });
      count += values.length;

      const part = new Tone.Part<{ time: string; event: NoteEvent; motifIndex: number }>((time, value) => {
        const dur = value.event.durationBeats * SECONDS_PER_BEAT;
        inst.trigger(value.event.midiNotes, dur * 0.95, time, value.event.velocity);
        Tone.getDraw().schedule(() => {
          noteEmitter.emit({
            instrument: track.instrumentId,
            midi: value.event.midiNotes,
            velocity: value.event.velocity,
            durationBeats: value.event.durationBeats,
            beat: value.event.beat,
            motifIndex: value.motifIndex,
            audioTime: time,
          });
        }, time);
      }, values);
      part.loop = true;
      part.loopEnd = '4m';
      this.parts.push(part);
    }
    this.eventCount = count;
  }

  /** Voices that could sound at once in this plan (sum of max chord sizes per track). */
  get voiceEstimate(): number {
    return this.plan.tracks.reduce((n, t) => n + Math.max(0, ...t.events.map((e) => e.midiNotes.length)), 0);
  }

  start(at: number) {
    this.startsAt = at;
    for (const p of this.parts) p.start(at);
  }

  fadeIn(at: number, seconds: number) {
    for (const f of this.faders) {
      f.gain.setValueAtTime(0, at);
      f.gain.linearRampToValueAtTime(1, at + seconds);
    }
  }

  fadeOut(at: number, seconds: number) {
    for (const f of this.faders) {
      f.gain.cancelScheduledValues(at);
      f.gain.setValueAtTime(1, at);
      f.gain.linearRampToValueAtTime(0, at + seconds);
    }
  }

  stop(at?: number) {
    for (const p of this.parts) p.stop(at);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const p of this.parts) { p.stop(); p.dispose(); }
    for (const v of this.voices) v.dispose();
    for (const g of this.trackGains) g.dispose();
    for (const f of this.faders) f.dispose();
  }
}
