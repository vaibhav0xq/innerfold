// Renders the website images. Requires the dev server.
// Usage: node develop.mjs <samples> <wide|tall|night|more|looks|phone>...

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import sharp from 'sharp';

const [, , spp, ...parts] = process.argv;
const site = new URL('../web/public/', import.meta.url).pathname.slice(1);
const raw = 'raw';
const look = `spp=${spp}&tone=aces&ev=0.8`;
const LIGHT = { fill: 1, sun: 3.2, glow: 9 };

const PHOTOS = {
  night: [
    ['night-wide', 2400, 1350, 'scene=night&red=0&ev=1.2'],
    ['night-red-wide', 2400, 1350, 'scene=night&ev=1.2'],
    ['night-tall', 1100, 1900, 'scene=night&red=0&ev=1.2'],
    ['night-red-tall', 1100, 1900, 'scene=night&ev=1.2'],
  ],
  more: [
    ['letter', 1400, 1750, 'scene=letter'],
    ['envelopes', 1900, 1400, 'scene=envelopes'],
    ['tags', 1600, 1450, 'scene=tags'],
    ['words', 1400, 1600, 'scene=words'],
    ['parcel', 1500, 2060, 'scene=parcel'],
  ],
  looks: [
    ['looks-wide', 2400, 1350, 'scene=looks'],
    ['looks-tall', 1100, 1900, 'scene=looks'],
  ],
  phone: [['phone', 800, 1660, 'scene=phone']],
};
const VIEWS = {
  wide: { w: 3456, h: 1440, small: 900 / 1440 },
  tall: { w: 2000, h: 2600, small: 0.54 },
};

const shoot = (list) =>
  execFileSync('node', ['shoot.mjs', raw, ...list], {
    stdio: ['ignore', 'inherit', 'inherit'],
    env: { ...process.env, WAIT: '240000' },
  });
fs.mkdirSync(raw, { recursive: true });
fs.mkdirSync(`${site}pictures`, { recursive: true });

for (const word of parts) {
  const [part, one] = word.split('/');
  if (PHOTOS[part]) {
    if (one) PHOTOS[part] = PHOTOS[part].filter(([name]) => name === one);
    shoot(PHOTOS[part].map(([name, w, h, q]) => `${name}?w=${w}&h=${h}&${look}&${q}`));
    await Promise.all(
      PHOTOS[part].map(([name]) =>
        sharp(`${raw}/${name}.png`)
          .webp({ quality: 82, effort: 5, alphaQuality: 100 })
          .toFile(`${site}pictures/${name}.webp`),
      ),
    );
    continue;
  }
  const { w, h, small } = VIEWS[part];
  const base = `scene=hero&view=${part}&w=${w}&h=${h}&spp=${spp}&tone=linear`;
  const layers = [
    ['high1', `layer=height&w=${w * 2}&h=${h * 2}`],
    ['high0', `layer=height&rich=0&w=${w * 2}&h=${h * 2}`],
    ['fill1', `layer=fill&ev=${LIGHT.fill}`],
    ['fill0', `layer=fill&ev=${LIGHT.fill}&rich=0`],
    ['sun1', `layer=sun&ev=${LIGHT.sun}`],
    ['sun0', `layer=sun&ev=${LIGHT.sun}&rich=0`],
    ['glow', `layer=glow&ev=${LIGHT.glow}`],
  ];
  if (!process.env.PACK)
    shoot(
      layers.map(
        ([name, q]) =>
          `${part}-${name}?${q.includes('w=') ? base.replace(/&w=\d+&h=\d+/, '') : base}&${q}`,
      ),
    );

  const [a, b] = await Promise.all(
    ['fill1', 'fill0'].map((l) =>
      sharp(`${raw}/${part}-${l}.png`).removeAlpha().greyscale().raw().toBuffer(),
    ),
  );
  let x0 = w,
    x1 = 0,
    y0 = h,
    y1 = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (Math.abs(a[y * w + x] - b[y * w + x]) > 5) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
  const cut = { left: Math.max(0, x0 - 6), top: Math.max(0, y0 - 6) };
  cut.width = Math.min(w, x1 + 7) - cut.left;
  cut.height = Math.min(h, y1 + 7) - cut.top;

  const tops = await sharp(`${raw}/${part}-high1.png`).removeAlpha().greyscale().raw().toBuffer();
  let [tx0, tx1, ty0, ty1] = [w * 2, 0, h * 2, 0];
  for (let y = 0; y < h * 2; y++)
    for (let x = 0; x < w * 2; x++)
      if (tops[y * w * 2 + x] > 1) {
        tx0 = Math.min(tx0, x);
        tx1 = Math.max(tx1, x);
        ty0 = Math.min(ty0, y);
        ty1 = Math.max(ty1, y);
      }
  const hill = { left: Math.max(0, tx0 - 12), top: Math.max(0, ty0 - 12) };
  hill.width = Math.min(w * 2, tx1 + 13) - hill.left;
  hill.height = Math.min(h * 2, ty1 + 13) - hill.top;

  for (const [suffix, scale] of [
    ['', 1],
    ['-small', small],
  ]) {
    const dir = `${site}table/${part}${suffix}`;
    fs.mkdirSync(dir, { recursive: true });
    await Promise.all(
      layers.map(async ([name]) => {
        const high = name.startsWith('high');
        let p = sharp(`${raw}/${part}-${name}.png`).removeAlpha();
        let [pw, ph] = [w, h];
        if (high) {
          p = p.extract(hill);
          [pw, ph] = [hill.width, hill.height];
        } else if (name.endsWith('0')) {
          p = p.extract(cut);
          [pw, ph] = [cut.width, cut.height];
        }
        const s = name === 'glow' ? scale * 0.5 : scale;
        if (s !== 1)
          p = p.resize(Math.round(pw * s), Math.round(ph * s), {
            kernel: high ? 'nearest' : 'lanczos3',
          });
        await (
          high
            ? p.greyscale().webp({ lossless: true, effort: 6 })
            : p.webp({ quality: name === 'glow' ? 74 : 80, effort: 5 })
        ).toFile(`${dir}/${name}.webp`);
      }),
    );
  }
  const file = new URL('../web/src/light/shots.json', import.meta.url);
  const all = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  const meta = JSON.parse(fs.readFileSync(`${raw}/${part}-high1.json`, 'utf8'));
  all[part] = {
    ...meta,
    tops: [hill.left / w / 2, hill.top / h / 2, hill.width / w / 2, hill.height / h / 2].map(
      (v) => Math.round(v * 1e5) / 1e5,
    ),
    part: [cut.left / w, cut.top / h, cut.width / w, cut.height / h].map(
      (v) => Math.round(v * 1e5) / 1e5,
    ),
    ends: all[part]?.ends ?? (part === 'wide' ? [1.9, -99] : [99, -3.4]),
  };
  fs.writeFileSync(file, `${JSON.stringify(all)}\n`);
  console.log(part, cut);
}
