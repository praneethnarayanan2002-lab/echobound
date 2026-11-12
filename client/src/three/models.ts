import * as THREE from 'three';

/**
 * Painted things, given body. Nothing here is a clean computer model: every object is cut
 * from the game's own paintings and keeps its brushwork and light. A cutout becomes solid by
 * pushing a sheet of it into relief with its depth map, and gets an ink line behind it.
 */

/** A soft round glow with an optional glyph in the middle, for sprites and point clouds. */
export function glowTexture(glyph = '', size = 128): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  if (glyph) {
    g.fillStyle = '#ffffff';
    g.font = `${size * 0.62}px Georgia, serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(glyph, size / 2, size * 0.54);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    // Decoded before it is handed over: a picture that is decoded as it is first drawn holds up that frame.
    img.onload = () => { img.decode().then(() => resolve(img), () => resolve(img)); };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/** Read an image's red channel into a grid of 0..1 values. */
export function sampleGrid(img: HTMLImageElement | HTMLCanvasElement, cols: number, rows: number): Float32Array {
  const c = document.createElement('canvas');
  c.width = cols; c.height = rows;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, cols, rows);
  const px = g.getImageData(0, 0, cols, rows).data;
  const out = new Float32Array(cols * rows);
  for (let i = 0; i < out.length; i++) out[i] = px[i * 4] / 255;
  return out;
}

export interface ReliefPiece {
  group: THREE.Group;
  /** Additive copy used to flash the object with a color. */
  flash: THREE.MeshBasicMaterial;
}

/**
 * A slice of a painted cutout, from `vTop` to `vBottom` down the image (0 = top), as a sheet
 * in relief. The group's origin is the middle of the slice's top edge, so it can hang and swing.
 */
export function reliefPiece(
  texture: THREE.Texture, depth: HTMLImageElement | HTMLCanvasElement | null, width: number, height: number, relief: number, vTop: number, vBottom: number,
): ReliefPiece {
  const SX = 40, SY = Math.max(8, Math.round(72 * (vBottom - vTop)));
  const h = height * (vBottom - vTop);
  const geo = new THREE.PlaneGeometry(width, h, SX, SY);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const grid = depth ? sampleGrid(depth, 96, 160) : null;
  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i), v = vTop + (1 - uv.getY(i)) * (vBottom - vTop);
    uv.setY(i, 1 - v);
    if (grid) {
      const gx = Math.min(95, Math.round(u * 95)), gy = Math.min(159, Math.round(v * 159));
      pos.setZ(i, grid[gy * 96 + gx] * relief);
    }
    pos.setY(i, pos.getY(i) - h / 2);
  }
  pos.needsUpdate = true;
  uv.needsUpdate = true;

  const group = new THREE.Group();
  const paint = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: texture, alphaTest: 0.5, side: THREE.DoubleSide }));
  // The ink line: the same shape in black, a little larger, just behind.
  const ink = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: texture, color: 0x0a0718, alphaTest: 0.5, side: THREE.DoubleSide }));
  ink.scale.set(1.035, 1.012, 1);
  ink.position.set(0, 0.012 * h, -0.06);
  const flash = new THREE.MeshBasicMaterial({ map: texture, color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const glow = new THREE.Mesh(geo, flash);
  glow.position.z = 0.02;
  group.add(ink, paint, glow);
  return { group, flash };
}

export interface PaintedSprite { group: THREE.Group; art: THREE.Sprite; halo: THREE.Sprite }

/** A painted cutout that always faces the camera, with a glow behind it. */
export function paintedSprite(url: string, height: number, aspect: number, haloColor: number, glow: THREE.Texture): PaintedSprite {
  const group = new THREE.Group();
  const mat = new THREE.SpriteMaterial({ transparent: true, opacity: 0, depthWrite: false });
  new THREE.TextureLoader().load(url, (t) => { t.colorSpace = THREE.SRGBColorSpace; mat.map = t; mat.opacity = 1; mat.needsUpdate = true; });
  const art = new THREE.Sprite(mat);
  art.scale.set(height * aspect, height, 1);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: haloColor, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.55 }));
  halo.scale.setScalar(height * 1.5);
  halo.position.z = -0.05;
  group.add(halo, art);
  return { group, art, halo };
}

/** Dispose every geometry, material, and texture under an object. */
export function disposeTree(root: THREE.Object3D) {
  const seen = new Set<{ dispose: () => void }>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) seen.add(m.geometry);
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    for (const mat of mats) {
      const map = (mat as THREE.MeshBasicMaterial).map;
      if (map) seen.add(map);
      seen.add(mat);
    }
  });
  for (const d of seen) d.dispose();
}
