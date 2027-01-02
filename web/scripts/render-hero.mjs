// Renders the first screen of the simple landing page from the live 3D scene, once per PIN.

import puppeteer from 'puppeteer-core';
const [, , url] = process.argv;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
});
for (const [name, width, height, deviceScaleFactor] of [
  ['wide', 1600, 900, 1.5],
  ['tall', 390, 844, 2.6],
]) {
  const page = await browser.newPage();
  await page.setViewport({ width, height, deviceScaleFactor });
  await page.goto(`${url}/?look=vault`, { waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.dataset.ready === 'yes', {
    timeout: 30000,
  });
  await page.addStyleTag({
    content: '.site-top, .says, .load, .hint-down { visibility: hidden !important }',
  });
  const play = (i) =>
    page.evaluate((i) => document.querySelectorAll('.pin-play button')[i].click(), i);
  await play(0);
  await wait(3800);
  await page.screenshot({
    path: `public/pictures/hero-real-${name}.webp`,
    type: 'webp',
    quality: 80,
  });
  await play(1);
  await wait(2200);
  await page.screenshot({
    path: `public/pictures/hero-fake-${name}.webp`,
    type: 'webp',
    quality: 80,
  });
  await page.close();
}
await browser.close();
