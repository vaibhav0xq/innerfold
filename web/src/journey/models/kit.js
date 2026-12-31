// @ts-nocheck
import * as THREE from 'three';

export const random = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

export function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: true })];
}

export function texture(c, { color = true, repeat } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8;
  t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(...repeat);
  }
  return t;
}

export function clouds(n, layers, seed = 7) {
  const next = random(seed);
  const out = new Float32Array(n * n);
  let sum = 0;
  for (const [cells, weight] of layers) {
    sum += weight;
    const grid = Float32Array.from({ length: cells * cells }, next);
    for (let y = 0; y < n; y++) {
      const fy = (y / n) * cells;
      const iy = Math.floor(fy);
      const sy = (fy - iy) ** 2 * (3 - 2 * (fy - iy));
      const r0 = (iy % cells) * cells;
      const r1 = ((iy + 1) % cells) * cells;
      for (let x = 0; x < n; x++) {
        const fx = (x / n) * cells;
        const ix = Math.floor(fx);
        const sx = (fx - ix) ** 2 * (3 - 2 * (fx - ix));
        const a = ix % cells;
        const b = (ix + 1) % cells;
        out[y * n + x] +=
          ((grid[r0 + a] * (1 - sx) + grid[r0 + b] * sx) * (1 - sy) +
            (grid[r1 + a] * (1 - sx) + grid[r1 + b] * sx) * sy) *
          weight;
      }
    }
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum;
  return out;
}

export function normalMap(height, w, h, strength, repeat) {
  const [c, ctx] = canvas(w, h);
  const img = ctx.createImageData(w, h);
  const at = (x, y) => height[((y + h) % h) * w + ((x + w) % w)];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (at(x - 1, y) - at(x + 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const l = 1 / Math.hypot(dx, dy, 1);
      const i = (y * w + x) * 4;
      img.data[i] = (dx * l * 0.5 + 0.5) * 255;
      img.data[i + 1] = (dy * l * 0.5 + 0.5) * 255;
      img.data[i + 2] = (l * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return texture(c, { color: false, repeat });
}

export function heightOf(c) {
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  const out = new Float32Array(c.width * c.height);
  for (let i = 0; i < out.length; i++) out[i] = d[i * 4] / 255;
  return out;
}

export function wearMap(n, base, smudge, scratches, metal, seed, repeat) {
  const cloud = clouds(
    n,
    [
      [5, 0.5],
      [11, 0.3],
      [27, 0.15],
      [90, 0.08],
    ],
    seed,
  );
  const [c, ctx] = canvas(n, n);
  const img = ctx.createImageData(n, n);
  for (let i = 0; i < n * n; i++) {
    img.data[i * 4 + 1] = Math.max(0, Math.min(1, base + (cloud[i] - 0.5) * 2 * smudge)) * 255;
    img.data[i * 4 + 2] = metal * 255;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const next = random(seed + 3);
  ctx.lineWidth = 0.8;
  for (let i = 0; i < scratches; i++) {
    const x = next() * n;
    const y = next() * n;
    const a = next() * 0.5 - 0.25 + (next() > 0.8 ? 1.3 : 0);
    const l = 20 + next() * 160;
    const v = Math.round((base + 0.08 + next() * 0.2) * 255);
    ctx.strokeStyle = `rgba(0, ${v}, ${metal * 255}, ${0.12 + next() * 0.3})`;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }
  return texture(c, { color: false, repeat });
}

export function setType(ctx, size, { weight = 600, width = 100, spacing = 0 } = {}) {
  ctx.font = `${weight} ${size}px "Special Gothic Variable"`;
  ctx.fontStretch = width <= 80 ? 'condensed' : width <= 90 ? 'semi-condensed' : 'normal';
  ctx.letterSpacing = `${spacing}px`;
}

export function noteEdges(seed = 5) {
  const [c, ctx] = canvas(1024, 256);
  const next = random(seed);
  ctx.fillStyle = '#c9cbb7';
  ctx.fillRect(0, 0, 1024, 256);
  for (let y = 0; y < 256; y += 2) {
    const v = 118 + next() * 116;
    ctx.fillStyle = `rgba(${v + 4}, ${v + 7}, ${v - 14}, 0.9)`;
    ctx.fillRect(0, y, 1024, 1.3);
    for (let i = 0; i < 4; i++) {
      if (next() < 0.5) continue;
      ctx.fillStyle = next() > 0.45 ? 'rgba(38, 56, 44, 0.55)' : 'rgba(246, 244, 226, 0.7)';
      ctx.fillRect(next() * 900, y, 30 + next() * 240, 1.3);
    }
  }
  return c;
}
