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

const type = (size, weight = 600, width = 100) => ({ size, weight, width });
export function setType(ctx, size, { weight = 600, width = 100, spacing = 0 } = {}) {
  ctx.font = `${weight} ${size}px "Special Gothic Variable"`;
  ctx.fontStretch = width <= 80 ? 'condensed' : width <= 90 ? 'semi-condensed' : 'normal';
  ctx.letterSpacing = `${spacing}px`;
}

export const GREEN = {
  paper: ['#dfe3cd', '#e8e6d0', '#d6ddc8'],
  wash: 'rgba(86, 128, 96, 0.5)',
  ink: '#1e4433',
  second: 'rgba(58, 104, 78, 0.6)',
};

export function note(value, words, tint) {
  const W = 2340;
  const H = 990;
  const [c, ctx] = canvas(W, H);
  const { paper, wash, ink, second } = tint;
  const g = ctx.createLinearGradient(0, 0, W, H * 0.4);
  g.addColorStop(0, paper[0]);
  g.addColorStop(0.45, paper[1]);
  g.addColorStop(1, paper[2]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const next = random(41);
  for (let i = 0; i < 260; i++) {
    ctx.strokeStyle = next() > 0.5 ? 'rgba(170, 70, 60, 0.35)' : 'rgba(60, 80, 140, 0.35)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    const x = next() * W;
    const y = next() * H;
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(
      x + next() * 16 - 8,
      y + next() * 16 - 8,
      x + next() * 26 - 13,
      y + next() * 26 - 13,
    );
    ctx.stroke();
  }
  const M = 62;
  ctx.save();
  ctx.beginPath();
  ctx.rect(M, M, W - M * 2, H - M * 2);
  ctx.clip();
  ctx.lineWidth = 1.7;
  ctx.strokeStyle = wash;
  for (let i = -20; i < 130; i++) {
    ctx.beginPath();
    for (let x = 0; x <= W; x += 9)
      ctx[x ? 'lineTo' : 'moveTo'](
        x,
        i * 9 + Math.sin(x / 118 + i * 0.17) * 26 + Math.sin(x / 47 - i * 0.09) * 9,
      );
    ctx.stroke();
  }
  ctx.strokeStyle = second;
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 64; i++) {
    ctx.beginPath();
    for (let x = 0; x <= W; x += 9)
      ctx[x ? 'lineTo' : 'moveTo'](
        x,
        H / 2 +
          Math.sin((x / W) * Math.PI * 6 + i * 0.098) *
            (H * 0.36 - i * 2.2) *
            Math.cos((x / W) * Math.PI * 2 + i * 0.03),
      );
    ctx.stroke();
  }
  ctx.restore();
  const rose = (cx, cy, R, k, k2, wobble, rings, color, width) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    for (let j = 0; j < rings; j++) {
      const f = j / rings;
      ctx.beginPath();
      for (let i = 0; i <= 900; i++) {
        const a = (i / 900) * Math.PI * 2;
        const r =
          R * (0.42 + 0.58 * f) +
          Math.sin(a * k + f * Math.PI * 4) * wobble * (0.35 + f * 0.65) +
          Math.sin(a * k2 - f * Math.PI * 7) * wobble * 0.4;
        ctx[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      }
      ctx.stroke();
    }
  };
  const braid = (x0, y0, x1, y1, amp, waves, lines) => {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const ux = (x1 - x0) / len;
    const uy = (y1 - y0) / len;
    for (let j = 0; j < lines; j++) {
      ctx.beginPath();
      for (let s = 0; s <= len; s += 5) {
        const v = Math.sin((s / len) * Math.PI * 2 * waves + (j / lines) * Math.PI * 2) * amp;
        ctx[s ? 'lineTo' : 'moveTo'](x0 + ux * s - uy * v, y0 + uy * s + ux * v);
      }
      ctx.stroke();
    }
  };
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2;
  const B = M + 30;
  braid(B, B, W - B, B, 24, 46, 9);
  braid(B, H - B, W - B, H - B, 24, 46, 9);
  braid(B, B, B, H - B, 24, 18, 9);
  braid(W - B, B, W - B, H - B, 24, 18, 9);
  ctx.lineWidth = 5;
  ctx.strokeRect(M, M, W - M * 2, H - M * 2);
  ctx.strokeRect(B + 30, B + 30, W - B * 2 - 60, H - B * 2 - 60);
  const cx = W * 0.5;
  const cy = H * 0.5;
  ctx.fillStyle = paper[1];
  ctx.beginPath();
  ctx.ellipse(cx, cy, 316, 316, 0, 0, 7);
  ctx.fill();
  rose(cx, cy, 296, 24, 9, 20, 34, ink, 1.9);
  ctx.fillStyle = paper[1];
  ctx.beginPath();
  ctx.arc(cx, cy, 128, 0, 7);
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = ink;
  ctx.stroke();
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.arc(cx, cy - 26, 30, 0, 7);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx - 13, cy - 14);
  ctx.lineTo(cx + 13, cy - 14);
  ctx.lineTo(cx + 27, cy + 66);
  ctx.lineTo(cx - 27, cy + 66);
  ctx.fill();
  for (const x of [W * 0.2, W * 0.8]) {
    ctx.fillStyle = paper[1];
    ctx.beginPath();
    ctx.ellipse(x, cy, 262, 214, 0, 0, 7);
    ctx.fill();
    ctx.save();
    ctx.translate(x, cy);
    ctx.scale(1, 0.82);
    rose(0, 0, 248, 16, 32, 15, 24, second, 1.8);
    ctx.restore();
    setType(ctx, 270, { weight: 700, width: 80, spacing: -4 });
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = paper[1];
    ctx.lineWidth = 34;
    ctx.strokeText(value, x, cy + 14);
    ctx.fillStyle = ink;
    ctx.fillText(value, x, cy + 14);
  }
  setType(ctx, 38, { weight: 600, spacing: 9 });
  ctx.fillStyle = ink;
  ctx.fillText('INNERFOLD', cx, B + 76);
  ctx.fillText(words, cx, H - B - 70);
  setType(ctx, 44, { weight: 500, spacing: 5 });
  ctx.fillStyle = '#8c2f24';
  ctx.fillText('N 258 013 A', W * 0.2, H - B - 78);
  ctx.fillText('N 258 013 A', W * 0.8, B + 84);
  return c;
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

export function strap(text) {
  const [c, ctx] = canvas(420, 900);
  ctx.fillStyle = '#d9a63c';
  ctx.fillRect(0, 0, 420, 900);
  const next = random(9);
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = next() > 0.5 ? 'rgba(255, 236, 180, 0.12)' : 'rgba(90, 50, 0, 0.10)';
    ctx.fillRect(next() * 420, next() * 900, 1 + next() * 2, 6 + next() * 22);
  }
  ctx.save();
  ctx.translate(210, 450);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#3a2408';
  setType(ctx, 128, { weight: 700, width: 80, spacing: 2 });
  ctx.fillText(text, 0, 6);
  ctx.fillRect(-450, -164, 900, 5);
  ctx.fillRect(-450, 158, 900, 5);
  ctx.restore();
  return c;
}
