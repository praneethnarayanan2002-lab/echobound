import * as Tone from 'tone';
import { audio } from '../audio/engine';

/**
 * The storm's continuous sound, all synthesized: close rain patter (white noise, band-passed),
 * a distant wash (pink noise, low-passed), and wind (band-passed noise whose pitch and
 * level follow the same gust value the visuals use). Lives on the weather bus.
 */
class WeatherBed {
  private built = false;
  private patter!: Tone.Gain; private patterFilter!: Tone.Filter;
  private wash!: Tone.Gain; private washFilter!: Tone.Filter;
  private wind!: Tone.Gain; private windFilter!: Tone.Filter;
  private howl!: Tone.Gain; private howlFilter!: Tone.Filter;
  /** Accent applied to the patter on the beat when the rain is playing along with the music. */
  private accent!: Tone.Gain;
  private last = { amount: -1, wind: -1, gust: -1, inside: false };

  private build() {
    if (this.built || !audio.started) return;
    this.built = true;
    const out = audio.weatherBus;
    const white = new Tone.Noise('white').start();
    const pink = new Tone.Noise('pink').start();
    const windNoise = new Tone.Noise('pink').start();

    this.accent = new Tone.Gain(1).connect(out);
    this.patterFilter = new Tone.Filter({ type: 'bandpass', frequency: 5200, Q: 0.5 });
    this.patter = new Tone.Gain(0);
    white.chain(this.patterFilter, this.patter, this.accent);

    this.washFilter = new Tone.Filter({ type: 'lowpass', frequency: 700, rolloff: -24 });
    this.wash = new Tone.Gain(0);
    pink.chain(this.washFilter, this.wash, out);

    this.windFilter = new Tone.Filter({ type: 'bandpass', frequency: 420, Q: 1.4 });
    this.wind = new Tone.Gain(0);
    windNoise.chain(this.windFilter, this.wind, out);
    // A second, narrower band an octave up gives gusts their howl.
    this.howlFilter = new Tone.Filter({ type: 'bandpass', frequency: 900, Q: 6 });
    this.howl = new Tone.Gain(0);
    windNoise.chain(this.howlFilter, this.howl, out);
  }

  /**
   * @param amount 0..1 rain amount  @param wind 0..1 steady wind  @param gust 0..1 current gust
   * @param inside true when the rain is heard through glass
   */
  update(amount: number, wind: number, gust: number, inside: boolean) {
    if (!audio.started) return;
    this.build();
    const l = this.last;
    if (Math.abs(amount - l.amount) < 0.01 && Math.abs(wind - l.wind) < 0.01 && Math.abs(gust - l.gust) < 0.02 && inside === l.inside) return;
    this.last = { amount, wind, gust, inside };
    const t = 0.25;
    const muffle = inside ? 0.45 : 1;
    this.patter.gain.rampTo(Math.pow(amount, 1.2) * 0.22 * muffle, t);
    // Heavier rain opens the filter: a few drops tick, a downpour hisses.
    this.patterFilter.frequency.rampTo((inside ? 1800 : 3200) + amount * 3800, t);
    this.wash.gain.rampTo(Math.pow(amount, 0.8) * 0.34, t);
    this.washFilter.frequency.rampTo(380 + amount * 900, t);
    const blow = wind * 0.55 + gust * 0.45;
    this.wind.gain.rampTo(Math.pow(blow, 1.3) * 0.5 * (inside ? 0.6 : 1), t);
    this.windFilter.frequency.rampTo(240 + blow * 520 + gust * 260, t);
    this.howl.gain.rampTo(Math.pow(Math.max(0, gust * wind), 1.2) * 0.2, t);
    this.howlFilter.frequency.rampTo(620 + gust * 700, t);
  }

  /** A soft swell on the rain, placed on the music's grid. `depth` 0..1. */
  pulse(time: number, depth: number) {
    if (!this.built || depth <= 0) return;
    const g = this.accent.gain;
    g.cancelScheduledValues(time);
    g.setValueAtTime(1, time);
    g.linearRampToValueAtTime(1 + depth, time + 0.02);
    g.exponentialRampToValueAtTime(1, time + 0.22);
  }
}

export const weatherBed = new WeatherBed();
