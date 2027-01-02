// Captures phone screens for the renders in studio/.

import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const [, , url] = process.argv,
  dir = '../studio/public/faces',
  wait = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(dir, { recursive: true });
const browser = await puppeteer.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
});
const phone = async (path) => {
  const context = await browser.createBrowserContext(),
    page = await context.newPage();
  await page.evaluateOnNewDocument(() =>
    addEventListener('DOMContentLoaded', () =>
      document.head.insertAdjacentHTML(
        'beforeend',
        '<style>.demo-bar{display:none!important}</style>',
      ),
    ),
  );
  page.on('pageerror', (e) => console.log('ERROR', e.message));
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  await page.goto(url + path, { waitUntil: 'load' });
  return page;
};
const clock = (page, colour = '#0d0e12') =>
  page.evaluate((colour) => {
    const s = document.createElement('style');
    s.textContent = `html { scrollbar-width: none } .site-top.wallet-top { top: 0; padding-top: 58px } #clock { position: fixed; z-index: 99; inset: 0 0 auto; display: flex; justify-content: space-between; padding: 19px 34px 0; font-size: 16px; font-weight: 600; color: ${colour} } .try-pins, .pop { display: none !important } .shell .top { height: 96px; padding-top: 34px } .shell .top nav { padding-bottom: 22px }`;
    document.head.append(s);
    const c = document.createElement('div');
    c.id = 'clock';
    c.innerHTML = '<span>9:41</span><span>5G</span>';
    document.body.append(c);
  }, colour);
const shot = async (page, name) => {
  await page.screenshot({ path: `${dir}/${name}.png` });
  console.log(name);
};
const type = async (page, s) => {
  for (const c of s) {
    await page.keyboard.press(c);
    await wait(50);
  }
};
const sum = (page, want) =>
  page.waitForFunction(
    (w) => document.querySelector('.sum')?.innerText === w,
    { timeout: 12000 },
    want,
  );
const tap = async (page, t) => {
  const h = await page.waitForFunction(
    (t) =>
      [...document.querySelectorAll('button')].find(
        (x) => x.textContent.trim().startsWith(t) && !x.disabled && x.getClientRects().length,
      ),
    { timeout: 8000 },
    t,
  );
  await h.evaluate((e) => e.click());
};

const simple = async () => {
  const p = await phone('/try?look=simple');
  await p.waitForSelector('.keypad');
  await clock(p);
  await wait(300);
  await shot(p, 'pin0');
  // Places of the keys and dots on the screen, used to type on the phone in the 3D scene.
  const places = await p.evaluate(() => {
    const box = (e) => {
      const r = e.getBoundingClientRect();
      return [r.x, r.y, r.width, r.height].map((n) => Math.round(n * 10) / 10);
    };
    return {
      keys: Object.fromEntries(
        [...document.querySelectorAll('.keypad button')].map((b) => [
          b.textContent.trim() || b.getAttribute('aria-label'),
          box(b),
        ]),
      ),
      dots: box(document.querySelector('.unlock .dots')),
    };
  });
  fs.writeFileSync('src/journey/keys.json', JSON.stringify(places, null, 2) + '\n');
  for (let i = 1; i <= 5; i++) {
    await p.keyboard.press('1');
    await wait(80);
    await shot(p, `pin${i}`);
  }
  await p.evaluate(() =>
    document.querySelector('.unlock .dots i:last-child').setAttribute('data-on', 'true'),
  );
  await shot(p, 'pin6');
  await p.evaluate(() => {
    document.querySelector('main').innerHTML =
      `<div style="flex:1;padding-top:26px"><h1>Scan your fingerprint</h1><svg width="168" height="194" viewBox="0 0 260 300" fill="none" stroke="#1b2c98" stroke-width="8" stroke-linecap="round" style="display:block;margin:92px auto 40px"><path d="M130 292c0-42 6-68 6-108a6 6 0 00-12 0c0 38-5 62-14 92"/><path d="M160 288c5-34 8-66 8-104a38 38 0 00-76 0c0 34-5 56-15 80"/><path d="M192 272c5-28 8-56 8-88a70 70 0 00-140 0c0 24-3 42-10 60"/><path d="M224 246c5-20 8-40 8-62a102 102 0 00-170-76"/><path d="M42 132a102 102 0 00-14 52c0 14-1 24-4 34"/><path d="M46 74a134 134 0 01168-2"/></svg><p style="text-align:center;font-size:20px">No seed phrase needed</p></div>`;
  });
  await shot(p, 'finger');
  await p.close();
};
const money = async (pin, want, name) => {
  const p = await phone('/try?look=simple');
  await p.waitForSelector('.keypad');
  await wait(300);
  await type(p, pin);
  await sum(p, want);
  await clock(p);
  await wait(1500);
  await shot(p, name);
  await p.close();
};
const deep = async () => {
  const p = await phone('/try?look=vault&inspect');
  await p.waitForFunction(() => document.documentElement.dataset.ready === 'yes', {
    timeout: 25000,
  });
  await wait(700);
  await tap(p, 'Unlock in 3D');
  await wait(1100);
  await type(p, '258013');
  await sum(p, '$184,300');
  await clock(p, '#fff');
  await wait(4200);
  await shot(p, 'deep');
  await p.close();
};
const red = async () => {
  const p = await phone('/try?look=simple');
  await p.waitForSelector('.keypad');
  await wait(300);
  await type(p, '258013');
  await sum(p, '$184,300');
  await tap(p, 'Settings');
  await tap(p, 'Silent alarm');
  await tap(p, 'Create new link');
  const link = await p.waitForSelector('.link').then((h) => h.evaluate((e) => e.textContent));
  await tap(p, 'Lock');
  await p.waitForSelector('.keypad');
  await wait(300);
  await type(p, '111111');
  await sum(p, '$48');
  await p.goto(`http://${link}`, { waitUntil: 'load' });
  await p.waitForSelector('.watch[data-red="true"]', { timeout: 9000 });
  await clock(p, '#fff');
  await p.addStyleTag({
    content:
      '.watch { background: #a80700 !important; padding-top: 80px !important; align-content: start !important } .watch small { display: none }',
  });
  await wait(400);
  await shot(p, 'red');
  await p.close();
};
await Promise.all(
  [
    simple(),
    money('258013', '$184,300', 'real'),
    money('111111', '$48', 'fake'),
    money('640275', 'Empty', 'empty'),
    deep(),
    red(),
  ].map((x) => x.catch((e) => console.log('FAILED', e.message.split('\n')[0]))),
);
await browser.close();
