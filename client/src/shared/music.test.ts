import { describe, expect, it } from 'vitest';
import serverPresets from './fixtures/server-presets.json';
import { buildPlan, type ArrangementId } from '../audio/plans';
import { flattenPlan } from '../audio/compiler-pure';
import { beatToTransportTime, validatePlan, type MusicPlan, type Mood, type MotifId } from './music';

/** The minimal valid single-track loop from blueprint section 8. */
const good = (): MusicPlan => ({
  schemaVersion: 1, mood: 'hopeful', bpm: 88, meter: '4/4', scaleId: 'a_minor_pentatonic', bars: 4, motifId: 'little_lantern',
  tracks: [{ instrumentId: 'bell', gainDb: -18, events: [
    { beat: 0, midiNotes: [69], durationBeats: 1, velocity: 0.45 }, { beat: 4, midiNotes: [72], durationBeats: 1, velocity: 0.45 },
    { beat: 8, midiNotes: [76], durationBeats: 1, velocity: 0.5 }, { beat: 12, midiNotes: [74], durationBeats: 2, velocity: 0.4 },
  ] }],
  transition: 'next_bar_crossfade',
});

/* eslint-disable @typescript-eslint/no-explicit-any */
const REJECTS: Record<string, (p: any) => void> = {
  'tempo 900': (p) => { p.bpm = 900; },
  'different meter': (p) => { p.meter = '3/4'; },
  'wrong scale': (p) => { p.scaleId = 'c_major'; },
  'unknown mood': (p) => { p.mood = 'angry'; },
  'unknown motif': (p) => { p.motifId = 'my_song'; },
  'out of scale note': (p) => { p.tracks[0].events[0].midiNotes = [70]; },
  'out of register note': (p) => { p.tracks[0].events[0].midiNotes = [93]; },
  'event past the loop': (p) => { p.tracks[0].events.push({ beat: 15.5, midiNotes: [69], durationBeats: 4, velocity: 0.3 }); },
  'beat off grid': (p) => { p.tracks[0].events[0].beat = 0.1; },
  'url as instrument': (p) => { p.tracks[0].instrumentId = 'https://example.com/kick.wav'; },
  'gain too loud': (p) => { p.tracks[0].gainDb = -3; },
  'velocity too high': (p) => { p.tracks[0].events[0].velocity = 0.95; },
  'NaN beat': (p) => { p.tracks[0].events[0].beat = NaN; },
  'infinite duration': (p) => { p.tracks[0].events[0].durationBeats = Infinity; },
  'negative duration': (p) => { p.tracks[0].events[0].durationBeats = -1; },
  'malformed notes': (p) => { p.tracks[0].events[0].midiNotes = 'A4'; },
  'motif order discarded': (p) => { p.tracks[0].events[1].midiNotes = [79]; },
  'no bell track': (p) => { p.tracks[0].instrumentId = 'pad'; p.tracks[0].events = [{ beat: 0, midiNotes: [57], durationBeats: 1, velocity: 0.3 }]; },
  'four tracks': (p) => { p.tracks.push({ instrumentId: 'pad', gainDb: -18, events: [] }, { instrumentId: 'pulse', gainDb: -18, events: [] }, { instrumentId: 'pad', gainDb: -18, events: [] }); },
  '33 events': (p) => { p.tracks.push({ instrumentId: 'pulse', gainDb: -18, events: Array.from({ length: 29 }, (_, i) => ({ beat: i * 0.5, midiNotes: [45], durationBeats: 0.25, velocity: 0.3 })) }); },
  'seven voices': (p) => { p.tracks.push({ instrumentId: 'pad', gainDb: -18, events: [{ beat: 0, midiNotes: [57, 60, 62, 64, 67, 69], durationBeats: 4, velocity: 0.3 }] }); },
};

describe('validatePlan', () => {
  it('accepts the blueprint example', () => {
    expect(validatePlan(good(), 'little_lantern')).toEqual({ ok: true, errors: [] });
  });

  for (const [name, mutate] of Object.entries(REJECTS)) {
    it(`rejects: ${name}`, () => {
      const plan = good();
      mutate(plan);
      expect(validatePlan(plan, 'little_lantern').ok).toBe(false);
    });
  }

  it('rejects a plan for another motif', () => {
    expect(validatePlan(good(), 'night_window').ok).toBe(false);
  });

  it('never throws on junk', () => {
    for (const junk of [null, 42, 'plan', [], { tracks: null }, undefined]) expect(validatePlan(junk).ok).toBe(false);
  });

  it('agrees with the server on every prepared plan it sends', () => {
    const plans = serverPresets as unknown as MusicPlan[];
    expect(plans.length).toBeGreaterThan(150);
    for (const plan of plans) {
      const res = validatePlan(plan, plan.motifId);
      expect(res.errors, JSON.stringify({ mood: plan.mood, motif: plan.motifId })).toEqual([]);
    }
  });
});

describe('client fallback plans', () => {
  const motifs: MotifId[] = ['little_lantern', 'night_window', 'river_letter'];
  const moods: Mood[] = ['calm', 'mysterious', 'brave', 'hopeful'];
  const arrangements: ArrangementId[] = ['solo_bell', 'bell_pad', 'full', 'finale', 'remix', 'quiet'];
  it('are all valid, so the fallback can never itself be rejected', () => {
    for (const motif of motifs) for (const mood of moods) for (const a of arrangements) {
      expect(validatePlan(buildPlan(motif, mood, a), motif).errors, `${motif} ${mood} ${a}`).toEqual([]);
    }
  });
});

describe('plan helpers', () => {
  it('converts beats to bars:beats:sixteenths', () => {
    expect(beatToTransportTime(0)).toBe('0:0:0');
    expect(beatToTransportTime(5.5)).toBe('1:1:2');
    expect(beatToTransportTime(15.75)).toBe('3:3:3');
  });

  it('tags exactly the four motif notes in the lead, in order', () => {
    for (const plan of (serverPresets as unknown as MusicPlan[]).slice(0, 40)) {
      const tagged = flattenPlan(plan).filter((n) => n.motifIndex >= 0);
      expect(tagged.map((n) => n.motifIndex)).toEqual([0, 1, 2, 3]);
      expect(tagged.every((n) => n.instrument === 'bell')).toBe(true);
    }
  });
});
