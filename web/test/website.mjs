// Landing page, navigation, theme and layout.

import puppeteer from 'puppeteer-core';

const url = process.argv[2];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
let good = 0;
const ok = (name, passed, got = '') => {
  if (passed) good++;
  else bad++;
  console.log(
    `${passed ? 'ok  ' : 'FAIL'} ${name}${passed ? '' : `  (got: ${JSON.stringify(got)?.slice(0, 200)})`}`,
  );
};

async function open(path, { phone, calm, width = 390 } = {}) {
  const browser = await puppeteer.launch({
    channel: 'chrome',
    headless: true,
    args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
  });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.setViewport(
    phone ? { width, height: 844, isMobile: true, hasTouch: true } : { width: 1440, height: 900 },
  );
  if (calm) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await page.goto(url + path, { waitUntil: 'load' });
  await wait(500);
  const to = (at, plus = 0) =>
    page.evaluate(
      (at, plus) => {
        const e = typeof at === 'string' ? document.querySelector(at) : null;
        scrollTo({
          top:
            (e ? e.getBoundingClientRect().top + scrollY : at * innerHeight) + plus * innerHeight,
          behavior: 'instant',
        });
      },
      at,
      plus,
    );
  const until = (f, ms, ...a) =>
    page.waitForFunction(f, { timeout: ms }, ...a).then(
      () => true,
      () => false,
    );
  const tap = (text, where = 'body') =>
    page.evaluate(
      (text, where) => {
        const e = [
          ...document.querySelectorAll(`${where} button, ${where} a, ${where} summary`),
        ].find((x) => x.textContent.trim().startsWith(text) && x.getClientRects().length);
        e?.click();
        return Boolean(e);
      },
      text,
      where,
    );
  const near = (id) =>
    until((id) => Math.abs(document.getElementById(id).getBoundingClientRect().top) < 40, 5000, id);
  const html = (k) => page.evaluate((k) => document.documentElement.dataset[k], k);
  const tone = () => page.evaluate(() => document.querySelector('.site-top').dataset.tone);
  const done = async (name) => {
    ok(`${name}: no errors`, !errors.length, errors);
    await browser.close();
  };
  return { page, to, until, tap, near, html, tone, done };
}

const says = (where, text) =>
  [...document.querySelectorAll(`${where} .say[data-on="true"]`)].some((x) =>
    x.textContent.includes(text),
  );

/** The robbery on the first screen, once per ending. */
async function plays(page, until) {
  const title = () => page.evaluate(() => document.querySelector('.ending h2')?.ariaLabel ?? '');
  const again = async () => {
    await page.evaluate(() => document.querySelector('.again').click());
    await until(() => !document.querySelector('.ending h2'), 2000);
  };
  ok(
    'a robber asks for the wallet',
    await until(() => document.querySelector('.robber-says').dataset.on === 'true', 6000),
  );
  for (const [i, want] of [
    [0, 'They leave with $48'],
    [1, 'They get $1,000, not $184,300'],
    [2, 'They see an empty account'],
  ]) {
    await page.evaluate((i) => document.querySelectorAll('.plates button')[i].click(), i);
    await until((w) => document.querySelector('.ending h2')?.ariaLabel === w, 4000, want);
    ok(`PIN ${i + 1} ends with: ${want}`, (await title()) === want, await title());
    await again();
  }
  await page.keyboard.type('123456', { delay: 60 });
  ok(
    'a PIN can be typed on the keyboard',
    await until(() => document.querySelector('.ending h2')?.ariaLabel?.includes('empty'), 4000),
  );
  await again();
}

async function deep() {
  const { page, to, until, tap, tone, done } = await open('/?look=vault&inspect');
  const at = (place, p) =>
    until(
      (place, p) => {
        const s = window.__journey.stats();
        return s.place === place && Math.abs(s.at - p) < 0.06;
      },
      5000,
      place,
      p,
    );
  await until(() => document.documentElement.dataset.ready === 'yes', 30000);
  await plays(page, until);
  await until(() => window.__journey.hold === 1, 3000);
  const keys = await page.evaluate(() => {
    const found = {};
    for (let y = 0; y < innerHeight; y += 6)
      for (let x = 0; x < innerWidth; x += 6) {
        const k = window.__journey.keyAt(x, y);
        if (k) (found[k] ??= []).push([x, y]);
      }
    return Object.fromEntries(Object.entries(found).map(([k, l]) => [k, l[l.length >> 1]]));
  });
  ok('the phone in the scene has all 12 keys', Object.keys(keys).length === 12, Object.keys(keys));
  for (let i = 0; i < 6; i++) {
    await page.mouse.click(...(keys[1] ?? [0, 0]));
    await new Promise((r) => setTimeout(r, 60));
  }
  ok(
    'a PIN can be typed on the phone in the scene',
    await until(() => document.querySelector('.ending h2')?.ariaLabel?.includes('$48'), 4000),
  );
  ok(
    'the title is there before the 3D world',
    (await page.evaluate(() =>
      document.querySelector('h1').textContent.replace(/\s+/g, ' ').trim(),
    )) === 'The wallet with a fake PIN',
  );
  ok(
    'the blind opens',
    await until(() => document.querySelector('.world').dataset.open === 'true', 15000),
  );
  for (const [p, words] of [
    [1.2, 'Someone forces you to unlock it'],
    [2.2, 'Enter your fake PIN'],
    [2.95, 'They see a $48 balance'],
    [4.2, 'Your real account stays hidden'],
    [6.2, '55 years'],
    [8.2, 'You fund the decoy account'],
    [11, 'shows an empty account'],
  ]) {
    await to('.story', p);
    ok(`the camera walks to screen ${p}`, await at('story', p));
    ok(`and says: ${words}`, await until(says, 2500, '.story', words));
  }
  ok('the menu turns light in the vault', (await tone()) === 'night', await tone());
  await to('.cases', 0.2);
  await wait(500);
  ok(
    'the photo never lies on the text',
    await page.evaluate(() => {
      const r = document.querySelector('.told h2').getBoundingClientRect();
      return document
        .querySelector('.told')
        .contains(
          document.elementFromPoint(
            r.left + 6,
            Math.min(innerHeight - 5, Math.max(5, r.top + r.height / 2)),
          ),
        );
    }),
  );
  ok('the world rests behind the page', await until(() => window.__journey.stats().resting, 1500));
  for (const [p, words] of [
    [1, 'Alert someone you trust'],
    [2.65, 'Proof of funds'],
    [3.85, 'Private payments'],
    [5.05, 'Second fake PIN'],
    [6.5, 'Fingerprint sign in'],
  ]) {
    await to('.night', p);
    ok(
      `the hall shows: ${words}`,
      (await at('night', p)) && (await until(says, 2500, '.night', words)),
    );
  }

  await to('.receipts');
  const apart = () =>
    page.evaluate(() => {
      const [a, b] = [
        document.querySelector('.spot').getBoundingClientRect(),
        document.querySelector('.over').getBoundingClientRect(),
      ];
      return Math.round(b.left - a.left);
    });
  await wait(2600);
  ok('the two records lie on top of each other', Math.abs(await apart()) < 2, await apart());
  await tap('Separate records');
  await wait(1300);
  ok('and can be pulled apart', (await apart()) > 200, await apart());
  const grip = await page.evaluate(() => {
    const r = document.querySelector('.over').getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
  });
  await page.mouse.move(...grip);
  await page.mouse.down();
  await page.mouse.move(grip[0] - 320, grip[1], { steps: 8 });
  await page.mouse.up();
  await wait(1300);
  ok('or laid over by hand', Math.abs(await apart()) < 2, await apart());

  await to('.finale', 0.5);
  ok('the page ends at the wall', await at('end', 0.5));
  await tap('Try the demo', '.finale');
  ok(
    'the wallet starts as a normal app with no 3D',
    await until(
      () =>
        location.pathname === '/wallet' &&
        Boolean(document.querySelector('.shell .unlock .keys')) &&
        !document.querySelector('canvas.scene'),
      8000,
    ),
  );
  await tap('3D vault', '.top');
  ok(
    '3D is a switch in the bar',
    await until(
      () =>
        Boolean(document.querySelector('canvas.scene')) &&
        Boolean(document.querySelector('.shell')),
      3000,
    ),
  );
  await tap('Unlock in 3D vault', '.lock-screen');
  ok(
    'and then the PIN is typed in the vault',
    await until(
      () => Boolean(document.querySelector('.signs .counter')) && !document.querySelector('.shell'),
      15000,
    ),
  );
  await tap('Back');
  await tap('3D vault', '.top');
  ok(
    'it can be turned off again',
    await until(
      () => !document.querySelector('canvas.scene') && Boolean(document.querySelector('.shell')),
      3000,
    ),
  );
  ok(
    'the last button opens the demo',
    await until(
      () => location.pathname === '/wallet' && document.body.innerText.includes('Wallet locked'),
      8000,
    ),
  );
  await done('3D');
}

async function flat() {
  const { page, to, until, tap, near, html, tone, done } = await open('/?look=simple');
  await plays(page, until);
  ok(
    'no 3D is loaded in the simple look',
    await page.evaluate(() => !document.querySelector('canvas.scene')),
  );
  ok(
    'the story is told in three photos',
    (await page.evaluate(() => document.querySelectorAll('#story figure').length)) === 3,
  );
  ok('menu is see-through on the photo', (await tone()) === 'sun', await tone());
  for (const [name, id] of [
    ['Security', 'security'],
    ['Features', 'features'],
    ['How it works', 'how'],
    ['Questions', 'questions'],
  ]) {
    await tap(name, '.parts');
    ok(`menu goes to ${name}`, await near(id));
  }
  await tap('What if an attacker', '#questions');
  ok(
    'a question opens',
    await page.evaluate(() =>
      [...document.querySelectorAll('#questions details')].some((d) => d.open),
    ),
  );

  await to('#security', 0.3);
  await wait(300);
  ok('menu takes the colour of the part', (await tone()) === 'blue', await tone());
  await page.evaluate(() => scrollBy(0, 60));
  ok(
    'the menu makes room on the way down',
    await until(
      () => document.querySelector('.site-top').getBoundingClientRect().bottom <= 1,
      1500,
    ),
  );
  await page.evaluate(() => scrollBy(0, -60));
  ok(
    'and comes back on the way up',
    await until(() => document.querySelector('.site-top').getBoundingClientRect().top >= -1, 1500),
  );
  const bars = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('.paper .bar i')].map((b) =>
        Math.round(b.getBoundingClientRect().width),
      ),
    );
  ok(
    'the statement hides what nobody can see',
    (await bars()).every((w) => w > 60),
    await bars(),
  );
  await tap('View as owner');
  await wait(900);
  ok(
    'your PIN lifts the bars',
    (await bars()).every((w) => w === 0),
    await bars(),
  );

  await to('.alarm');
  const red = () => page.evaluate(() => document.querySelector('.alarm').dataset.red);
  ok(
    'the phone at night turns red',
    await until(() => document.querySelector('.alarm').dataset.red === 'true', 6000),
  );
  await tap('Reset alert');
  ok(
    'it can be turned off',
    await until(() => document.querySelector('.alarm').dataset.red === 'false', 1000),
    await red(),
  );
  await tap('Preview alert');
  ok(
    'and set off again',
    await until(() => document.querySelector('.alarm').dataset.red === 'true', 1000),
    await red(),
  );

  await to('.product');
  await tap('Fake PIN', '.which');
  ok(
    'the fake PIN switches the picture of the wallet',
    await until(
      () => document.querySelectorAll('.product-shot picture')[1].dataset.on === 'true',
      1000,
    ),
  );
  await to('.looks-part');
  await wait(300);
  const top = () =>
    page.evaluate(() =>
      Math.round(document.querySelector('.looks-part').getBoundingClientRect().top),
    );
  const before = await top();
  await tap('3D', '.pick');
  await wait(700);
  ok('the look can be picked on the page', (await html('look')) === 'vault');
  ok('and the page stays where it was', Math.abs((await top()) - before) < 3, [
    before,
    await top(),
  ]);
  await tap('Simple', '.pick');
  await wait(300);
  await page.goto(url, { waitUntil: 'load' });
  await wait(300);
  ok('the choice is remembered', (await html('look')) === 'simple');

  await to(999);
  await tap('Privacy', '.site-end');
  ok(
    'footer leads to the honest page',
    await until(() => location.pathname === '/how' && scrollY === 0, 3000),
  );
  await tap('Features', '.parts');
  ok(
    'and its menu leads back',
    (await until(() => location.pathname === '/', 3000)) && (await near('features')),
  );
  await tap('Open wallet', '.site-top');
  ok(
    'open wallet shows the wallet with a sign-in box',
    await until(
      () =>
        location.pathname === '/wallet' &&
        Boolean(document.querySelector('.sign-in')) &&
        document.querySelector('.shell main').inert,
      3000,
    ),
  );
  for (const c of '258013') await page.keyboard.press(c);
  await wait(400);
  ok(
    'typing a PIN before signing in does nothing',
    await page.evaluate(
      () =>
        Boolean(document.querySelector('.sign-in')) &&
        !document.querySelector('.dots [data-on=true]'),
    ),
  );
  if (!(await tap('Demo wallet', '.sign-in').catch(() => false)))
    await tap('Open demo wallet', '.sign-in').catch(() => {});
  ok(
    'the box goes away at the same address',
    await until(
      () =>
        location.pathname === '/wallet' &&
        !document.querySelector('.sign-in') &&
        document.querySelector('.unlock h1')?.textContent === 'Wallet locked',
      3000,
    ),
  );
  const logoAt = (p) =>
    p.$eval('a.logo b', (e) => {
      const r = e.getBoundingClientRect();
      return [r.left, r.top + r.height / 2, r.width].map(Math.round).join();
    });
  const front = await page.browser().newPage();
  await front.setViewport(page.viewport());
  await front.goto(new URL('/?look=simple', url).href);
  await front.waitForSelector('a.logo b');
  const [a, b] = [await logoAt(front), await logoAt(page)];
  ok('the logo sits in the same place on website and wallet', a === b, `${a} and ${b}`);
  await front.close();
  ok(
    'the demo is labelled and offers a way out',
    await page.evaluate(() => {
      const bar = document.querySelector('.demo-bar');
      return /not your wallet/.test(bar.textContent) && Boolean(bar.querySelector('button'));
    }),
  );
  await page.click('.chip.who');
  await tap('Sign out', '.pop');
  ok(
    'signing out brings the box back',
    await until(
      () => location.pathname === '/wallet' && Boolean(document.querySelector('.sign-in')),
      2000,
    ),
  );
  await page.goto(`${url}/start?chain=none`, { waitUntil: 'load' });
  ok(
    'old start links open the wallet',
    await until(
      () =>
        location.pathname === '/wallet' &&
        location.search === '?chain=none' &&
        Boolean(document.querySelector('.sign-in')),
      3000,
    ),
  );
  await page.goto(`${url}/try?look=simple`, { waitUntil: 'load' });
  await until(() => document.body.innerText.includes('Wallet locked'), 5000);
  ok(
    'there is no menu while the wallet is locked',
    await page.evaluate(() => !document.querySelector('.top nav')),
  );
  for (const [w, h] of [
    [2560, 1290],
    [1920, 950],
    [1440, 900],
    [1280, 680],
    [390, 700],
  ]) {
    await page.setViewport({ width: w, height: h });
    await wait(250);
    ok(
      `the number pad fits on ${w} by ${h}`,
      await page.evaluate(
        () => document.querySelector('.keys').getBoundingClientRect().bottom <= innerHeight,
      ),
      await page.evaluate(() =>
        Math.round(document.querySelector('.keys').getBoundingClientRect().bottom),
      ),
    );
  }
  await page.setViewport({ width: 1440, height: 900 });
  for (const c of '258013') await page.keyboard.press(c);
  ok(
    'the PIN opens the home screen with the menu',
    await until(
      () =>
        document.querySelector('.sum')?.textContent === '$184,300' &&
        document.querySelectorAll('.top nav button').length === 4,
      6000,
    ),
  );
  ok(
    'the balance chart is there and tells amounts',
    await page
      .evaluate(() => {
        const r = document.querySelector('.plot').getBoundingClientRect();
        return [r.left + r.width * 0.2, r.top + 40];
      })
      .then(async ([x, y]) => {
        await page.mouse.move(x, y);
        await wait(200);
        return page.evaluate(() =>
          /^\$[\d,]+/.test(document.querySelector('.tip')?.textContent ?? ''),
        );
      }),
  );
  await tap('Lock', '.top');
  await page.evaluate(() => [...document.querySelectorAll('.try-pins button')].at(-1).click());
  ok(
    'the decoy account opens with one click in the demo',
    await until(() => document.querySelector('.sum')?.textContent === '$48', 6000),
  );
  await page.click('.feed li > button');
  ok(
    'a payment opens and compares both views',
    await until(
      () =>
        /You see[\s\S]*Others see[\s\S]*Amount encrypted/.test(
          document.querySelector('.feed-more')?.innerText ?? '',
        ),
      1500,
    ),
  );
  await tap('Receive', '.seg');
  ok(
    'receive opens beside the balance',
    await until(
      () => Boolean(document.querySelector('.rail .qr')) && Boolean(document.querySelector('.sum')),
      1500,
    ),
  );
  await done('simple');
}

async function phone() {
  const { page, to, until, near, done } = await open('/?look=vault&inspect', { phone: true });
  const wide = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  ok('nothing is wider than a phone', (await wide()) <= 0, await wide());
  ok(
    'the 3D world opens on a phone',
    await until(() => document.documentElement.dataset.ready === 'yes', 20000),
  );
  await to('.story', 8.2);
  ok(
    'and the camera flies there too',
    await until(() => Math.abs(window.__journey.stats().at - 8.2) < 0.06, 5000),
  );
  await page.evaluate(() => scrollBy(0, -80));
  await wait(600);
  await page.tap('.burger');
  ok(
    'the phone menu opens',
    await page.evaluate(() => Boolean(document.querySelector('.menu').getClientRects().length)),
  );
  await page.evaluate(() =>
    [...document.querySelectorAll('.menu a')].find((a) => a.textContent === 'Questions').click(),
  );
  ok(
    'it closes and goes there',
    (await near('questions')) &&
      (await page.evaluate(() => !document.querySelector('.menu').getClientRects().length)),
  );
  await done('phone');
  const app = await open('/try?look=simple', { phone: true });
  await app.until(() => Boolean(document.querySelector('.unlock .keys')), 5000);
  ok(
    'the wallet is not wider than a phone',
    (await app.page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0,
  );
  await app.page.evaluate(() => [...document.querySelectorAll('.try-pins button')][0].click());
  await app.until(() => document.querySelector('.sum')?.textContent === '$184,300', 6000);
  ok(
    'nor when it is open',
    (await app.page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0,
  );
  await app.tap('Send', '.actions');
  ok(
    'send slides up over the page',
    await app.until(() => {
      const r = document.querySelector('.moves').getBoundingClientRect();
      return r.top > 0 && Math.abs(r.bottom - innerHeight) < 2;
    }, 1500),
  );
  await app.page.click('.shut');
  ok(
    'and down again',
    await app.until(
      () => getComputedStyle(document.querySelector('.moves')).visibility === 'hidden',
      1500,
    ),
  );
  await app.done('wallet on a phone');
  const small = await open('/?look=simple', { phone: true, width: 340 });
  ok(
    'nor than a very small one',
    (await small.page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0,
  );
  await small.done('small phone');
}

async function night() {
  const { page, until, tap, html, done } = await open('/', { calm: true });
  await page.emulateMediaFeatures([
    { name: 'prefers-color-scheme', value: 'dark' },
    { name: 'prefers-reduced-motion', value: 'reduce' },
  ]);
  await page.reload({ waitUntil: 'load' });
  ok(
    'the website stays light on a dark device',
    (await html('theme')) === undefined &&
      (await page.evaluate(() => getComputedStyle(document.body).backgroundColor)) ===
        'rgb(255, 255, 255)',
  );
  await page.goto(`${url}/try`, { waitUntil: 'load' });
  ok(
    'the wallet follows the device',
    await until(
      () =>
        document.documentElement.dataset.theme === 'dark' &&
        Boolean(document.querySelector('.shell')),
      5000,
    ),
  );
  await page.click('.top [aria-label="Use light mode"]');
  ok(
    'the switch turns it light',
    await until(() => document.documentElement.dataset.theme === undefined, 1000),
  );
  await page.goto(`${url}/try`, { waitUntil: 'load' });
  await wait(400);
  ok('and the choice is remembered', (await html('theme')) === undefined);
  await page.click('.top [aria-label="Use dark mode"]');
  await page.evaluate(() => document.querySelector('.top .logo').click());
  ok(
    'going back to the website makes it light again',
    await until(
      () => location.pathname === '/' && document.documentElement.dataset.theme === undefined,
      2000,
    ),
  );
  await done('night');
}

async function calm() {
  const { page, html, to, until, done } = await open('/', { calm: true });
  ok('people who want less motion get the simple look', (await html('look')) === 'simple');
  await to('.alarm');
  ok(
    'and still see the alarm',
    await until(() => document.querySelector('.alarm').dataset.red === 'true', 6000),
  );
  await page.evaluate(() => scrollTo(0, 0));
  await page.keyboard.press('Tab');
  ok(
    'first tab stop skips the menu',
    (await page.evaluate(() => document.activeElement?.className)) === 'skip',
  );
  await done('less motion');
}

await Promise.all(
  [deep(), flat(), phone(), calm(), night()].map((p) =>
    p.catch((e) => {
      bad++;
      console.log('FAIL', e.message.split('\n')[0]);
    }),
  ),
);
console.log(bad ? `${bad} problems` : `all ${good} good`);
process.exit(bad ? 1 : 0);
