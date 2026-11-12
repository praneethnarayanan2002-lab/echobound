import { Application, Container, type Texture } from 'pixi.js';
import { AdvancedBloomFilter } from 'pixi-filters';
import { ParticlePool } from './particles';
import { buildAtlas } from './atlas';

const STEP = 1 / 60;
const MAX_STEPS = 5;

type StepFn = (dt: number, time: number) => void;
type RenderFn = (interp: number, time: number, frameMs: number) => void;

/**
 * The single full-screen Pixi canvas. Fixed-timestep simulation with interpolated
 * rendering. Owns the bloom-filtered effects layer and the main glow particle pool.
 */
class VfxStage {
  app: Application | null = null;
  /** Painted scene plates and their live lights. Graded, relit, and bent by shockwaves. */
  bg = new Container();
  /** Everything additive and glowing goes here; bloom is applied to this layer. */
  fx = new Container();
  /** Unfiltered layer drawn above fx (crisp cores, debug). */
  top = new Container();
  glow!: ParticlePool;
  atlas: Texture[] = [];
  /** Sits between the plates and the effects; scene transitions draw here. */
  mid = new Container();
  /** 1 = real time. Dropped briefly for the time-slow on a confirmed choice. */
  timeScale = 1;
  /** Global particle density multiplier, lowered by the quality tiers. */
  density = 1;
  private freeze = 0;
  private shakeAmp = 0;
  /** Set by the reduced-motion setting: no shake, no time-slow. */
  calm = false;
  /** True when the dev-only `?keepalive` loop is driving a hidden tab. */
  keepAlive = false;
  /** Pause: the simulation holds still while rendering continues. */
  frozen = false;
  /** The active effects tier. 'auto' in settings lets the stage move between them by frame time. */
  tier: 'high' | 'medium' | 'low' = 'high';
  /** Whether the tier may change on its own. */
  autoTier = true;
  /** Reduced motion asks for minimal particles regardless of tier. */
  minimal = false;
  /** Called when the tier changes, so other systems (shaders, aurora) can follow. */
  onTier: ((tier: 'high' | 'medium' | 'low') => void) | null = null;
  /** True while another renderer covers the whole screen (the song stage). Nothing is simulated or drawn. */
  suspended = false;
  private slowFor = 0;
  private fastFor = 0;
  bloom!: AdvancedBloomFilter;

  time = 0;
  fps = 60;
  frameMs = 16.6;
  /** Worst single frame in the last two seconds; hitches show up here. */
  worstMs = 16.6;
  private worstAcc = 0;
  private worstCur = 0;
  ready = false;

  private acc = 0;
  private steppers = new Set<StepFn>();
  private renderers = new Set<RenderFn>();
  private initPromise: Promise<void> | null = null;
  private fpsAcc = 0;
  private fpsFrames = 0;

  init(parent: HTMLElement, capacity = 6000): Promise<void> {
    if (this.initPromise) {
      // Re-parent the existing canvas (React StrictMode re-mounts, screen changes).
      void this.initPromise.then(() => { if (this.app && this.app.canvas.parentElement !== parent) parent.appendChild(this.app.canvas); });
      return this.initPromise;
    }
    this.initPromise = (async () => {
      const app = new Application();
      await app.init({
        resizeTo: window,
        backgroundAlpha: 0,
        antialias: false,
        autoDensity: true,
        resolution: Math.min(window.devicePixelRatio || 1, 1.5),
        preference: 'webgl',
        powerPreference: 'high-performance',
      });
      this.app = app;
      app.canvas.style.position = 'absolute';
      app.canvas.style.inset = '0';
      app.canvas.style.pointerEvents = 'none';
      parent.appendChild(app.canvas);

      this.atlas = buildAtlas();
      this.glow = new ParticlePool(this.atlas, capacity);
      this.fx.addChild(this.glow.container);
      this.bloom = new AdvancedBloomFilter({ threshold: 0.45, bloomScale: 0.7, brightness: 1.0, blur: 6, quality: 4 });
      this.fx.filters = [this.bloom];
      // A filter area equal to the screen avoids recomputing bounds for thousands of particles.
      this.fx.filterArea = app.screen;
      app.stage.addChild(this.bg, this.mid, this.fx, this.top);

      app.ticker.add((ticker) => this.frame(ticker.elapsedMS));
      // Rendering pauses while the tab is hidden. In development, `?keepalive` keeps the loop
      // running from a timer instead, so behaviour can be inspected in a background pane.
      const keepAlive = import.meta.env.DEV && new URLSearchParams(window.location.search).has('keepalive');
      this.keepAlive = keepAlive;
      let timer: number | null = null;
      void timer;
      const onVisibility = () => {
        if (!this.app || keepAlive) return;
        if (document.hidden) this.app.ticker.stop(); else if (!this.suspended) { this.acc = 0; this.app.ticker.start(); }
      };
      document.addEventListener('visibilitychange', onVisibility);
      if (keepAlive) {
        // Browsers throttle animation frames in hidden or covered panes. Drive the loop from a timer.
        app.ticker.stop();
        timer = window.setInterval(() => { if (!this.suspended) this.app?.ticker.update(performance.now()); }, 16);
      } else if (document.hidden) onVisibility();
      this.ready = true;
    })();
    return this.initPromise;
  }

  get width() { return this.app ? this.app.screen.width : window.innerWidth; }
  get height() { return this.app ? this.app.screen.height : window.innerHeight; }

  onStep(fn: StepFn): () => void { this.steppers.add(fn); return () => this.steppers.delete(fn); }
  onRender(fn: RenderFn): () => void { this.renderers.add(fn); return () => this.renderers.delete(fn); }

  /** Stop or restart the whole canvas. Used while the 3D song stage is on top of it. */
  suspend(on: boolean) {
    if (this.suspended === on) return;
    this.suspended = on;
    if (!this.app || this.keepAlive) return;
    if (on) this.app.ticker.stop(); else if (!document.hidden) { this.acc = 0; this.app.ticker.start(); }
  }

  /** Freeze the simulation for a few frames (anticipation and impact). */
  hitPause(ms: number) { if (!this.calm) this.freeze = Math.max(this.freeze, ms); }

  /** Screen shake, used sparingly. Amplitude in pixels; decays in about half a second. */
  shake(px: number) { if (!this.calm) this.shakeAmp = Math.max(this.shakeAmp, px); }

  /** Ease the simulation clock down and back (the brief time-slow on a confirmed choice). */
  slowMo(scale: number, ms: number) {
    if (this.calm) return;
    this.timeScale = scale;
    window.setTimeout(() => { this.timeScale = 1; }, ms);
  }

  /** Apply an effects tier: fewer particles, then no distortion, then no bloom or shaders. */
  setTier(tier: 'high' | 'medium' | 'low') {
    this.tier = tier;
    this.density = (tier === 'high' ? 1 : tier === 'medium' ? 0.6 : 0.3) * (this.minimal ? 0.4 : 1);
    if (this.ready) this.setBloom(tier !== 'low');
    this.onTier?.(tier);
  }

  /** Watch frame time and step the tier down when the frame budget is missed for a while. */
  private watchBudget(ms: number) {
    // Frames longer than a quarter second are the browser throttling a hidden tab, not slow rendering.
    if (!this.autoTier || this.keepAlive || ms > 250) return;
    if (ms > 23) { this.slowFor += ms; this.fastFor = 0; } else if (ms < 17.5) { this.fastFor += ms; this.slowFor = Math.max(0, this.slowFor - ms * 0.5); }
    if (this.slowFor > 2500 && this.tier !== 'low') { this.setTier(this.tier === 'high' ? 'medium' : 'low'); this.slowFor = 0; }
    // Climb back only after a long steady stretch, so the tier does not flap.
    if (this.fastFor > 20000 && this.tier !== 'high') { this.setTier(this.tier === 'low' ? 'medium' : 'high'); this.fastFor = 0; }
  }

  setBloom(enabled: boolean) {
    this.fx.filters = enabled ? [this.bloom] : [];
  }

  private frame(elapsedMs: number) {
    const ms = Math.min(elapsedMs, 100);
    this.frameMs += (elapsedMs - this.frameMs) * 0.1;
    this.fpsAcc += elapsedMs; this.fpsFrames++;
    this.worstCur = Math.max(this.worstCur, elapsedMs); this.worstAcc += elapsedMs;
    if (this.worstAcc >= 2000) { this.worstMs = this.worstCur; this.worstCur = 0; this.worstAcc = 0; }
    if (this.fpsAcc >= 500) { this.fps = (this.fpsFrames * 1000) / this.fpsAcc; this.fpsAcc = 0; this.fpsFrames = 0; }

    this.watchBudget(elapsedMs);
    // Hit-pause: a few frames of stillness on a big moment. Rendering continues.
    if (this.frozen) { /* paused: hold everything */ }
    else if (this.freeze > 0) { this.freeze -= ms; }
    else this.acc += (ms / 1000) * this.timeScale;
    if (this.app) {
      if (this.shakeAmp > 0.2 && !this.calm) {
        this.app.stage.position.set((Math.random() - 0.5) * this.shakeAmp, (Math.random() - 0.5) * this.shakeAmp);
        this.shakeAmp *= Math.pow(0.0015, ms / 1000);
      } else if (this.shakeAmp !== 0) { this.shakeAmp = 0; this.app.stage.position.set(0, 0); }
    }
    let steps = 0;
    while (this.acc >= STEP && steps < MAX_STEPS) {
      this.time += STEP;
      for (const fn of this.steppers) fn(STEP, this.time);
      this.glow.step(STEP);
      this.acc -= STEP;
      steps++;
    }
    if (steps === MAX_STEPS) this.acc = 0; // spiral-of-death guard
    const interp = this.acc / STEP;
    for (const fn of this.renderers) fn(interp, this.time, elapsedMs);
    this.glow.render(interp, this.time);
  }
}

export const stage = new VfxStage();

// These modules hold live singletons (GPU objects, audio nodes). A hot swap would leave two
// copies running, so in development an edit reloads the page instead.
if (import.meta.hot) import.meta.hot.accept(() => window.location.reload());
