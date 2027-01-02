// Input validation, concurrent tabs, decoy consistency and random interaction.

import puppeteer from 'puppeteer-core';
const url = process.argv[2],
  wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0,
  n = 0;
const ok = (name, pass, got = '') => {
  n++;
  if (!pass) bad++;
  console.log(
    `${pass ? 'ok  ' : 'FAIL'} ${name}${pass ? '' : `   got: ${String(got).replace(/\s+/g, ' ').slice(0, 220)}`}`,
  );
};
const browser = await puppeteer.launch({ channel: 'chrome', headless: true });
const REAL = '258013',
  FAKE = '111111';
const world = async () => {
  const context = await browser.createBrowserContext();
  const tab = async (path = '/try?look=simple', before) => {
    const p = await context.newPage();
    p.errors = [];
    p.on('pageerror', (e) => p.errors.push(e.message));
    if (before) await p.evaluateOnNewDocument(before);
    await p.setViewport({ width: 1280, height: 900 });
    await p.goto(path.startsWith('http') ? path : url + path, { waitUntil: 'load' });
    const text = () =>
      p.evaluate(
        () => (document.querySelector('.sign-in') ?? document.querySelector('main')).innerText,
      );
    const until = async (want, ms = 6000) => {
      for (let i = 0; i < ms / 60; i++) {
        const t = await text().catch(() => '');
        if (want instanceof RegExp ? want.test(t) : t.includes(want)) return true;
        await wait(60);
      }
      return false;
    };
    const tap = async (label, root = 'body') => {
      for (let i = 0; i < 30; i++) {
        if (
          await p.evaluate(
            (l, r) => {
              const b = [...document.querySelectorAll(`${r} button, ${r} a`)].find(
                (x) =>
                  x.textContent.trim().startsWith(l) &&
                  !x.disabled &&
                  x.getClientRects().length &&
                  !x.closest('[inert]'),
              );
              b?.click();
              return Boolean(b);
            },
            label,
            root,
          )
        )
          return wait(120).then(() => true);
        await wait(60);
      }
      return false;
    };
    const pin = async (six) => {
      await p.bringToFront();
      await wait(200);
      for (const c of six) {
        await p.keyboard.press(c);
        await wait(20);
      }
      await wait(300);
    };
    const fill = async (sel, v) => {
      await p.bringToFront();
      await p.$eval(sel, (e) => {
        e.focus();
        e.select();
      });
      await p.keyboard.press('Backspace');
      await p.type(sel, v);
      await wait(80);
    };
    const open = async (six) => {
      await until('Wallet locked');
      await pin(six);
      await until(/Balance\s*\$|no balance/);
    };
    const submit = () =>
        p.evaluate(() => document.querySelector('form button[type=submit]').textContent),
      off = () => p.evaluate(() => document.querySelector('form button[type=submit]').disabled);
    return { p, text, until, tap, pin, fill, open, submit, off };
  };
  return { tab, close: () => context.close() };
};
const jobs = {
  async amounts() {
    const w = await world(),
      t = await w.tab();
    await t.open(REAL);
    await t.fill(
      '.moves input[placeholder="0x address"]',
      '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed',
    );
    for (const [typed, want] of [
      ['12,50', null],
      ['1,5', null],
      ['0.001', null],
      ['0', null],
      ['-5', null],
      ['abc', null],
      ['1e5', null],
      ['.', null],
      ['999999999999', null],
      ['184300.01', null],
      ['1,000', 'Send $1,000'],
      ['12.5', 'Send $12.50'],
      ['$7', 'Send $7'],
      ['.5', 'Send $0.50'],
      ['007', 'Send $7'],
    ]) {
      await t.fill('.moves .big input', typed);
      const off = await t.off(),
        says = await t.submit();
      ok(`amount ${typed}`, want ? !off && says === want : off, `${off ? 'off' : 'on'} ${says}`);
    }
    await t.fill('.moves .big input', '5');
    for (const [a, good] of [
      ['0x0000000000000000000000000000000000000000', false],
      ['0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed', true],
      ['0x5AAeb6053F3E94C9b9A09f33669435E7Ef1BeAed', false],
      ['0x5aaeb6053f3e94c9b9a09f33669435e7ef1beaed', true],
      ['hello', false],
      ['0x123', false],
    ]) {
      await t.fill('.moves input[placeholder="0x address"]', a);
      ok(
        `address ${a.slice(0, 10)} is ${good ? 'accepted' : 'refused'}`,
        (await t.off()) !== good,
        await t.text(),
      );
    }
    await t.fill(
      '.moves input[placeholder="0x address"]',
      await t.p.$eval('#account small', (e) => e.textContent),
    );
    await t.p.evaluate(() => document.querySelector('.moves form').requestSubmit());
    await wait(900);
    ok('sending to yourself is refused', !(await t.until(/sent/, 600)), await t.text());
    ok('no script errors', !t.p.errors.length, t.p.errors);
    await w.close();
  },
  async decoy() {
    const w = await world(),
      t = await w.tab();
    await t.open(FAKE);
    await t.tap('Settings', '.top');
    await t.until('Fake PIN');
    const before = await t.text();
    ok('the decoy says no fake PIN is set up', /Not set up/.test(before), before);
    const real = await (async () => {
      const v = await world(),
        r = await v.tab('/how');
      await r.p.evaluate(() =>
        localStorage.setItem(
          'innerfold.demo.4',
          JSON.stringify({
            world: { accounts: {}, arrivals: {}, visits: {}, members: [] },
            dollars: '25000000000n',
            ahead: 0,
            sealed: [],
          }),
        ),
      );
      await r.p.goto(`${url}/try?look=simple`);
      await r.until('Create your PIN');
      await r.pin('274951');
      await r.until('Confirm');
      await wait(700);
      await r.pin('274951');
      await r.until('Create your fake PIN');
      await r.tap('Skip');
      await r.tap('Create account');
      await r.until('Wallet locked');
      await r.open('274951');
      await r.tap('Settings', '.top');
      await r.until('Fake PIN');
      return { ...r, close: v.close };
    })();
    const part = (x) =>
      x.p.evaluate(() => [...document.querySelectorAll('.part')].map((s) => s.innerText).join('|'));
    ok(
      'it looks like a real account that has none',
      (await part(t)) === (await part(real)),
      `${await part(t)} <> ${await part(real)}`,
    );
    const ask = async (x) => {
      await x.p.evaluate(() =>
        [...document.querySelectorAll('.part')]
          .find((s) => s.innerText.startsWith('Fake PIN'))
          .querySelector('button')
          .click(),
      );
      await wait(300);
      if (await x.until(/Choose a|New fake/, 500)) {
        await x.pin('702468');
        await x.pin('702468');
      }
      await wait(1300);
      return part(x);
    };
    const [a, b] = [await ask(t), await ask(real)];
    const clock = (x) => x.replace(/\d\d:\d\d/g, 'time');
    if (a !== b)
      console.log('   differs:', /after [^|]*/.exec(a)?.[0], '<>', /after [^|]*/.exec(b)?.[0]);
    ok(
      'asking for a fake PIN looks the same in both',
      clock(a) === clock(b),
      `decoy: ${a} <> real: ${b}`,
    );
    ok('and says when it can be used', /Requested\. You can choose/.test(a), a);
    for (const [x, six, want] of [
      [real, '274951', 'Set up'],
      [t, FAKE, 'Request fake PIN'],
    ]) {
      await x.p.bringToFront();
      await x.tap('Home', '.top');
      await x.tap('Skip 24 hours');
      await wait(1500);
      await x.tap('Settings', '.top');
      ok(`after a day ${six} offers ${want}`, await x.until(want, 1500), await part(x));
    }
    await real.p.bringToFront();
    await real.tap('Set up');
    await real.pin('880011');
    await real.pin('880011');
    ok('and the fake PIN is made', await real.until('Decoy balance', 2500), await part(real));
    ok('no script errors', !t.p.errors.length && !real.p.errors.length, [
      ...t.p.errors,
      ...real.p.errors,
    ]);
    await w.close();
    await real.close();
  },
  async easy() {
    const w = await world(),
      t = await w.tab();
    await t.open(REAL);
    await t.tap('Settings', '.top');
    await t.tap('Change PIN');
    await t.pin('123456');
    ok(
      'an easy PIN is refused when you change it too',
      await t.until(/easy to guess/, 1200),
      await t.text(),
    );
    await w.close();
  },
  async tabs() {
    const w = await world(),
      a = await w.tab(),
      b = await w.tab();
    await a.p.bringToFront();
    await a.open(REAL);
    await b.p.bringToFront();
    await b.open(REAL);
    await b.tap('Settings', '.top');
    await b.tap('Change PIN');
    await b.pin('605040');
    await b.pin('605040');
    await b.until('Change PIN');
    await a.p.bringToFront();
    await a.fill(
      '.moves input[placeholder="0x address"]',
      '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed',
    );
    await a.fill('.moves .big input', '100');
    await a.p.evaluate(() => document.querySelector('.moves form').requestSubmit());
    await wait(1500);
    ok(
      'an old tab does not claim it sent money after the PIN changed',
      !/\$100 sent/.test(await a.text()) && /No money was moved/.test(await a.text()),
      await a.text(),
    );
    ok('no script errors', !a.p.errors.length, a.p.errors);
    await w.close();
  },
  async phoneAlert() {
    const w = await world(),
      t = await w.tab();
    await t.open(REAL);
    await t.tap('Settings', '.top');
    await t.p.evaluate(() => [...document.querySelectorAll('.toggle')][0].click());
    await wait(1200);
    await t.tap('Create new link');
    await t.until('Share this link');
    const link = 'http://' + (await t.p.$eval('.link', (e) => e.textContent));
    const q = await w.tab(link, () => {
      const N = function () {
        throw new TypeError("Failed to construct 'Notification': Illegal constructor");
      };
      N.permission = 'granted';
      N.requestPermission = async () => 'granted';
      Object.defineProperty(window, 'Notification', { value: N });
    });
    ok(
      'the alert page is calm',
      await q.until('No alerts'),
      await q.text().catch(() => 'blank page'),
    );
    await t.p.bringToFront();
    await t.tap('Lock', '.top');
    await t.open(FAKE);
    await q.p.bringToFront();
    ok(
      'the alert turns red on an Android phone',
      await q.until('Call them now', 5000),
      await q.text().catch(() => 'blank page'),
    );
    ok('no script errors', !q.p.errors.length, q.p.errors);
    const far = await world(),
      z = await far.tab(link);
    ok(
      'a demo link on another device says why it cannot work',
      await z.until(/same browser/, 1500),
      await z.text(),
    );
    await far.close();
    await w.close();
  },
  async idle() {
    const w = await world();
    for (const minutes of [1, 4, 10]) {
      const t = await w.tab(
        '/try?look=simple',
        `localStorage.setItem('innerfold.lock', '${minutes}');
         const real = Date.now.bind(Date);
         window.skip = 0;
         Date.now = () => real() + window.skip;`,
      );
      const later = (seconds) =>
        t.p.evaluate((s) => {
          window.skip += s * 1000;
          window.dispatchEvent(new Event('focus'));
        }, seconds);
      await t.until('Wallet locked');
      await t.pin(REAL);
      await t.until('184,300');
      await later(minutes * 60 - 8);
      await wait(200);
      ok(`${minutes} min: open before the time is up`, /184,300/.test(await t.text()));
      await t.p.mouse.move(300 + minutes, 300);
      await later(minutes * 60 - 8);
      await wait(200);
      ok(`${minutes} min: moving the mouse restarts the time`, /184,300/.test(await t.text()));
      await later(9);
      ok(`${minutes} min: locks after the time`, await t.until('Wallet locked', 2000));
      ok(`${minutes} min: forgets the balance`, !(await t.p.content()).includes('184,300'));
      await t.p.close();
    }
    await w.close();
  },
  async relock() {
    const w = await world();
    const t = await w.tab();
    await t.until('Wallet locked');
    for (const [six, sum] of [
      [REAL, '184,300'],
      [FAKE, '$48'],
      [REAL, '184,300'],
    ]) {
      await t.pin(six);
      ok(`${sum} opens`, await t.until(sum));
      // Lock while the lock screen is still fading out.
      await t.tap('Lock', '.top');
      await t.until('Wallet locked');
      await wait(60);
      ok(
        'no digits are left after locking again',
        (await t.p.$$eval('.dots [data-on="true"]', (x) => x.length)) === 0,
      );
    }
    await w.close();
  },
  async limit() {
    const w = await world();
    for (const [pin, limit] of [
      [REAL, '$1,000'],
      [FAKE, '$1,000'],
    ]) {
      const t = await w.tab();
      const edit = async (amount) => {
        await t.tap('Change limit');
        await t.p.$eval('.sub .big input', (e) => e.select());
        await t.p.type('.sub .big input', amount);
        await t.p.keyboard.press('Enter');
        await t.until('Resets at');
        await wait(200);
      };
      await t.open(pin);
      await t.tap('Settings', '.top');
      ok(`${pin}: starts with ${limit}`, await t.until(`${limit} a day`), await t.text());
      await edit('20');
      ok(
        `${pin}: a lower limit applies at once`,
        /\$20 a day/.test(await t.text()),
        await t.text(),
      );
      await edit('900');
      const raised = await t.text();
      ok(
        `${pin}: a higher one waits`,
        /\$20 a day/.test(raised) && /Changes to \$900 a day/.test(raised),
        raised,
      );
      await t.tap('Cancel change');
      ok(`${pin}: and can be cancelled`, await t.until(/^(?!.*Changes to)/s, 3000), await t.text());
      await edit('900');
      await t.tap('Home', '.top');
      await t.fill('.moves .big input', '21');
      ok(
        `${pin}: stops a payment above it`,
        await t.until('Above your daily limit'),
        await t.text(),
      );
      await t.p.evaluate(() => {
        const s = JSON.parse(localStorage.getItem('innerfold.demo.4'));
        s.ahead += 3 * 86400 + 60;
        localStorage.setItem('innerfold.demo.4', JSON.stringify(s));
      });
      await t.tap('Lock', '.top');
      await t.pin(pin);
      await t.until('Balance');
      await t.tap('Settings', '.top');
      ok(`${pin}: applies after three days`, await t.until('$900 a day'), await t.text());
      await t.p.evaluate(() => localStorage.removeItem('innerfold.demo.4'));
      await t.p.close();
    }
    await w.close();
  },
  async recovery() {
    const w = await world();
    const ahead = (t, days) =>
      t.p.evaluate((d) => {
        const s = JSON.parse(localStorage.getItem('innerfold.demo.4'));
        s.ahead += d * 86400 + 60;
        localStorage.setItem('innerfold.demo.4', JSON.stringify(s));
      }, days);
    const t = await w.tab();
    await t.until('Wallet locked');
    const request = async () => {
      await t.tap('Forgot PIN?');
      await t.until('Forgot your PIN?');
      await wait(200);
      await t.tap('Choose new PIN');
      await t.pin('314159');
      await wait(300);
      await t.pin('314159');
      ok('a new PIN can be requested', await t.until('New PIN requested'), await t.text());
      await t.tap('Back');
    };
    await request();
    await t.pin('314159');
    ok('it does not work yet', await t.until('no balance or activity'), await t.text());
    await t.tap('Enter another PIN');
    await ahead(t, 7);
    await t.pin('314159');
    ok('it works after seven days', await t.until('184,300'), await t.text());
    await t.tap('Lock', '.top');
    await t.pin(REAL);
    ok('the old PIN is gone', await t.until('no balance or activity'), await t.text());
    await t.p.evaluate(() => localStorage.removeItem('innerfold.demo.4'));
    await t.p.reload();
    await t.until('Sign in');
    await t.p.evaluate(() =>
      [...document.querySelectorAll('.sign-in button')]
        .find((b) => /demo wallet/i.test(b.textContent))
        .click(),
    );
    await t.until('Wallet locked');
    await request();
    await t.pin(REAL);
    await t.until('184,300');
    ok('the real account says someone asked', /new PIN was requested/.test(await t.text()));
    await t.tap('Lock', '.top');
    await ahead(t, 8);
    await t.pin('314159');
    ok('the current PIN stopped it', await t.until('no balance or activity'), await t.text());
    await w.close();
  },
  async leavingDemo() {
    const w = await world();
    for (const panel of ['Add', 'Withdraw', 'Receive', 'Activity', 'Proof of funds', 'Settings']) {
      const t = await w.tab();
      await t.until('Wallet locked');
      await t.pin(REAL);
      await t.until('184,300');
      await t.tap(panel);
      await wait(250);
      if (panel === 'Activity')
        await t.p.evaluate(() => document.querySelector('[aria-label="Public view"]').click());
      await t.tap('Connect your wallet');
      ok(`leaving an open demo from ${panel} shows sign in`, await t.until('Sign in', 3000));
      await wait(300);
      ok(`leaving an open demo from ${panel}: no script errors`, !t.p.errors.length, t.p.errors);
      await t.p.close();
    }
    await w.close();
  },
  async update() {
    const w = await world();
    const t = await w.tab('/how');
    let blocked = 0;
    let loads = 0;
    t.p.on('load', () => loads++);
    await t.p.setRequestInterception(true);
    t.p.on('request', (r) => {
      if (/assets\/journey.*\.js/.test(r.url()) && !blocked++)
        return r.respond({ status: 404, contentType: 'text/plain', body: 'Not found' });
      return r.continue();
    });
    await t.p.goto(`${url}/?look=vault`);
    for (let i = 0; i < 120 && (loads < 2 || blocked < 2); i++) await wait(100);
    ok('a tab from before an update reloads once', blocked > 1 && loads === 2, [blocked, loads]);
    ok('and then shows the page', await t.until('The wallet', 5000));
    await w.close();
  },
  async settings() {
    const w = await world(),
      t = await w.tab();
    await t.p.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
    await t.open(REAL);
    const theme = () => t.p.evaluate(() => document.documentElement.dataset.theme ?? 'light');
    await t.tap('Settings', '.top');
    await t.tap('10 minutes');
    await t.tap('Appearance', '.setting-tabs');
    await t.tap('Dark', '.one-of');
    ok('dark can be picked', (await theme()) === 'dark');
    await t.tap('Device', '.one-of');
    ok('device follows the computer', (await theme()) === 'light');
    await t.p.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
    await wait(200);
    ok('also when the computer changes', (await theme()) === 'dark');
    await t.tap('Hide balance at start');
    await t.tap('Home', '.top');
    await t.tap('Lock', '.top');
    await t.open(REAL).catch(() => {});
    await wait(600);
    let x = await t.text();
    ok(
      'the balance starts covered, also beside the form',
      /••••••/.test(x) &&
        !x.includes('184,300') &&
        /Available: ••••••/.test(x) &&
        !x.includes('$48'),
      x,
    );
    await t.p.click('.peek');
    await wait(150);
    ok('the eye shows it', (await t.text()).includes('$184,300'));
    const pages = async () => {
      const out = [];
      await t.tap('Settings', '.top');
      out.push(
        await t.p.evaluate(() =>
          [...document.querySelectorAll('.part')]
            .filter((e) => !/^(Second )?[Ff]ake PIN/.test(e.innerText))
            .map((e) => e.innerHTML)
            .join(),
        ),
      );
      for (const n of ['Appearance', 'Account']) {
        await t.tap(n, '.setting-tabs');
        out.push(await t.p.evaluate(() => document.querySelector('.pins').innerHTML));
      }
      return out;
    };
    const real = await pages();
    await t.tap('Lock', '.top');
    await t.until('Wallet locked');
    await t.pin(FAKE);
    await wait(1500);
    const fake = await pages();
    real.forEach((r, i) =>
      ok(
        `${['Security', 'Appearance', 'Account'][i]} is the same for both PINs`,
        r === fake[i] && r.length > 200,
      ),
    );
    await t.tap('Sign out', '.part');
    ok('signing out works from here', await t.until('Sign in', 1500));
    await t.p.goto(`${url}/try?look=simple`);
    await t.open(FAKE).catch(() => {});
    await wait(500);
    ok(
      'choices are remembered',
      await t.p.evaluate(
        () =>
          localStorage.getItem('innerfold.lock') === '10' &&
          /10 minutes/.test(document.querySelector('#account').textContent),
      ),
    );
    ok('no script errors', !t.p.errors.length, t.p.errors);
    await w.close();
  },
  async clues() {
    const w = await world(),
      t = await w.tab();
    const read = () =>
      t.p.evaluate(() => {
        const n = (x) => Number(x.replace(/[^\d.-]/g, ''));
        const rows = [...document.querySelectorAll('.feed li')].map((e) => ({
          name: e.querySelector('.feed-who b').textContent,
          tag: e.querySelector('.tag').textContent,
          sum: e.querySelector('.feed-sum').textContent,
        }));
        return {
          rows,
          sum: rows
            .filter((r) => !/^Min/.test(r.sum) && r.name !== 'Paid from connected wallet')
            .reduce((a, r) => a + n(r.sum), 0),
        };
      });
    const look = async (six, name, balance) => {
      await t.open(six);
      await t.tap('Activity', '.top');
      await wait(200);
      const { rows, sum } = await read();
      ok(
        `${name}: the history adds up to $${balance}`,
        sum === balance,
        JSON.stringify([sum, rows]),
      );
      ok(
        `${name}: every deposit is public`,
        rows.every((r) => r.name !== 'Deposit' || r.tag === 'Public'),
        JSON.stringify(rows),
      );
      return rows;
    };
    let rows = await look(REAL, 'real account', 184300);
    ok(
      'the owner sees where the decoy money went',
      rows.some((r) => r.name === 'Moved to decoy account'),
      JSON.stringify(rows),
    );
    for (const [v, real] of [
      ['148', 184200],
      ['20', 184328],
    ]) {
      await t.tap('Settings', '.top');
      await t.tap('Edit balance');
      await t.fill('.big input', v);
      await t.p.evaluate(() => document.querySelector('form').requestSubmit());
      await wait(1500);
      await t.tap('Lock', '.top');
      rows = await look(FAKE, `decoy with $${v}`, Number(v));
      ok(
        'the decoy never mentions a decoy',
        !/decoy|moved/i.test(JSON.stringify(rows)),
        JSON.stringify(rows),
      );
      await t.tap('Lock', '.top');
      await look(REAL, `real account beside $${v}`, real);
    }
    ok('no script errors', !t.p.errors.length, t.p.errors);
    await w.close();
  },
  async payLink() {
    const w = await world(),
      t = await w.tab();
    await t.open(REAL);
    await t.p.evaluate(() => {
      navigator.clipboard.writeText = async (x) => {
        window.__link = x;
      };
    });
    await t.tap('Receive', '.seg');
    await t.tap('Copy payment link');
    const q = await w.tab(await t.p.evaluate(() => window.__link));
    await q.fill('.big input', '75');
    await q.p.evaluate(() => document.querySelector('form').requestSubmit());
    ok(
      'paying a link ends with a receipt',
      await q.until('$75 paid'),
      await q.text().catch(() => 'blank page'),
    );
    ok('no script errors', !q.p.errors.length, q.p.errors);
    await w.close();
  },
  async leaving() {
    const w = await world(),
      t = await w.tab();
    await t.until('Wallet locked');
    await t.pin(REAL);
    await t.p.evaluate(() =>
      [...document.querySelectorAll('#account button')]
        .find((b) => b.textContent === 'Sign out')
        .click(),
    );
    await wait(1500);
    ok(
      'signing out while it opens breaks nothing',
      !t.p.errors.length && ((await t.until('$184,300', 300)) || (await t.until('Sign in', 300))),
      t.p.errors,
    );
    await w.close();
  },
  async monkey() {
    let seed = 7;
    const rnd = (k) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % k;
    };
    await Promise.all(
      [
        [1280, 900, FAKE, 'simple'],
        [390, 844, REAL, 'simple'],
        [2556, 1300, REAL, 'simple'],
        [390, 844, FAKE, 'simple'],
      ].map(async ([width, height, six, look]) => {
        const w = await world(),
          t = await w.tab(`/try?look=${look}`);
        await t.p.setViewport({ width, height, isMobile: width < 700, hasTouch: width < 700 });
        let wide = 0,
          leak = '';
        const end = Date.now() + 22000;
        let clicks = 0;
        while (Date.now() < end) {
          const s = await t.p
            .evaluate(
              (k, six) => {
                if (location.pathname !== '/wallet') return 'away';
                const list = [...document.querySelectorAll('button, input')].filter(
                  (x) =>
                    !x.disabled &&
                    x.getClientRects().length &&
                    !x.closest('[inert]') &&
                    !/3D vault|Innerfold/.test(x.textContent),
                );
                const e = list[k % list.length];
                if (e?.closest('.keys')) return 'pin';
                if (e?.tagName === 'INPUT') {
                  const set = Object.getOwnPropertyDescriptor(
                    HTMLInputElement.prototype,
                    'value',
                  ).set;
                  set.call(
                    e,
                    ['5', '0', '20000', 'x', '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed'][k % 5],
                  );
                  e.dispatchEvent(new Event('input', { bubbles: true }));
                } else if (!(six === '111111' && /Real account|Reset demo/.test(e?.textContent)))
                  e?.click();
                return document.documentElement.scrollWidth > innerWidth ? 'wide' : '';
              },
              rnd(1e6),
              six,
            )
            .catch(() => 'away');
          clicks++;
          if (s === 'wide') wide++;
          if (s === 'pin')
            await t.p
              .evaluate(
                (six) =>
                  [...six].forEach((c) =>
                    document.body.dispatchEvent(
                      new KeyboardEvent('keydown', { key: c, bubbles: true }),
                    ),
                  ),
                six,
              )
              .catch(() => {});
          if (s === 'away') await t.p.goto(`${url}/try?look=${look}`);
          await wait(45);
          if (six === FAKE && !leak) {
            const x = await t.p
              .evaluate(
                () =>
                  /\$1[789]\d,\d{3}/.exec(
                    document.querySelector('.sum, .fact')?.textContent ?? '',
                  )?.[0] ?? '',
              )
              .catch(() => '');
            if (x) leak = x;
          }
        }
        ok(
          `${clicks} random clicks at ${width}, PIN ${six}`,
          !t.p.errors.length && !wide && !leak && clicks > 80,
          `${t.p.errors.slice(0, 2)} wide ${wide} leak ${leak}`,
        );
        await w.close();
      }),
    );
  },
};
const only = process.argv[3];
const run = async (k) => jobs[k]().catch((e) => ok(k, false, e.message));
for (const k of [
  'amounts',
  'decoy',
  'easy',
  'tabs',
  'phoneAlert',
  'idle',
  'leaving',
  'relock',
  'leavingDemo',
  'limit',
  'recovery',
  'update',
  'settings',
  'payLink',
  'clues',
])
  if (!only || only === k) jobs[k].going = run(k);
await Promise.all(Object.values(jobs).map((j) => j.going));
if (!only || only === 'monkey') await run('monkey');
console.log(bad ? `${bad} of ${n} to fix` : `all ${n} good`);
await browser.close();
process.exit(bad ? 1 : 0);
