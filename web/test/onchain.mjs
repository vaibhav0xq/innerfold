// Full account lifecycle against the contract on the local chain.
// Usage: node test/onchain.mjs <url> <wallet|finger> [simple|vault]

import puppeteer from 'puppeteer-core';
import { privateKeyToAccount, generatePrivateKey } from 'viem/accounts';
const [, , url, how, look = 'simple'] = process.argv,
  wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
const t0 = Date.now();
const ok = (name, pass, got = '') => {
  if (!pass) bad++;
  console.log(
    `${pass ? 'ok  ' : 'FAIL'} ${name}${pass ? '' : `   got: ${String(got).slice(0, 260)}`}`,
  );
  if (!pass && bad > 3) {
    console.log('too many problems, stopping');
    process.exit(1);
  }
};
const rpc = async (method, params = []) =>
  (
    await (
      await fetch('http://127.0.0.1:8545', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      })
    ).json()
  ).result;
const browser = await puppeteer.launch({
  channel: 'chrome',
  headless: true,
  protocolTimeout: 60000,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
});
const fresh = async () => {
  const a = privateKeyToAccount(generatePrivateKey()).address;
  await rpc('anvil_setBalance', [a, '0x56bc75e2d63100000']);
  await rpc('anvil_impersonateAccount', [a]);
  return a;
};
const inject = (page, me) =>
  page.evaluateOnNewDocument((me) => {
    const provider = {
      on() {},
      removeListener() {},
      request: async ({ method, params = [] }) => {
        if (method === 'eth_sendTransaction' && window.__no && --window.__no === 0)
          throw Object.assign(new Error('User rejected the request.'), { code: 4001 });
        if (method === 'eth_requestAccounts' || method === 'eth_accounts') return [me];
        const r = await (
          await fetch('http://127.0.0.1:8545', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
          })
        ).json();
        if (r.error) throw Object.assign(new Error(r.error.message), r.error);
        return r.result;
      },
    };
    const say = () =>
      dispatchEvent(
        new CustomEvent('eip6963:announceProvider', {
          detail: Object.freeze({
            info: { uuid: 'x', name: 'Test Wallet', icon: '', rdns: 'test.wallet' },
            provider,
          }),
        }),
      );
    addEventListener('eip6963:requestProvider', say);
    say();
  }, me);
const open = async (path, me) => {
  const page = await browser.newPage();
  page.on('pageerror', (e) => ok('no script errors', false, e.message));
  page.on(
    'console',
    (m) =>
      m.type() === 'error' &&
      !/favicon|404/.test(m.text()) &&
      console.log('   console:', m.text().slice(0, 300)),
  );
  await page.setViewport({ width: 1280, height: 860 });
  if (me) await inject(page, me);
  await page.goto(path.startsWith('http') ? path : `${url}${path}`, {
    waitUntil: 'domcontentloaded',
  });
  return page;
};
const text = (p) =>
  p.evaluate(() =>
    (document.querySelector('.sign-in') ?? document.querySelector('main')).innerText.replace(
      /\s+/g,
      ' ',
    ),
  );
const until = async (p, want, ms = 14000) => {
  for (let i = 0; i < ms / 80; i++) {
    const t = await text(p).catch(() => '');
    if (want instanceof RegExp ? want.test(t) : t.includes(want)) return t;
    await wait(80);
  }
  return null;
};
const tap = async (p, label) => {
  await p.bringToFront();
  for (let i = 0; i < 40; i++) {
    const done = await p.evaluate((l) => {
      const b = [...document.querySelectorAll('button,a')].find(
        (x) =>
          x.textContent
            .trim()
            .replace(/^T(?=Test Wallet)/, '')
            .startsWith(l) &&
          !x.disabled &&
          !x.closest('[inert]'),
      );
      b?.click();
      return Boolean(b);
    }, label);
    if (done) return true;
    await wait(60);
  }
  ok(`button "${label}"`, false, await text(p));
  return false;
};
const pin = async (p, six) => {
    await p.bringToFront();
    await wait(look === 'vault' ? 1300 : 250);
    for (const c of six) {
      await p.keyboard.press(c);
      await wait(30);
    }
  },
  fill = async (p, sel, v) => {
    await p.bringToFront();
    await p.waitForSelector(sel, { timeout: 4000 });
    await p.waitForFunction(
      (s) => {
        const r = document.querySelector(s)?.getBoundingClientRect();
        return r && r.x >= 0 && r.right <= innerWidth;
      },
      { timeout: 4000 },
      sel,
    );
    await p.click(sel, { clickCount: 3 });
    await p.type(sel, v);
  };
const unlock = async (p) => {
  await until(p, 'Wallet locked');
  if (look === 'vault') await tap(p, 'Unlock in 3D');
  await until(p, /Enter PIN|Wallet locked/);
};
const go = (p) => p.evaluate(() => document.querySelector('form').requestSubmit()),
  q = `?chain=local&look=${look}`,
  REAL = '274951',
  FAKE = '880011';

const join = async (p) => {
  ok('asks for a PIN', await until(p, 'Create your PIN'), await text(p));
  await pin(p, '123456');
  ok('refuses an easy PIN', await until(p, 'too easy to guess'));
  await pin(p, REAL);
  await until(p, 'Confirm your PIN');
  await pin(p, REAL);
  ok('then a fake PIN', await until(p, 'Create your fake PIN'));
  await pin(p, REAL);
  ok('refuses the same PIN twice', await until(p, 'must be different from your real PIN'));
  await pin(p, FAKE);
  await until(p, 'Confirm your fake PIN');
  await pin(p, FAKE);
  ok('offers alarm and link', await until(p, 'Silent alarm'));
};

if (how === 'wallet') {
  const me = await fresh(),
    friend = await fresh(),
    p = await open(`/wallet${q}`, me);
  ok('finds the wallet in the browser', await until(p, 'Test Wallet'), await text(p));
  await tap(p, 'Test Wallet');
  await tap(p, 'Continue with 0x');
  await join(p);
  await tap(p, 'Silent alarm');
  await tap(p, 'Alert contact');
  await tap(p, 'Create account');
  ok(
    'makes the account and a private link',
    await until(p, 'with your alert contact'),
    await text(p),
  );
  const watch = 'http://' + (await p.$eval('.link', (e) => e.textContent));
  await tap(p, 'Done');
  ok('account is ready and locked', await until(p, 'Wallet locked'), await text(p));
  ok(
    'lock screen gives nothing away and has no menu',
    look === 'vault' ||
      (!/fake|decoy|alarm|balance|\$/i.test(await text(p)) && !(await p.$('.top nav, .demo-bar'))),
    await text(p),
  );
  ok(
    'lock screen only unlocks',
    !(await p.evaluate(() =>
      [...document.querySelectorAll('button')].some((b) => /^(Add|Receive)/.test(b.textContent)),
    )),
  );
  await unlock(p);
  await pin(p, REAL);
  ok('a new account opens with $0', await until(p, 'Balance $0'), await text(p));
  await tap(p, 'Add');
  await tap(p, 'Get 10,000');
  ok('test dollars arrive', await until(p, 'balance: $10,000'), await text(p));
  await fill(p, '.big input', '5000');
  await go(p);
  ok('adds $5,000', await until(p, '$5,000 added'), await text(p));
  await tap(p, 'Done');
  await tap(p, 'Lock');
  const w = await open(watch);
  ok('trusted person sees all quiet', await until(w, 'No alerts'), await text(w));
  await unlock(p);
  await pin(p, REAL);
  ok('real PIN shows $5,000', await until(p, 'Balance $5,000'), await text(p));
  ok(
    'wallet and Innerfold balances are explained',
    await until(p, 'Another $5,000 in test dollars is in Test Wallet'),
    await text(p),
  );
  await tap(p, 'Move $50 to');
  ok('$50 goes behind the fake PIN', await until(p, '$4,950'), await text(p));
  await tap(p, 'Send');
  await fill(p, '.big input', '120');
  await fill(p, 'input[placeholder="0x address"]', friend);
  await go(p);
  ok('sends $120', await until(p, '$120 sent'), await text(p));
  await tap(p, 'Done');
  ok('balance is $4,830', await until(p, '$4,830'), await text(p));
  await tap(p, 'Receive');
  await wait(150);
  const payUrl = await p.evaluate(() => {
    let c = '';
    navigator.clipboard.writeText = async (t) => {
      c = t;
      window.__copied = t;
    };
    [...document.querySelectorAll('button')]
      .find((b) => b.textContent.includes('Copy payment link'))
      .click();
    return window.__copied;
  });
  const f = await open(payUrl, friend);
  await tap(f, 'Test Wallet');
  await tap(f, 'Continue with 0x');
  await tap(f, 'Get 10,000');
  await until(f, 'balance: $10,000');
  await fill(f, '.big input', '75');
  await go(f);
  ok('a friend pays $75 from a normal wallet', await until(f, '$75 paid'), await text(f));
  await tap(p, 'Home');
  await tap(p, 'Proof of funds');
  await fill(p, '.big input', '1000');
  await go(p);
  ok('writes a letter', await until(p, 'Letter ready'), await text(p));
  const letter = await p.$eval('a.open-letter', (a) => a.href);
  const l = await open(letter);
  ok(
    'letter confirms $1,000 and not more',
    /at least \$1,000.*Confirmed/.test((await until(l, 'Confirmed')) ?? ''),
    await text(l),
  );
  ok(
    'letter names network, currency and limits',
    /No real value.*Name of the account owner.*How to verify/s.test(await text(l)),
    await text(l),
  );
  ok('letter hides the balance', !(await text(l)).includes('4,9'));
  await tap(p, 'Home');
  ok("friend's $75 arrived", await until(p, '$4,905'), await text(p));
  await tap(p, 'Lock');
  await unlock(p);
  await pin(p, FAKE);
  const t = await until(p, 'Balance $50 ');
  ok('fake PIN shows only $50', t && !t.includes('4,9'), await text(p));
  ok('fake box has its own history', /Payment received.*\+\$50/.test(t ?? ''), t);
  ok(
    'fake box says the $5,000 went elsewhere',
    (t ?? '').includes('Paid from connected wallet'),
    t,
  );
  await tap(p, 'Settings');
  ok('fake box denies having a fake PIN', await until(p, 'Not set up. A fake PIN'), await text(p));
  await tap(p, 'Lock');
  await unlock(p);
  ok("trusted person's page turns red", await until(w, 'Call them now', 26000), await text(w));
  await pin(p, REAL);
  ok(
    'real PIN looks empty after the alarm',
    await until(p, 'no balance or activity'),
    await text(p),
  );
  await tap(p, 'Enter another PIN');
  await rpc('evm_increaseTime', [86400]);
  await rpc('evm_mine');
  await pin(p, REAL);
  ok('a day later everything is back', await until(p, '$4,905'), await text(p));
  ok('and it tells you what happened', (await text(p)).includes('Your fake PIN was used'));
  await tap(p, 'Withdraw');
  await fill(p, '.big input', '10');
  await p.evaluate(() => {
    window.__no = 2;
  });
  await go(p);
  ok(
    'a refused payout can be finished later',
    await until(p, 'was not paid out yet'),
    await text(p),
  );
  await tap(p, 'Home');
  await tap(p, 'Withdraw');
  ok('it is still there when you come back', await until(p, 'was not paid out yet'), await text(p));
  await tap(p, 'Finish withdrawal');
  ok('and then it is done', await until(p, 'Available: $4,895'), await text(p));
  await tap(p, 'Home');
  await tap(p, 'Add');
  ok('the $10 arrived', await until(p, 'balance: $5,010'), await text(p));
  await tap(p, 'Home');
  await tap(p, 'Withdraw');
  await fill(p, '.big input', '100');
  await go(p);
  ok('moves $100 to a normal wallet', await until(p, '$100 withdrawn'), await text(p));
  await tap(p, 'Done');
  await tap(p, 'Add');
  ok('the normal wallet got it', await until(p, 'balance: $5,110'), await text(p));
  await tap(p, 'Home');
  await tap(p, 'Withdraw');
  await fill(p, '.big input', '2000');
  ok(
    'the daily limit from signup applies',
    await until(p, 'Above your daily limit'),
    await text(p),
  );
  await tap(p, 'Settings');
  await tap(p, 'Change limit');
  await p.$eval('.big input', (e) => e.select());
  await p.type('.big input', '3000');
  await go(p);
  ok('a higher limit waits on the contract', await until(p, 'Changes to $3,000'), await text(p));
  await tap(p, 'Lock');
  await unlock(p);
  await tap(p, 'Forgot PIN?');
  await wait(500);
  await tap(p, 'Choose new PIN');
  await pin(p, '314159');
  await until(p, 'Confirm new PIN');
  await pin(p, '314159');
  ok('requests a new PIN', await until(p, 'New PIN requested'), await text(p));
  await tap(p, 'Back');
  await rpc('evm_increaseTime', [7 * 86400 + 60]);
  await rpc('evm_mine');
  await unlock(p);
  await pin(p, '314159');
  ok('the new PIN opens the account a week later', await until(p, '$4,795'), await text(p));
  await tap(p, 'Settings');
  ok('and the request cancelled the higher limit', await until(p, '$1,000 a day'), await text(p));
} else {
  const p = await browser.newPage();
  await p.close();
  const page = await open('/how?chain=local&look=' + look),
    cdp = await page.createCDPSession();
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      ctap2Version: 'ctap2_1',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      hasPrf: true,
      automaticPresenceSimulation: true,
    },
  });
  await page.goto(`${url}/wallet${q}`);
  await tap(page, 'Continue with fingerprint');
  await join(page);
  await tap(page, 'Create account');
  ok('a fingerprint makes an account', await until(page, 'Wallet locked'), await text(page));
  await unlock(page);
  await pin(page, REAL);
  await until(page, 'Balance $0');
  await tap(page, 'Add');
  await tap(page, 'Get 10,000');
  await until(page, 'balance: $10,000');
  await fill(page, '.big input', '800');
  await go(page);
  ok('adds $800 with no wallet window at all', await until(page, '$800 added'), await text(page));
  await tap(page, 'Done');
  await tap(page, 'Lock');
  await unlock(page);
  await pin(page, REAL);
  ok('opens it', await until(page, 'Balance $800'), await text(page));
  const who = await page.$eval('.who', (e) => /0x\w+…\w{4}/.exec(e.textContent)[0]);
  await page.goto(`${url}/wallet${q}`);
  ok('knows you next time', await until(page, 'Welcome back'), await text(page));
  await tap(page, 'Continue with fingerprint');
  ok(
    'same account after a reload',
    (await until(page, 'Wallet locked')) &&
      (await page.$eval('.who', (e) => /0x\w+…\w{4}/.exec(e.textContent)[0])) === who,
    who,
  );
  await unlock(page);
  await pin(page, REAL);
  ok('money is still there', await until(page, 'Balance $800'), await text(page));
  await tap(page, 'Settings');
  await tap(page, 'Change PIN');
  await pin(page, '605040');
  await until(page, 'Confirm PIN');
  await pin(page, '605040');
  ok('changes the PIN', await until(page, 'Your PIN Opens this account'), await text(page));
  await tap(page, 'Lock');
  await unlock(page);
  await pin(page, REAL);
  ok('the old PIN opens nothing', await until(page, 'no balance or activity'), await text(page));
  await tap(page, 'Enter another PIN');
  await pin(page, '605040');
  ok('the new one does', await until(page, 'Balance $800'), await text(page));
}
console.log(
  `${how} ${look}: ${bad ? `${bad} problems` : 'all good'} in ${((Date.now() - t0) / 1000).toFixed(0)}s`,
);
await browser.close();
process.exit(bad ? 1 : 0);
