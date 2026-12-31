// Renders banknote textures.

import fs from 'node:fs';
import { createRequire } from 'node:module';
import sharp from 'sharp';
const puppeteer = createRequire(new URL('../web/package.json', import.meta.url))('puppeteer-core');
const browser = await puppeteer.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage();
await page.goto('http://localhost:5190/prints.html', { waitUntil: 'load' });
await page.waitForFunction('window.prints', { timeout: 20000 });
const out = new URL('../web/public/prints/', import.meta.url).pathname.slice(1);
fs.mkdirSync(out, { recursive: true });
for (const [name, w] of [
  ['note-100', 1200],
  ['note-20', 1200],
  ['strap', 210],
]) {
  const data = await page.evaluate((n) => window.prints[n].toDataURL('image/png'), name);
  await sharp(Buffer.from(data.split(',')[1], 'base64'))
    .resize(w)
    .webp({ quality: 86, effort: 5 })
    .toFile(`${out}${name}.webp`);
}
await browser.close();
