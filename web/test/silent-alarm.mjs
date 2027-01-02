// Silent alarm in both wallet styles.

import puppeteer from 'puppeteer-core';
const [, , url, shots] = process.argv,
  wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0,
  good = 0;
const journey = async (look) => {
  const ok = (n, p, got = '') => {
    if (p) good++;
    else bad++;
    console.log(`${p ? 'ok  ' : 'FAIL'} ${look}: ${n}${p ? '' : `  (got: ${got})`}`);
  };
  const browser = await puppeteer.launch({
      channel: 'chrome',
      headless: true,
      args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
    }),
    page = await browser.newPage(),
    errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(`${url}/try?look=${look}`, { waitUntil: 'domcontentloaded' });
  if (look === 'vault')
    await page.waitForFunction(() => document.documentElement.dataset.ready === 'yes', {
      timeout: 20000,
    });
  await wait(700);
  const all = () => page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ')),
    sum = () => page.evaluate(() => document.querySelector('.sum')?.innerText ?? ''),
    has = (t, ms = 9000) =>
      page
        .waitForFunction(
          (t) => document.body.innerText.replace(/\s+/g, ' ').includes(t),
          { timeout: ms },
          t,
        )
        .then(
          () => true,
          () => false,
        );
  const tap = async (t) => {
      const h = await page.waitForFunction(
        (t) =>
          [...document.querySelectorAll('button')].find(
            (x) =>
              x.textContent.trim().startsWith(t) &&
              !x.disabled &&
              !x.closest('[inert]') &&
              x.getClientRects().length,
          ),
        { timeout: 8000 },
        t,
      );
      await h.evaluate((e) => e.click());
    },
    type = async (s) => {
      for (const c of s) {
        await page.keyboard.press(c);
        await wait(60);
      }
    },
    picture = async (n) => {
      if (shots)
        await page.screenshot({
          path: `${shots}/alarm-${look}-${n}.jpg`,
          type: 'jpeg',
          quality: 80,
        });
    };
  const enter = async (pin, want) => {
      await type(pin);
      const there = await page
        .waitForFunction(
          (w) => document.querySelector('.sum')?.innerText === w,
          { timeout: 12000 },
          want,
        )
        .then(
          () => true,
          () => false,
        );
      await wait(look === 'vault' ? 900 : 200);
      return there;
    },
    shut = async () => {
      await tap('Lock');
      if (look === 'vault') await tap('Unlock in 3D');
      await has('Wallet locked');
      await wait(look === 'vault' ? 1500 : 250);
    };
  if (look === 'vault') await tap('Unlock in 3D');
  await has('Wallet locked');
  await wait(look === 'vault' ? 1500 : 250);
  ok('real PIN shows the money', await enter('258013', '$184,300'), await sum());
  await tap('Settings');
  await tap('Silent alarm');
  ok('alarm can be turned on', await has('Create new link'), await all());
  await shut();
  ok('fake PIN shows $48', await enter('111111', '$48'), await sum());
  await shut();
  ok('real box now looks empty', await enter('258013', 'Empty'), await sum());
  ok(
    'it says why and shows the way back',
    (await has('your real account appears empty for 24 hours', 2500)) &&
      (await all()).includes('Skip 24 hours'),
    await all(),
  );
  await wait(look === 'vault' ? 2800 : 300);
  await picture('empty');
  await tap('Enter another PIN');
  await has('Wallet locked');
  await wait(look === 'vault' ? 1500 : 250);
  ok('a wrong PIN is empty too', await enter('424242', 'Empty'), await sum());
  ok('and says nothing about an alarm', !(await all()).includes('24 hours'), await all());
  await tap('Enter another PIN');
  await has('Wallet locked');
  await wait(look === 'vault' ? 1500 : 250);
  await enter('258013', 'Empty');
  await tap('Skip 24 hours');
  ok(
    'a day later the money is back',
    await page
      .waitForFunction(() => document.querySelector('.sum')?.innerText === '$184,300', {
        timeout: 9000,
      })
      .then(
        () => true,
        () => false,
      ),
    await sum(),
  );
  ok(
    'and it tells you the fake PIN was used',
    await has('This account was hidden for 24 hours', 2000),
    await all(),
  );
  await wait(1800);
  await picture('back');
  ok('no errors', !errors.length, errors.join(' | '));
  await browser.close();
};
await Promise.all(
  (process.argv[4] ?? 'vault,simple').split(',').map((l) =>
    journey(l).catch((e) => {
      bad++;
      console.log(`FAIL ${l}: ${e.message.split('\n')[0]}`);
    }),
  ),
);
console.log(bad ? `${bad} problems` : `all ${good} good`);
process.exit(bad ? 1 : 0);
