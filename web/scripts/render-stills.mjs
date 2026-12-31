// Renders static fallbacks of the landing scene. Requires the dev server.

import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const url = process.argv[2] ?? 'http://localhost:5183';
const STILLS = [
  ['table-wide', 'wide', 2880, 1200, 0],
  ['table-tall', 'tall', 1500, 1950, 0],
  ['shadow', 'wide', 1500, 1125, 1.0],
  ['typing', 'wide', 1500, 1125, 1.72],
  ['small', 'wide', 1500, 1125, 3.9, { swap: 1, face: [8, 8, 0] }],
];
const browser = await puppeteer.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('ERROR', e.message));
await page.goto(`${url}/table/tall-small/glow.webp`);
for (const [name, view, w, h, p, patch] of STILLS) {
  const data = await page.evaluate(
    async (origin, view, w, h, p, patch) => {
      const [{ Table }, { roomAt }, { default: shots }] = await Promise.all([
        import(`${origin}/src/light/table.ts`),
        import(`${origin}/src/light/film.ts`),
        import(`${origin}/src/light/shots.json?import`),
      ]);
      const canvas = document.createElement('canvas');
      canvas.style.cssText = `position:fixed;left:0;top:0;width:${w}px;height:${h}px`;
      document.body.append(canvas);
      const table = new Table(canvas);
      await table.load((layer) => `${origin}/table/${view}/${layer}.webp`, shots[view], {
        address: `${origin}/table/faces.webp`,
        count: 9,
      });
      roomAt(p, table.room);
      Object.assign(table.room, patch ?? {});
      table.draw();
      const out = canvas.toDataURL('image/webp', 0.86);
      table.dispose();
      canvas.remove();
      return out;
    },
    url,
    view,
    w,
    h,
    p,
    patch,
  );
  fs.writeFileSync(`public/pictures/${name}.webp`, Buffer.from(data.split(',')[1], 'base64'));
  console.log(name, Math.round((data.length * 0.75) / 1024), 'KB');
}
await browser.close();
