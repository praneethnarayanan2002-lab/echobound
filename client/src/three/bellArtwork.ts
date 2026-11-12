/** The original painted clapper, separated at load time. No replacement artwork is used. */
export const CLAPPER_PIVOT = 0.37;

export function splitBellArtwork(image: HTMLImageElement) {
  const w = image.naturalWidth, h = image.naturalHeight;
  const makeCanvas = () => {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    return canvas;
  };
  const body = makeCanvas(), clapper = makeCanvas(), mask = makeCanvas();
  const bg = body.getContext('2d', { willReadFrequently: true })!;
  const cg = clapper.getContext('2d')!;
  const mg = mask.getContext('2d', { willReadFrequently: true })!;
  bg.drawImage(image, 0, 0);

  // Outline traced on the existing 740 x 1150 painting, scaled with its texture.
  // The thin stem and rounded head stay intact, including their painted dark outline.
  mg.save();
  mg.scale(w / 740, h / 1150);
  mg.beginPath();
  mg.moveTo(350, 915); mg.lineTo(392, 915); mg.lineTo(392, 976);
  mg.bezierCurveTo(391, 981, 401, 983, 401, 994); mg.lineTo(401, 1012);
  mg.bezierCurveTo(429, 1024, 443, 1046, 443, 1075);
  mg.bezierCurveTo(444, 1106, 422, 1130, 392, 1139);
  mg.bezierCurveTo(392, 1156, 351, 1156, 351, 1139);
  mg.bezierCurveTo(319, 1131, 299, 1106, 299, 1075);
  mg.bezierCurveTo(299, 1048, 316, 1025, 343, 1012);
  mg.lineTo(343, 994); mg.bezierCurveTo(343, 983, 351, 981, 350, 976);
  mg.closePath(); mg.fillStyle = '#fff'; mg.fill(); mg.restore();

  cg.drawImage(image, 0, 0);
  cg.globalCompositeOperation = 'destination-in';
  cg.drawImage(mask, 0, 0);
  cg.globalCompositeOperation = 'source-over';

  // Continue the inner bowl underneath the old clapper using nearby pixels of this
  // same painting. Below the rear rim the neighbours are transparent, so it stays open.
  // Do this for the lit texture too; otherwise its overlay would bring back a second clapper.
  const pixels = bg.getImageData(0, 0, w, h);
  const original = new Uint8ClampedArray(pixels.data);
  const cut = mg.getImageData(0, 0, w, h).data;
  const margin = Math.max(3, Math.round(w * 0.014));
  for (let y = Math.floor(h * 0.79); y < h; y++) {
    let left = -1, right = -1;
    for (let x = Math.floor(w * 0.39); x < Math.ceil(w * 0.61); x++) {
      if (cut[(y * w + x) * 4 + 3]) { if (left < 0) left = x; right = x; }
    }
    if (left < 0) continue;
    const lx = Math.max(0, left - margin), rx = Math.min(w - 1, right + margin);
    const li = (y * w + lx) * 4, ri = (y * w + rx) * 4;
    for (let x = left; x <= right; x++) {
      const i = (y * w + x) * 4, blend = cut[i + 3] / 255, u = (x - lx) / (rx - lx);
      for (let channel = 0; channel < 4; channel++) {
        const behind = original[li + channel] * (1 - u) + original[ri + channel] * u;
        pixels.data[i + channel] = original[i + channel] * (1 - blend) + behind * blend;
      }
    }
  }
  bg.putImageData(pixels, 0, 0);
  return { body, clapper };
}
