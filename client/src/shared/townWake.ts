/** Finale cues in beats relative to the song's coda. Sound and pictures share this clock. */
export const WAKE_BEATS = {
  town: 0,
  townLight: 0.25,
  film: 5,
  title: 9.6,
  titleNoFilm: 6,
  street: 17,
  streetLight: 17.75,
  doors: [20.25, 21],
  people: [22.5, 23, 23.75, 24.25],
  end: 30,
} as const;

export type WakePhase = 'bell' | 'town' | 'film' | 'title' | 'street' | 'doors' | 'people';

/** The action underway at a coda-relative beat; reduced motion uses the same sequence. */
export function wakePhase(beat: number): WakePhase {
  if (beat >= WAKE_BEATS.people[0]) return 'people';
  if (beat >= WAKE_BEATS.doors[0]) return 'doors';
  if (beat >= WAKE_BEATS.street) return 'street';
  if (beat >= WAKE_BEATS.title) return 'title';
  if (beat >= WAKE_BEATS.film) return 'film';
  if (beat >= WAKE_BEATS.town) return 'town';
  return 'bell';
}

/** Clamped progress in beats. Reading it again while paused produces the same frame. */
export function wakeProgress(beat: number, start: number, duration: number): number {
  if (duration <= 0) return beat >= start ? 1 : 0;
  return Math.max(0, Math.min(1, (beat - start) / duration));
}
