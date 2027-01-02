// Renders the three story pictures of the simple landing page from the 3D scene.

import puppeteer from 'puppeteer-core';
const [, , url] = process.argv;
const browser = await puppeteer.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1000, height: 750, deviceScaleFactor: 1.5 });
await page.goto(`${url}/?look=vault`, { waitUntil: 'load' });
await page.waitForFunction(() => document.documentElement.dataset.ready === 'yes', {
  timeout: 30000,
});
await page.addStyleTag({
  content: '.site-top, .says, .load, .hint-down { visibility: hidden !important }',
});
for (const [name, p] of [
  ['near', 1.2],
  ['typing', 2.35],
  ['small', 2.8],
]) {
  await page.evaluate((p) => scrollTo({ top: p * innerHeight, behavior: 'instant' }), p);
  await new Promise((r) => setTimeout(r, 2200));
  await page.screenshot({ path: `public/pictures/${name}.webp`, type: 'webp', quality: 80 });
}
await browser.close();
