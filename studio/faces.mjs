// Packs phone screens into a texture atlas.

import sharp from 'sharp';
const names = ['real', 'pin0', 'pin1', 'pin2', 'pin3', 'pin4', 'pin5', 'pin6', 'fake'];
const site = new URL('../web/public/table/', import.meta.url).pathname.slice(1);
for (const [suffix, w, h] of [
  ['', 780, 1688],
  ['-small', 390, 844],
]) {
  const tiles = await Promise.all(
    names.map((n) => sharp(`public/faces/${n}.png`).resize(w, h).removeAlpha().toBuffer()),
  );
  await sharp({ create: { width: w * names.length, height: h, channels: 3, background: '#fff' } })
    .composite(tiles.map((input, i) => ({ input, left: i * w, top: 0 })))
    .webp({ quality: 90, effort: 5 })
    .toFile(`${site}faces${suffix}.webp`);
}
