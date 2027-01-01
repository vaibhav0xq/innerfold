// Captures wallet screenshots for the website.

import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const url = process.argv[2],
  dir = 'public/looks',
  wait = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(dir, { recursive: true });
const browser = await puppeteer.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
});
const ready = (page) =>
  page.waitForFunction(() => document.documentElement.dataset.ready === 'yes', { timeout: 25000 });

const wall = async () => {
  const page = await browser.newPage();
  await page.evaluateOnNewDocument(() =>
    addEventListener('DOMContentLoaded', () =>
      document.head.insertAdjacentHTML(
        'beforeend',
        '<style>.demo-bar{display:none!important}</style>',
      ),
    ),
  );
  await page.setViewport({ width: 1920, height: 1200 });
  await page.goto(`${url}/wallet?look=vault&inspect`, { waitUntil: 'domcontentloaded' });
  await ready(page);
  await page.addStyleTag({
    content: '#root > *:not(canvas) { display: none !important } html { overflow: hidden }',
  });
  await page.evaluate(() => window.__vault.inset(0, 0));
  await wait(1500);
  await page.screenshot({ path: `${dir}/wall.webp`, type: 'webp', quality: 68 });
  await page.setViewport({ width: 1200, height: 900 });
  for (const [name, pin, money] of [
    ['box-yours', '258013', 184300],
    ['box-thieves', '111111', 48],
    ['box-empty', '640275', 0],
  ]) {
    await page.evaluate(
      (pin, money) => {
        const v = window.__vault;
        v.type('');
        v.inset(0, 0);
        v.jump(pin, money);
      },
      pin,
      money,
    );
    await wait(1100);
    await page.screenshot({ path: `${dir}/${name}.webp`, type: 'webp', quality: 80 });
  }
  await page.close();
};
const wallet = async (look, name, ms) => {
  const page = await browser.newPage();
  await page.evaluateOnNewDocument(() =>
    addEventListener('DOMContentLoaded', () =>
      document.head.insertAdjacentHTML(
        'beforeend',
        '<style>.demo-bar{display:none!important}</style>',
      ),
    ),
  );
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
  await page.setViewport({ width: 1200, height: 750 });
  await page.goto(`${url}/try?look=${look}`, { waitUntil: 'domcontentloaded' });
  if (look === 'vault') await ready(page);
  await wait(900);
  await page.evaluate(() =>
    [...document.querySelectorAll('button')]
      .find((b) => b.textContent.trim() === 'Unlock in 3D vault')
      ?.click(),
  );
  await wait(900);
  for (const c of '258013') {
    await page.keyboard.press(c);
    await wait(70);
  }
  await page.waitForSelector('.sum', { timeout: 9000 });
  await wait(ms);
  await page.screenshot({ path: `${dir}/${name}.webp`, type: 'webp', quality: 82 });
  await page.close();
};
const app = async (name, pin, w, h, file) => {
  const page = await browser.newPage();
  await page.evaluateOnNewDocument(() =>
    addEventListener('DOMContentLoaded', () =>
      document.head.insertAdjacentHTML(
        'beforeend',
        '<style>.demo-bar{display:none!important}</style>',
      ),
    ),
  );
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
  await page.setViewport({
    width: w,
    height: h,
    deviceScaleFactor: 2,
    isMobile: w < 700,
    hasTouch: w < 700,
  });
  await page.goto(`${url}/try?look=simple`, { waitUntil: 'load' });
  await page.waitForSelector('.unlock .keys');
  await wait(600);
  for (const c of pin) {
    await page.keyboard.press(c);
    await wait(70);
  }
  await page.waitForSelector('.plot', { timeout: 9000 });
  await wait(700);
  await page.screenshot({ path: `public/pictures/${file}.webp`, type: 'webp', quality: 84 });
  await page.close();
};
if (!process.argv.includes('app')) await wall();
await Promise.all(
  [
    ['real', '258013'],
    ['fake', '111111'],
  ].flatMap(([n, p]) => [app(n, p, 1440, 900, `app-${n}`), app(n, p, 390, 780, `app-${n}-phone`)]),
);
await Promise.all([wallet('vault', 'wallet-3d', 4200), wallet('simple', 'wallet-simple', 500)]);
for (const f of fs.readdirSync(dir))
  console.log(f, `${(fs.statSync(`${dir}/${f}`).size / 1024).toFixed(0)} KB`);
await browser.close();
