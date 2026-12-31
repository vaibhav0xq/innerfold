// Text contrast in light and dark mode.

import puppeteer from 'puppeteer-core';
const [, , url, out] = process.argv,
  wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0,
  words = 0;
const browser = await puppeteer.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
});
const walk = async (scheme, look) => {
  const context = await browser.createBrowserContext(),
    p = await context.newPage();
  await p.setViewport({ width: 1440, height: 900 });
  await p.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: scheme }]);
  const tap = async (t) => {
    const ok = await p.evaluate((t) => {
      const e = [...document.querySelectorAll('button')].find(
        (x) =>
          x.textContent.trim().startsWith(t) &&
          x.getClientRects().length &&
          !x.closest('[inert]') &&
          !x.disabled,
      );
      e?.click();
      return Boolean(e);
    }, t);
    if (!ok) {
      bad++;
      console.log(`${scheme}: no button ${t}`);
    }
    await wait(450);
  };
  const read = async (name) => {
    const r = await p.evaluate(() => {
      const rgb = (c) => {
        const m = c.match(/[\d.]+/g).map(Number);
        return [m[0], m[1], m[2], m[3] ?? 1];
      };
      const lum = (c) => {
        const [r, g, b] = c.map((v) => {
          v /= 255;
          return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const over = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3]));
      const low = [];
      let n = 0;
      for (const e of document.querySelectorAll('body *')) {
        if (
          !e.getClientRects().length ||
          e.closest('[inert],[aria-hidden="true"],:disabled,.signs,svg')
        )
          continue;
        if (![...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim())) continue;
        const layers = [];
        let up = e,
          solid = null;
        while (up && !solid) {
          const c = rgb(getComputedStyle(up).backgroundColor);
          if (c[3] === 1) solid = c;
          else if (c[3] > 0) layers.push(c);
          up = up.parentElement;
        }
        let bg = solid ?? [255, 255, 255];
        for (const l of layers.reverse()) bg = over(l, bg);
        const [a, b] = [lum(over(rgb(getComputedStyle(e).color), bg)), lum(bg)].sort(
            (x, y) => y - x,
          ),
          k = (a + 0.05) / (b + 0.05),
          size = parseFloat(getComputedStyle(e).fontSize);
        n++;
        if (k < (size >= 24 ? 3 : 4.5))
          low.push(`${k.toFixed(1)} "${e.textContent.trim().slice(0, 30)}"`);
      }
      return { low, n };
    });
    words += r.n;
    for (const x of r.low) {
      bad++;
      console.log(`${scheme} ${look} ${name}: ${x}`);
    }
    if (out)
      await p.screenshot({
        path: `${out}/${scheme}-${look}-${name}.jpg`,
        type: 'jpeg',
        quality: 84,
      });
  };
  await p.goto(`${url}/wallet?look=${look}`, { waitUntil: 'load' });
  await wait(600);
  if (look === 'vault')
    await p.waitForFunction(() => document.documentElement.dataset.ready === 'yes', {
      timeout: 25000,
    });
  await read('sign in');
  await p.goto(`${url}/try?look=${look}`, { waitUntil: 'load' });
  if (look === 'vault')
    await p.waitForFunction(() => document.documentElement.dataset.ready === 'yes', {
      timeout: 25000,
    });
  await wait(900);
  await read('locked');
  if (look === 'vault') {
    await tap('Unlock in 3D');
    await wait(1300);
  }
  for (const c of '258013') {
    await p.keyboard.press(c);
    await wait(60);
  }
  await wait(look === 'vault' ? 4300 : 1300);
  await read('home');
  for (const t of ['Activity', 'Proof of funds', 'Settings', 'Home']) {
    await tap(t);
    if (t !== 'Home') await read(t.split(' ')[0].toLowerCase());
    if (t === 'Settings')
      for (const u of ['Appearance', 'Account']) {
        await tap(u);
        await read(u.toLowerCase());
      }
  }
  await tap('Send');
  await read('send');
  await tap('Home');
  await tap('Receive');
  await read('receive');
  await context.close();
};
await Promise.all(
  [walk('light', 'simple'), walk('dark', 'simple'), walk('dark', 'vault')].map((x) =>
    x.catch((e) => {
      bad++;
      console.log('FAIL', e.message.split('\n')[0]);
    }),
  ),
);
console.log(bad ? `${bad} to fix` : `all ${words} texts are readable`);
await browser.close();
process.exit(bad ? 1 : 0);
