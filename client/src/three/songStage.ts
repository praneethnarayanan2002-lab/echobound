import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { hasAsset } from '../assets';
import { PART_COLORS, songSeconds, type PartId, type Song } from '../audio/song';
import { circleArt, circleDataUrl } from '../ui/circleArt';
import bellShape from './bell.generated.json';
import { CLAPPER_PIVOT, splitBellArtwork } from './bellArtwork';
import { BellMotion } from './bellMotion';
import { disposeTree, glowTexture, loadImage, paintedSprite, reliefPiece, sampleGrid, type PaintedSprite, type ReliefPiece } from './models';

/**
 * The song's stage. Everything on it is the game's own painting given depth: the great bell
 * is lifted from the bell-tower art and hung in relief with an ink line around it, the
 * lantern and crystal are their painted selves, and the ending's scene stands behind in
 * relief. Each part of the song is a ribbon of notes climbing around the bell. The camera
 * glides to a new place for every line, unhurried, and pulls back on the last note.
 *
 * Driven entirely by the song's beat, so it holds still when the music does.
 */
const PARTS: PartId[] = ['melody', 'harmony', 'rhythm', 'voice', 'bell'];
const ENDING_LIGHT = { restore: 0xffc266, remix: 0x5df0b0, quiet: 0xcdbcff } as const;
/** Where the camera stands for the opening and then for each of the five lines. Radians around the bell, and height. */
const SHOTS: [number, number, number][] = [[-0.3, -1.5, 0.02], [-0.2, -0.9, -0.015], [0.16, -0.4, 0.015], [-0.08, 0.3, -0.015], [0.26, 0.1, 0.012], [0, 0.7, 0]];
/** The bell painting: size on stage, how far it stands out, and where the chain meets the beam. */
const BELL = { height: 4.9, aspect: bellShape.aspect, relief: 0.95, split: bellShape.split, top: 2.75 };
/** The tower of circles: each part's height around the bell and its radius. The great seal lies on the floor. */
const CIRCLES: Record<PartId, { y: number; r: number }> = { melody: { y: -1.9, r: 3.3 }, harmony: { y: -0.7, r: 2.9 }, rhythm: { y: 0.5, r: 2.6 }, voice: { y: 1.7, r: 2.3 }, bell: { y: -2.75, r: 5.4 } };
const GOLD = new THREE.Color(0xffd98a);
const ease = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

interface Seal { part: PartId; group: THREE.Group; rings: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[]; shown: number; color: THREE.Color }
interface Ribbon { part: PartId; curve: THREE.CatmullRomCurve3; tube: THREE.Mesh<THREE.TubeGeometry, THREE.MeshBasicMaterial>; notes: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>; offsets: Float32Array; indexCount: number; pulse: number }

export interface SongStageOptions { plateUrl: string; depthUrl: string; quality: 'high' | 'medium' | 'low'; still: boolean }

export class SongStage {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.1, 80);
  private composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null;
  private yoke: ReliefPiece | null = null;
  private bell: ReliefPiece | null = null;
  private clapper: ReliefPiece | null = null;
  private bellMotion = new BellMotion();
  private lantern: PaintedSprite;
  private companion: PaintedSprite | null = null;
  private moth: PaintedSprite | null = null;
  private orbs: THREE.Points | null = null;
  private ribbons: Ribbon[] = [];
  private seals: Seal[] = [];
  /** The bell lit from inside, faded in over the plain bell when the last note lands. */
  private ringing: THREE.MeshBasicMaterial[] = [];
  /** Everything of the lit bell below this plane shows: the gold rises through the bronze from the lip to the crown. */
  private lightLine = new THREE.Plane(new THREE.Vector3(0, -1, 0), -10);
  /** The whole town with its windows lit, shown behind everything once the song is home. */
  private townLit: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | null = null;
  private stormLevel = 0;
  private backdrop: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | null = null;
  /** The painting turns most of the way with the camera, so it always fills the view but still shifts in depth. */
  private backdropPivot = new THREE.Group();
  private dust: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private groundRings: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>[] = [];
  private glow = glowTexture();
  private noteTex = [glowTexture('♪'), glowTexture('♫')];
  private song: Song;
  private opts: SongStageOptions;
  private lastBeat = -1;
  private noteCursor = 0;
  private time = 0;
  private swing = 0;
  private swingVel = 0;
  private climax = 0;
  private lanternPulse = 0;
  private companionPulse = 0;
  private bellFlash = 0;
  private punch = 0;
  private cam = { angle: SHOTS[0][0], y: SHOTS[0][1], roll: SHOTS[0][2], va: 0, vy: 0, vr: 0 };
  private disposed = false;
  /** False until the pictures are loaded and the shaders built, so the first frames drawn are whole ones. */
  private ready = false;
  /** True while a film covers the whole stage: the stage keeps time but draws nothing. */
  private covered = false;

  constructor(canvas: HTMLCanvasElement, song: Song, opts: SongStageOptions) {
    this.song = song;
    this.opts = opts;
    const r = new THREE.WebGLRenderer({ canvas, antialias: opts.quality !== 'low', alpha: false, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, opts.quality === 'high' ? 1.5 : 1));
    // Painted colors are shown as painted: nothing here is relit or tone-mapped.
    r.toneMapping = THREE.NoToneMapping;
    r.setClearColor(0x07061a, 1);
    r.localClippingEnabled = true;
    this.renderer = r;
    this.scene.fog = new THREE.FogExp2(0x0b0a24, 0.016);
    this.scene.add(this.backdropPivot);

    // The traveler's lantern carries the melody; it hangs in the air to the left of the bell.
    this.lantern = paintedSprite('/art/prop_lantern.webp', 2.1, 435 / 1108, 0xffb84a, this.glow);
    this.lantern.group.position.set(-2.75, -0.2, 0.6);
    this.scene.add(this.lantern.group);

    const voice = song.lines.find((l) => l.part === 'voice');
    if (voice) {
      // What you brought down from the tower joins on the right: the keeper's lantern, or the crystal.
      this.companion = voice.layer === 'keeper'
        ? paintedSprite('/art/prop_lantern.webp', 2.3, 435 / 1108, 0xbfd8ff, this.glow)
        : paintedSprite('/art/prop_crystal.webp', 1.5, 320 / 400, 0x5ef3e0, this.glow);
      if (voice.layer === 'keeper') this.companion.art.material.color.setHex(0xcfdcff);
      this.companion.group.position.set(2.75, -0.1, 0.5);
      this.companion.group.scale.setScalar(0.001);
      this.scene.add(this.companion.group);
    }
    const harmony = song.lines.find((l) => l.part === 'harmony');
    if (harmony?.layer === 'moth') {
      this.moth = paintedSprite('/art/char_moth_up.webp', 0.62, 720 / 480, 0xffe6b0, this.glow);
      this.moth.group.visible = false;
      this.scene.add(this.moth.group);
    } else if (harmony) {
      // The lantern you followed: a few warm lights circling.
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(5 * 3), 3));
      this.orbs = new THREE.Points(geo, new THREE.PointsMaterial({ map: this.glow, color: 0xffb060, size: 0.55, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      this.scene.add(this.orbs);
    }

    this.buildRibbons();
    this.buildSeals();

    // Slow motes of light through the whole space.
    const n = opts.quality === 'low' ? 120 : 320;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * 16; pos[i * 3 + 1] = (Math.random() - 0.5) * 10; pos[i * 3 + 2] = (Math.random() - 0.5) * 12 - 1; }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ map: this.glow, color: 0xffe2b0, size: 0.09, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.scene.add(this.dust);

    // The ring of light the last note sends out.
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 96), new THREE.MeshBasicMaterial({ color: ENDING_LIGHT[song.ending], transparent: true, opacity: 0, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = -1.9;
    this.scene.add(this.ring);
    for (let i = 0; i < 3; i++) {
      const g = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 72), new THREE.MeshBasicMaterial({ color: PART_COLORS.rhythm, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
      g.rotation.x = -Math.PI / 2;
      g.position.y = -2.6;
      g.userData.life = 1;
      this.groundRings.push(g);
      this.scene.add(g);
    }

    if (opts.quality !== 'low') {
      const composer = new EffectComposer(r);
      composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.45, 0.6, 0.8);
      composer.addPass(this.bloom);
      composer.addPass(new OutputPass());
      this.composer = composer;
    }
    // Shaders are built in the background before the first frame is drawn. Built on first use, each
    // one would hold a frame up.
    void Promise.all([this.loadBell(), this.loadBackdrop()])
      .then(() => (this.disposed ? undefined : this.renderer.compileAsync(this.scene, this.camera)))
      .catch(() => undefined)
      .then(() => { this.ready = true; });
    this.resize();
    this.placeCamera(0);
  }

  /** The great bell, from the bell-tower painting: beam and shackle fixed, chain and bell free to swing. */
  private async loadBell() {
    const [art, depth] = await Promise.all([loadImage('/art/prop_bell.webp'), loadImage('/art/prop_bell-depth.webp')]);
    if (this.disposed || !art) return;
    const layers = splitBellArtwork(art);
    // Remove the old clapper's raised depth from the bowl as well as its paint.
    const bodyDepth = depth ? splitBellArtwork(depth).body : null;
    const tex = new THREE.CanvasTexture(layers.body);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    const w = BELL.height * BELL.aspect;
    this.yoke = reliefPiece(tex, depth, w, BELL.height, BELL.relief, 0, BELL.split);
    this.bell = reliefPiece(tex, bodyDepth, w, BELL.height, BELL.relief, BELL.split, 1);
    const clapperTex = new THREE.CanvasTexture(layers.clapper);
    clapperTex.colorSpace = THREE.SRGBColorSpace;
    this.clapper = reliefPiece(clapperTex, depth, w, BELL.height, BELL.relief, CLAPPER_PIVOT, 1);
    this.clapper.group.position.set(0, BELL.height * (BELL.split - CLAPPER_PIVOT), 0.015);
    this.bell.group.add(this.clapper.group);
    this.yoke.group.position.set(0, BELL.top, -BELL.relief * 0.55);
    this.bell.group.position.set(0, BELL.top - BELL.height * BELL.split, -BELL.relief * 0.55);
    this.scene.add(this.yoke.group, this.bell.group);
    if (bellShape.ringing) {
      const lit = await loadImage('/art/prop_bell_ringing.webp');
      if (this.disposed || !lit) return;
      const litLayers = splitBellArtwork(lit);
      const litTex = new THREE.CanvasTexture(litLayers.body);
      litTex.colorSpace = THREE.SRGBColorSpace;
      litTex.needsUpdate = true;
      const litClapperTex = new THREE.CanvasTexture(litLayers.clapper);
      litClapperTex.colorSpace = THREE.SRGBColorSpace;
      for (const piece of [this.yoke, this.bell, this.clapper]) {
        const paint = piece.group.children[1] as THREE.Mesh<THREE.BufferGeometry>;
        const mat = new THREE.MeshBasicMaterial({ map: piece === this.clapper ? litClapperTex : litTex, transparent: true, opacity: 1, alphaTest: 0.02, depthWrite: false, side: THREE.DoubleSide, clippingPlanes: [this.lightLine] });
        const mesh = new THREE.Mesh(paint.geometry, mat);
        mesh.position.z = 0.012;
        piece.group.add(mesh);
        this.ringing.push(mat);
      }
    }
  }

  /** The ending's painting, behind the bell: a little soft, and pushed into relief by its depth map. */
  private async loadBackdrop() {
    const [plate, depth] = await Promise.all([loadImage(this.opts.plateUrl), loadImage(this.opts.depthUrl)]);
    if (this.disposed || !plate) return;
    const soft = document.createElement('canvas');
    soft.width = 960; soft.height = 540;
    const sg = soft.getContext('2d')!;
    sg.imageSmoothingQuality = 'high';
    if ('filter' in sg) sg.filter = 'blur(3px)';
    sg.drawImage(plate, -10, -6, 980, 552);
    const map = new THREE.CanvasTexture(soft);
    map.colorSpace = THREE.SRGBColorSpace;

    const W = 34, H = W * (9 / 16), SX = 96, SY = 54;
    const geo = new THREE.PlaneGeometry(W, H, SX, SY);
    if (depth) {
      const grid = sampleGrid(depth, SX + 1, SY + 1);
      const p = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) p.setZ(i, grid[i] * 5.5);
      p.needsUpdate = true;
    }
    this.backdrop = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, color: 0x6f6a8c, fog: false }));
    this.backdrop.position.set(0, 1.2, -17);
    this.backdropPivot.add(this.backdrop);
    this.fitBackdrop();
    if (hasAsset('scenes', 'town-lit')) {
      const [town, townDepth] = await Promise.all([loadImage('/art/scene-town-lit.webp'), loadImage('/art/scene-town-lit-depth.webp')]);
      if (this.disposed || !town) return;
      const tex = new THREE.Texture(town);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      const tg = new THREE.PlaneGeometry(W, H, SX, SY);
      if (townDepth) {
        const grid = sampleGrid(townDepth, SX + 1, SY + 1);
        const tp = tg.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < tp.count; i++) tp.setZ(i, grid[i] * 5.5);
        tp.needsUpdate = true;
      }
      this.townLit = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, fog: false, depthWrite: false }));
      this.townLit.position.set(0, 1.2, -16.9);
      this.townLit.scale.copy(this.backdrop.scale);
      this.backdropPivot.add(this.townLit);
    }
  }

  private buildRibbons() {
    PARTS.forEach((part, k) => {
      if (!this.song.lines.some((l) => l.part === part)) return;
      const pts: THREE.Vector3[] = [];
      const turns = 1.7, radius = 1.9 + k * 0.2, phase = (k / PARTS.length) * Math.PI * 2;
      for (let i = 0; i <= 80; i++) {
        const u = i / 80, a = phase + u * turns * Math.PI * 2;
        // Wide at the bottom, drawing in as it climbs past the crown.
        const rr = radius * (1.12 - 0.35 * u) + Math.sin(u * 9 + k) * 0.05;
        pts.push(new THREE.Vector3(Math.cos(a) * rr, -2.9 + u * 6.4, Math.sin(a) * rr));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const color = PART_COLORS[part];
      const tubeGeo = new THREE.TubeGeometry(curve, 260, 0.022, 6, false);
      const tube = new THREE.Mesh(tubeGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      tubeGeo.setDrawRange(0, 0);
      const count = this.opts.quality === 'low' ? 10 : 22;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
      const offsets = new Float32Array(count);
      for (let i = 0; i < count; i++) offsets[i] = (i + Math.random() * 0.6) / count;
      const notes = new THREE.Points(geo, new THREE.PointsMaterial({ map: this.noteTex[k % 2], color, size: 0.5, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      this.scene.add(tube, notes);
      this.ribbons.push({ part, curve, tube, notes, offsets, indexCount: tubeGeo.index!.count, pulse: 0 });
    });
  }

  /** The circles of the song: one per part, lying flat around the bell, each ring turning its own way. */
  private buildSeals() {
    const loader = new THREE.TextureLoader();
    for (const part of PARTS) {
      if (!this.song.lines.some((l) => l.part === part)) continue;
      const { y, r } = CIRCLES[part];
      const art = circleArt(part);
      const group = new THREE.Group();
      group.position.y = y;
      group.rotation.x = -Math.PI / 2;
      const color = new THREE.Color(PART_COLORS[part]);
      // Around the bell only the rings are drawn; the floor seal also carries its emblem.
      const layers = part === 'bell' ? (['outer', 'middle', 'center'] as const) : (['outer', 'middle'] as const);
      const rings = layers.map((ring, i) => {
        const painted = hasAsset('circles', `${part}-${ring}`);
        const tex = loader.load(painted ? `/art/circles/${part}-${ring}.webp` : circleDataUrl(art[ring]));
        tex.colorSpace = THREE.SRGBColorSpace;
        const mat = new THREE.MeshBasicMaterial({ map: tex, color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), mat);
        mesh.position.z = i * 0.01;
        group.add(mesh);
        return mesh;
      });
      group.scale.setScalar(0.3);
      this.scene.add(group);
      this.seals.push({ part, group, rings, shown: 0, color });
    }
  }

  resize() {
    const c = this.renderer.domElement;
    const w = c.clientWidth || window.innerWidth, h = c.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.composer?.setSize(w, h);
    this.camera.aspect = w / h;
    // Narrow screens need a wider lens to keep the whole bell in view.
    this.camera.fov = w / h < 1 ? 64 : w / h < 1.4 ? 50 : 40;
    this.camera.updateProjectionMatrix();
    this.fitBackdrop();
  }

  /** Scale the painting so it always fills the view, however tall the screen. */
  private fitBackdrop() {
    if (!this.backdrop) return;
    const needH = 2 * Math.tan((this.camera.fov * Math.PI) / 360) * 27 * 1.25, needW = needH * this.camera.aspect * 1.2;
    this.backdrop.scale.setScalar(Math.max(1, needH / 19.1, needW / 34));
    this.townLit?.scale.copy(this.backdrop.scale);
  }

  /** Ease the camera toward the current line's shot: a slow, weighty glide that takes a couple of seconds to settle. */
  private placeCamera(dt: number) {
    const lineNow = this.song.lines.filter((l) => this.lastBeat >= l.startBeat).length;
    const [ta, ty, tr] = this.opts.still ? [0, 0, 0] : this.climax > 0.25 ? SHOTS[5] : SHOTS[Math.min(4, lineNow)];
    const c = this.cam;
    if (this.opts.still || dt === 0) { if (this.opts.still) { c.angle = ta; c.y = ty; c.roll = tr; } }
    else {
      const k = 3.2, d = 3.4;
      c.va += ((ta - c.angle) * k - c.va * d) * dt; c.angle += c.va * dt;
      c.vy += ((ty - c.y) * k - c.vy * d) * dt; c.y += c.vy * dt;
      c.vr += ((tr - c.roll) * k - c.vr * d) * dt; c.roll += c.vr * dt;
    }
    const drift = this.opts.still ? 0 : Math.sin(this.time * 0.17) * 0.06;
    const radius = 9.4 - this.punch * 0.1 + this.climax * 2.2;
    this.camera.position.set(Math.sin(c.angle + drift) * radius, c.y, Math.cos(c.angle + drift) * radius);
    this.camera.lookAt(0, -1.25 + c.y * 0.12, 0);
    this.camera.rotateZ(c.roll);
    this.backdropPivot.rotation.y = (c.angle + drift) * 0.82;
    this.backdropPivot.position.y = c.y * 0.5;
  }

  /** Something in a part just sounded: its ribbon flares, and what plays it answers. */
  private onNote(part: PartId, inst: string, velocity: number) {
    const ribbon = this.ribbons.find((r) => r.part === part);
    if (ribbon) ribbon.pulse = Math.min(1.4, ribbon.pulse + 0.45 + velocity * 0.6);
    if (inst === 'lead' || (inst === 'bell' && part === 'melody')) this.lanternPulse = 1;
    if (inst === 'lead' && velocity > 0.5) this.punch = 1;
    if (inst === 'second' || inst === 'choir') this.companionPulse = 1;
    if (inst === 'pulse') {
      const g = this.groundRings.find((q) => q.userData.life >= 1) ?? this.groundRings[0];
      g.userData.life = 0;
      this.swingVel += 0.14;
    }
    if (inst === 'bell' && part === 'melody') this.swingVel += 0.06;
  }

  /** A part has just joined: the bell takes its color for a moment. */
  private onJoin(part: PartId) {
    this.bellFlash = 1;
    for (const piece of [this.yoke, this.bell, this.clapper]) piece?.flash.color.setHex(PART_COLORS[part]);
    this.swingVel += 0.5;
  }

  private strike() {
    this.climax = 1;
    this.swingVel += 2.6;
    this.onJoin('bell');
    this.ring.userData.t = 0;
  }

  /** The storm's answer (Remix): the camera opens and a ring of its colour spreads, the bell untouched. */
  private shatter() {
    this.climax = 1;
    this.ring.userData.t = 0;
  }

  /** Advance to a beat of the song and draw. `dt` is real seconds since the last call. */
  update(beat: number, dt: number) {
    if (this.disposed) return;
    const song = this.song, still = this.opts.still;
    if (beat > this.lastBeat) this.time += dt;
    const t = this.time;

    // Notes that sounded, and parts that joined, since the last frame.
    while (this.noteCursor < song.notes.length && song.notes[this.noteCursor].beat <= beat) {
      const n = song.notes[this.noteCursor++];
      this.onNote(n.part, n.inst, n.vel);
    }
    for (const part of PARTS) {
      if (part === 'bell' || !song.lines.some((l) => l.part === part)) continue;
      const at = song.partBeats[part] - 0.5;
      if (this.lastBeat < at && beat >= at) this.onJoin(part);
    }
    const hasBell = song.lines.some((line) => line.part === 'bell');
    // Let the music's ornamentation settle before contact, leaving the painted bell clear.
    const fromStrike = songSeconds(song, beat) - songSeconds(song, song.answerBeat);
    const focus = hasBell ? ease(clamp01((fromStrike + 1.1) / 1.1)) : 0;
    const bellFrame = this.bellMotion.advance(song, beat, dt, this.bell?.group.rotation.z ?? 0, still);
    if (bellFrame.strike) this.strike();
    // In Remix the storm answers in the bell's place: the wide shot and a burst of the ending's
    // colour, with the bell itself left still and dark.
    else if (bellFrame.answer && song.ending === 'remix') this.shatter();
    this.lastBeat = beat;

    // The bell: a damped swing pushed by the music, hanging from where the chain meets the beam.
    this.swingVel += -this.swing * 9 * dt - this.swingVel * 0.9 * dt;
    this.swing += this.swingVel * dt;
    if (this.bell) this.bell.group.rotation.z = still ? 0 : this.swing * 0.15 + Math.sin(t * 0.9) * 0.012;
    if (this.clapper) this.clapper.group.rotation.z = bellFrame.angle;
    this.bellFlash *= Math.max(0, 1 - dt * 1.5);
    for (const piece of [this.yoke, this.bell, this.clapper]) if (piece) piece.flash.opacity = this.bellFlash * (0.75 - focus * 0.61);

    for (const r of this.ribbons) {
      const since = beat - (song.partBeats[r.part] - 0.5);
      const reveal = r.part === 'bell' ? clamp01(since / 1.2) : clamp01(since / 5);
      r.pulse *= Math.max(0, 1 - dt * 3.2);
      r.tube.geometry.setDrawRange(0, Math.floor((r.indexCount * ease(reveal)) / 36) * 36);
      r.tube.material.opacity = reveal > 0 ? (0.5 + r.pulse * 0.5) * (1 - focus) : 0;
      r.notes.material.opacity = reveal > 0 ? (0.8 + r.pulse * 0.2) * (1 - focus) : 0;
      r.notes.material.size = 0.46 + r.pulse * 0.24;
      const p = r.notes.geometry.attributes.position as THREE.BufferAttribute;
      const v = new THREE.Vector3();
      for (let i = 0; i < r.offsets.length; i++) {
        const u = ((r.offsets[i] + (still ? 0 : t * 0.045)) % 1) * ease(reveal);
        r.curve.getPointAt(Math.min(0.999, u), v);
        p.setXYZ(i, v.x, v.y + (still ? 0 : Math.sin(t * 2 + i) * 0.04), v.z);
      }
      p.needsUpdate = true;
    }

    // The storm's two bars: everything dims and flickers, then steadies when the older voice arrives.
    const inBreak = !!song.breakBeats && beat >= song.breakBeats[0] && beat < song.breakBeats[1];
    this.stormLevel += ((inBreak ? 1 : 0) - this.stormLevel) * Math.min(1, dt * (inBreak ? 2.5 : 1.6));
    const flicker = this.stormLevel > 0.05 && !still ? 0.55 + 0.45 * Math.sin(t * 31) * Math.sin(t * 7.3) : 1;
    const healed = song.motherBeat !== null && beat >= song.motherBeat;
    const home = song.codaBeat !== null && beat >= song.codaBeat ? clamp01((beat - song.codaBeat) / 10) : 0;
    for (const seal of this.seals) {
      const joined = beat >= song.partBeats[seal.part] - 0.5;
      seal.shown += ((joined ? 1 : 0) - seal.shown) * Math.min(1, dt * 2.2);
      const ribbon = this.ribbons.find((r) => r.part === seal.part);
      const level = seal.shown * (0.55 + (ribbon?.pulse ?? 0) * 0.3) * (1 - this.stormLevel * 0.65) * flicker * (1 - home * 0.7) * (1 - focus);
      seal.group.scale.setScalar(0.3 + 0.7 * ease(seal.shown) + home * 0.5);
      // Once she is singing too, every circle turns gold.
      seal.rings.forEach((ring, i) => {
        ring.material.opacity = Math.min(1, level * (i === 2 ? 1.2 : 1));
        ring.material.color.lerp(healed ? GOLD : seal.color, Math.min(1, dt * 1.5));
        if (!still) ring.rotation.z += dt * (i === 0 ? 0.16 : i === 1 ? -0.24 : 0) * (1 + this.climax * 4);
      });
      // At the end the circles lift away upward.
      seal.group.position.y = CIRCLES[seal.part].y + home * (seal.part === 'bell' ? 0.4 : 3.5);
    }
    // As the last line is sung the restored melody reaches the bell: gold light climbs through its
    // engravings from the lip upward, and has filled it by the time the last note is answered.
    // Only in Restore: in Remix the old bell stays silent and dark, and in Quiet it is left to rest.
    if (song.ending === 'restore' && song.motherBeat !== null && song.codaBeat !== null) {
      const bottom = BELL.top - BELL.height - 0.1, top = BELL.top + 0.2;
      const rise = clamp01((beat - song.motherBeat) / Math.max(1, song.answerBeat - song.motherBeat));
      this.lightLine.constant = bottom + (top - bottom) * (beat >= song.answerBeat ? 1 : ease(rise) * 0.86);
    }
    if (this.townLit) this.townLit.material.opacity = home;

    // Lantern, companion, moth.
    this.lanternPulse *= Math.max(0, 1 - dt * 4);
    this.companionPulse *= Math.max(0, 1 - dt * 2.4);
    this.punch *= Math.max(0, 1 - dt * 5);
    const lp = this.lanternPulse;
    this.lantern.group.position.y = -0.2 + (still ? 0 : Math.sin(t * 1.1) * 0.09);
    this.lantern.art.material.rotation = still ? 0 : Math.sin(t * 0.8) * 0.05;
    this.lantern.halo.scale.setScalar(3.1 + lp * 1.5);
    this.lantern.halo.material.opacity = 0.42 + lp * 0.4;
    if (this.companion) {
      const joined = beat >= song.partBeats.voice - 0.5;
      const s = this.companion.group.scale.x + ((joined ? 1 : 0.001) - this.companion.group.scale.x) * Math.min(1, dt * 4);
      this.companion.group.scale.setScalar(s);
      this.companion.group.position.y = -0.1 + (still ? 0 : Math.sin(t * 0.9 + 2) * 0.11);
      this.companion.art.material.rotation = still ? 0 : Math.sin(t * 0.7 + 1) * 0.06;
      this.companion.halo.scale.setScalar(2.6 + this.companionPulse * 1.6);
      this.companion.halo.material.opacity = 0.4 + this.companionPulse * 0.45;
    }
    const harmonyOn = beat >= song.partBeats.harmony - 0.5;
    if (this.moth) {
      const a = still ? 0.8 : t * 0.7;
      this.moth.group.visible = harmonyOn;
      this.moth.group.position.set(Math.cos(a) * 1.9, 1.55 + Math.sin(t * 1.9) * 0.14, Math.sin(a) * 1.9);
      this.moth.art.scale.set(0.93 * (0.82 + 0.18 * Math.abs(Math.sin(t * 11))), 0.62, 1);
    }
    if (this.orbs) {
      const p = this.orbs.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const a = (still ? 0 : t * 0.4) + (i / p.count) * Math.PI * 2;
        p.setXYZ(i, Math.cos(a) * 1.9, 1.2 + Math.sin(a * 2 + i) * 0.35, Math.sin(a) * 1.9);
      }
      p.needsUpdate = true;
      const m = this.orbs.material as THREE.PointsMaterial;
      m.opacity += ((harmonyOn ? 0.95 : 0) - m.opacity) * Math.min(1, dt * 2);
    }

    // The rhythm underfoot.
    for (const g of this.groundRings) {
      const life = Math.min(1, (g.userData.life as number) + dt * 0.9);
      g.userData.life = life;
      g.scale.setScalar(1 + life * 4.5);
      g.material.opacity = life < 1 ? (1 - life) * 0.55 * (1 - focus) : 0;
    }

    // The last note.
    this.climax *= Math.max(0, 1 - dt * 0.34);
    if (typeof this.ring.userData.t === 'number') {
      const rt = (this.ring.userData.t as number) + dt;
      this.ring.userData.t = rt;
      this.ring.scale.setScalar(1 + rt * 4.5);
      this.ring.material.opacity = Math.max(0, 0.42 - rt * 0.34);
    }
    const after = hasBell && beat >= song.lastNoteBeat ? clamp01((beat - song.lastNoteBeat) / 3) : 0;
    if (this.backdrop) {
      // The town brightens when its song is whole.
      const lift = (0.5 + after * (song.ending === 'quiet' ? 0.18 : 0.36) + this.climax * 0.06) * (1 - this.stormLevel * 0.5) * (this.stormLevel > 0.05 ? 0.8 + 0.5 * Math.max(0, flicker - 0.7) : 1);
      this.backdrop.material.color.setRGB(lift, lift * 0.96, lift * 1.1);
    }
    if (this.bloom) this.bloom.strength = 0.45 - focus * 0.1 + this.climax * 0.12;
    this.dust.material.opacity = 0.55 - focus * 0.35;
    if (!still) this.dust.rotation.y = t * 0.012;

    this.placeCamera(dt);
    if (!this.ready || this.covered) return;
    if (this.composer) this.composer.render(dt); else this.renderer.render(this.scene, this.camera);
  }

  /** Stop drawing while something else fills the screen (the film of the town waking). */
  cover(on: boolean) { this.covered = on; }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    disposeTree(this.scene);
    this.glow.dispose();
    for (const t of this.noteTex) t.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
  }
}
