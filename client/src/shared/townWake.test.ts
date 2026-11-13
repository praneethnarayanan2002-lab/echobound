import { describe, expect, it } from 'vitest';
import { SECONDS_PER_BEAT } from './music';
import { WAKE_BEATS, wakePhase, wakeProgress } from './townWake';

describe('the town waking', () => {
  it('keeps the existing town film and title before the street comes to life', () => {
    const cues = [WAKE_BEATS.town, WAKE_BEATS.townLight, WAKE_BEATS.film, WAKE_BEATS.title,
      WAKE_BEATS.street, WAKE_BEATS.streetLight, ...WAKE_BEATS.doors, ...WAKE_BEATS.people, WAKE_BEATS.end];
    for (let i = 1; i < cues.length; i++) expect(cues[i]).toBeGreaterThan(cues[i - 1]);
    expect(WAKE_BEATS.film).toBe(5);
    expect(WAKE_BEATS.title).toBe(9.6);
    expect(WAKE_BEATS.titleNoFilm).toBe(6);
    expect(WAKE_BEATS.street).toBe(17);
    expect(wakePhase(-0.01)).toBe('bell');
    for (const [beat, phase] of [[0, 'town'], [5, 'film'], [9.6, 'title'], [17, 'street'], [20.25, 'doors'], [22.5, 'people']] as const) {
      expect(wakePhase(beat)).toBe(phase);
    }
    expect(wakePhase(4.99)).toBe('town');
    expect(wakePhase(9.59)).toBe('film');
    expect(wakePhase(16.99)).toBe('title');
    expect(wakePhase(20.24)).toBe('street');
    expect(wakePhase(22.49)).toBe('doors');
    expect(wakePhase(30)).toBe('people');
  });

  it('preserves the full five-second title and gives the street time to settle', () => {
    expect((WAKE_BEATS.street - WAKE_BEATS.title) * SECONDS_PER_BEAT).toBeGreaterThanOrEqual(5);
    expect((WAKE_BEATS.street - WAKE_BEATS.titleNoFilm) * SECONDS_PER_BEAT).toBeGreaterThanOrEqual(5);
    expect((WAKE_BEATS.people[0] - WAKE_BEATS.doors[0]) * SECONDS_PER_BEAT).toBeGreaterThanOrEqual(1.5);
    expect((WAKE_BEATS.end - WAKE_BEATS.people.at(-1)!) * SECONDS_PER_BEAT).toBeGreaterThanOrEqual(3.5);
  });

  it('clamps transitions and makes an instantaneous cue safe', () => {
    expect(wakeProgress(4, 6, 2)).toBe(0);
    expect(wakeProgress(6, 6, 2)).toBe(0);
    expect(wakeProgress(7, 6, 2)).toBe(0.5);
    expect(wakeProgress(8, 6, 2)).toBe(1);
    expect(wakeProgress(10, 6, 2)).toBe(1);
    expect(wakeProgress(5, 6, 0)).toBe(0);
    expect(wakeProgress(6, 6, 0)).toBe(1);
  });
});
