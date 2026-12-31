import * as THREE from 'three';

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('2D canvas is not available');
  return [c, ctx];
}

export async function digitTexture(): Promise<THREE.DataTexture> {
  const w = 192;
  const h = 256;
  await document.fonts.load('600 200px "Special Gothic Variable"', '0123456789').catch(() => []);
  const [, ctx] = canvas(w * 10, h);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w * 10, h);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '600 246px "Special Gothic Variable", "Arial Narrow", sans-serif';
  for (let i = 0; i < 10; i++) ctx.fillText(String(i), i * w + w / 2, h * 0.5 + 81);
  const rgba = ctx.getImageData(0, 0, w * 10, h).data;
  const red = new Uint8Array(w * 10 * h);
  for (let i = 0; i < red.length; i++) red[i] = rgba[i * 4] ?? 0;
  const t = new THREE.DataTexture(red, w * 10, h, THREE.RedFormat);
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

export function noiseTexture(): THREE.DataTexture {
  const n = 256;
  let seed = 20261224;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const cloud = new Float32Array(n * n);
  for (const [cells, weight] of [
    [4, 0.5],
    [8, 0.27],
    [16, 0.15],
    [32, 0.08],
  ] as const) {
    const grid = Float32Array.from({ length: cells * cells }, random);
    const at = (x: number, y: number) => grid[(y % cells) * cells + (x % cells)] ?? 0;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const fx = (x / n) * cells;
        const fy = (y / n) * cells;
        const ix = Math.floor(fx);
        const iy = Math.floor(fy);
        const sx = (fx - ix) ** 2 * (3 - 2 * (fx - ix));
        const sy = (fy - iy) ** 2 * (3 - 2 * (fy - iy));
        const top = at(ix, iy) * (1 - sx) + at(ix + 1, iy) * sx;
        const low = at(ix, iy + 1) * (1 - sx) + at(ix + 1, iy + 1) * sx;
        cloud[y * n + x] = (cloud[y * n + x] ?? 0) + (top * (1 - sy) + low * sy) * weight;
      }
    }
  }
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    const row = random();
    let run = random();
    for (let x = 0; x < n; x++) {
      if (random() < 0.045) run = random();
      const i = (y * n + x) * 4;
      data[i] = Math.round((row * 0.6 + run * 0.4) * 255);
      data[i + 1] = Math.round((cloud[y * n + x] ?? 0) * 255);
      data[i + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

export interface Prints {
  hundred: THREE.Texture;
  twenty: THREE.Texture;
  strap: THREE.Texture;
}

export async function prints(): Promise<Prints> {
  const load = async (name: string) => {
    const t = await new THREE.TextureLoader().loadAsync(`/prints/${name}.webp`);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  const [hundred, twenty, strap] = await Promise.all([
    load('note-100'),
    load('note-20'),
    load('strap'),
  ]);
  return { hundred, twenty, strap };
}

export function slatTexture(count: number): THREE.CanvasTexture {
  const n = 512;
  const [c, ctx] = canvas(8, n);
  const img = ctx.createImageData(8, n);
  const soft = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  for (let y = 0; y < n; y++) {
    const x = (0.5 - (y + 0.5) / n) * count;
    const f = x - Math.floor(x);
    const v = Math.round((soft(0.17, 0.31, f) - soft(0.69, 0.83, f)) * 255);
    for (let i = 0; i < 8; i++) img.data.set([v, v, v, 255], (y * 8 + i) * 4);
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function edgeTexture(): THREE.CanvasTexture {
  const [c, ctx] = canvas(256, 128);
  ctx.fillStyle = '#cfd3bf';
  ctx.fillRect(0, 0, 256, 128);
  for (let y = 0; y < 128; y += 2) {
    const v = 150 + Math.random() * 80;
    ctx.fillStyle = `rgba(${v}, ${v + 4}, ${v - 22}, 0.85)`;
    ctx.fillRect(0, y, 256, 1);
    if (Math.random() < 0.3) {
      ctx.fillStyle = 'rgba(58, 74, 56, 0.5)';
      ctx.fillRect(Math.random() * 200, y, 30 + Math.random() * 60, 1);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function feltTexture(): THREE.CanvasTexture {
  const [c, ctx] = canvas(512, 512);
  ctx.fillStyle = '#15277f';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 26000; i++) {
    const a = Math.random() * Math.PI;
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const light = Math.random() > 0.5;
    ctx.strokeStyle = light ? 'rgba(98, 124, 222, 0.13)' : 'rgba(3, 7, 40, 0.18)';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * 6, y + Math.sin(a) * 6);
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
