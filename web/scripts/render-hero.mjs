// Renders the first screen of the simple landing page from the live 3D scene, once per ending.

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
  await page.goto(`${url}/?look=vault&inspect`, { waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.dataset.ready === 'yes', {
    timeout: 30000,
  });
  await page.addStyleTag({
    content: '.site-top, .says, .load, .hint-down, .robber-says { visibility: hidden !important }',
  });
  const shot = (scene) =>
    page.screenshot({
      path: `public/pictures/${scene}-${name}.webp`,
      type: 'webp',
      quality: 80,
    });
  // Stops the page from directing the scene, then directs it from here.
  const direct = (act, typed = '') =>
    page.evaluate(
      (act, typed) => {
        const j = window.__journey;
        j.say ??= j.direct.bind(j);
        j.direct = () => {};
        j.say(act, typed, null);
      },
      act,
      typed,
    );
  await direct('calm');
  await wait(4200);
  await shot('hero-calm');
  for (const [act, typed] of [['ask'], ['fake'], ['real'], ['empty', '640275']]) {
    await direct(act, typed);
    await wait(2600);
    await shot(`hero-${act}`);
  }
  // A hand alone, closing in on the phone.
  await direct('ask');
  await page.evaluate((tall) => {
    const j = window.__journey;
    Object.defineProperty(j, 'hold', { get: () => 0, set() {} });
    j.robber = () => ({
      x: 90,
      y: 0,
      size: 1,
      ax: tall ? -3.6 : -4.3,
      ay: tall ? 3.9 : 3.3,
      reach: tall ? 4.8 : 4.9,
      angle: tall ? -0.95 : -0.75,
      solid: 1,
      gap: 0.86,
      dim: 0.86,
    });
    j.trays.forEach((t) => t.scale.setScalar(0.0001));
  }, name === 'tall');
  await wait(2600);
  await shot('hand');
  await page.close();
}
// The three pictures of the story.
const page = await browser.newPage();
await page.setViewport({ width: 1000, height: 750, deviceScaleFactor: 1.5 });
await page.goto(`${url}/?look=vault&inspect`, { waitUntil: 'load' });
await page.waitForFunction(() => document.documentElement.dataset.ready === 'yes', {
  timeout: 30000,
});
await page.addStyleTag({
  content: '.site-top, .says, .load, .hint-down { visibility: hidden !important }',
});
for (const [name, p] of [
  ['shadow', 1.2],
  ['typing', 2.35],
  ['small', 2.8],
]) {
  await page.evaluate((p) => scrollTo({ top: p * innerHeight, behavior: 'instant' }), p);
  await wait(2200);
  await page.screenshot({ path: `public/pictures/${name}.webp`, type: 'webp', quality: 80 });
}
await browser.close();
