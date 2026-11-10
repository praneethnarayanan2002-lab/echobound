import { Application, Container } from 'pixi.js';
import { AdvancedBloomFilter } from 'pixi-filters';
import { ParticlePool } from './particles';
import { makeGlowTexture } from './textures';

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

      this.glow = new ParticlePool(makeGlowTexture(64), capacity);
      this.fx.addChild(this.glow.container);
      this.bloom = new AdvancedBloomFilter({ threshold: 0.35, bloomScale: 1.1, brightness: 1.0, blur: 6, quality: 4 });
      this.fx.filters = [this.bloom];
      // A filter area equal to the screen avoids recomputing bounds for thousands of particles.
      this.fx.filterArea = app.screen;
      app.stage.addChild(this.bg, this.fx, this.top);

      app.ticker.add((ticker) => this.frame(ticker.elapsedMS));
      // Rendering pauses while the tab is hidden. In development, `?keepalive` keeps the loop
      // running from a timer instead, so behaviour can be inspected in a background pane.
      const keepAlive = import.meta.env.DEV && new URLSearchParams(window.location.search).has('keepalive');
      let timer: number | null = null;
      const onVisibility = () => {
        if (!this.app) return;
        if (timer !== null) { window.clearInterval(timer); timer = null; }
        if (document.hidden) {
          this.app.ticker.stop();
          if (keepAlive) timer = window.setInterval(() => this.app?.ticker.update(performance.now()), 16);
        } else { this.acc = 0; this.app.ticker.start(); }
      };
      document.addEventListener('visibilitychange', onVisibility);
      if (document.hidden) onVisibility();
      this.ready = true;
    })();
    return this.initPromise;
  }

  get width() { return this.app ? this.app.screen.width : window.innerWidth; }
  get height() { return this.app ? this.app.screen.height : window.innerHeight; }

  onStep(fn: StepFn): () => void { this.steppers.add(fn); return () => this.steppers.delete(fn); }
  onRender(fn: RenderFn): () => void { this.renderers.add(fn); return () => this.renderers.delete(fn); }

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

    this.acc += ms / 1000;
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
