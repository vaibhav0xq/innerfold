// Wallet connection: account selection, rejections, unknown networks, disconnects.

import puppeteer from 'puppeteer-core';
import { privateKeyToAccount, generatePrivateKey } from 'viem/accounts';
const url = process.argv[2],
  only = process.argv[3],
  wait = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0,
  n = 0;
const ok = (name, pass, got = '') => {
  n++;
  if (!pass) bad++;
  console.log(
    `${pass ? 'ok  ' : 'FAIL'} ${name}${pass ? '' : `   got: ${String(got).replace(/\s+/g, ' ').slice(0, 260)}`}`,
  );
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
const fresh = async (rich = true) => {
  const a = privateKeyToAccount(generatePrivateKey()).address;
  if (rich) await rpc('anvil_setBalance', [a, '0x56bc75e2d63100000']);
  await rpc('anvil_impersonateAccount', [a]);
  return a;
};
const short = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const browser = await puppeteer.launch({ channel: 'chrome', headless: true });
const fake = (o) => {
  const w = (window.__w ??= {}),
    me = (w[o.name] = { chain: '0x7a69', knows: true, asked: [], heard: [], ...o });
  const fail = (code, message) => {
      throw Object.assign(new Error(message), { code });
    },
    tell = (e, x) => me.heard.filter(([k]) => k === e).forEach(([, f]) => f(x));
  me.tell = tell;
  me.seen = () => (me.one ? me.shares.filter((a) => a === me.accounts[0]) : me.shares);
  const provider = {
    on(e, f) {
      me.heard.push([e, f]);
    },
    removeListener(e, f) {
      me.heard = me.heard.filter(([k, g]) => k !== e || g !== f);
    },
    async request({ method, params = [] }) {
      me.asked.push(method);
      if (method === 'eth_accounts') return me.seen();
      if (method === 'eth_requestAccounts') {
        if (me.hang) return new Promise(() => {});
        if (me.pending) fail(-32002, 'Already processing');
        if (me.refuse) fail(4001, 'User rejected');
        if (me.seen().length) return me.seen();
        me.shares = [me.accounts[0]];
        return me.shares;
      }
      if (method === 'wallet_requestPermissions') {
        if (me.simple) fail(-32601, 'not supported');
        if (me.refuse) fail(4001, 'User rejected');
        me.shares = [me.accounts[0]];
        tell('accountsChanged', me.shares);
        return [];
      }
      if (method === 'wallet_revokePermissions') {
        if (me.simple) fail(-32601, 'not supported');
        me.shares = [];
        tell('accountsChanged', []);
        return null;
      }
      if (method === 'eth_chainId') return me.chain;
      if (method === 'wallet_switchEthereumChain') {
        if (me.refuseChain) fail(4001, 'User rejected');
        if (!me.knows) fail(4902, 'Unknown chain');
        me.chain = params[0].chainId;
        return null;
      }
      if (method === 'wallet_addEthereumChain') {
        if (me.closed) fail(-32601, 'not supported');
        me.knows = true;
        return null;
      }
      if (method === 'eth_sendTransaction' && me.chain !== '0x7a69') fail(4901, 'wrong chain');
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
          info: { uuid: o.name, name: o.name, icon: o.icon ?? '', rdns: `test.${o.name}` },
          provider,
        }),
      }),
    );
  addEventListener('eip6963:requestProvider', say);
  say();
};
const start = async (wallets, path = '/wallet?chain=local') => {
  const context = await browser.createBrowserContext(),
    p = await context.newPage(),
    errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.setViewport({ width: 1280, height: 860 });
  for (const w of wallets) await p.evaluateOnNewDocument(fake, w);
  await p.goto(url + path, { waitUntil: 'load' });
  const text = () =>
      p.evaluate(
        () => (document.querySelector('.sign-in') ?? document.querySelector('main')).innerText,
      ),
    until = async (want, ms = 5000) => {
      for (let i = 0; i < ms / 50; i++) {
        const t = await text().catch(() => '');
        if (want instanceof RegExp ? want.test(t) : t.includes(want)) return true;
        await wait(50);
      }
      return false;
    };
  const tap = async (label, root = 'body') => {
    for (let i = 0; i < 50; i++) {
      if (
        await p.evaluate(
          (l, r) => {
            const b = [...document.querySelectorAll(`${r} button, ${r} a`)].find(
              (x) =>
                (x.innerText || x.textContent).trim().replace(/^.\n+/, '').startsWith(l) &&
                !x.disabled &&
                !x.closest('[inert]'),
            );
            b?.click();
            return Boolean(b);
          },
          label,
          root,
        )
      )
        return wait(80).then(() => true);
      await wait(50);
    }
    return false;
  };
  const inWallet = (name, f, ...a) =>
    p.evaluate(`(${f})(window.__w[${JSON.stringify(name)}], ...${JSON.stringify(a)})`);
  return {
    p,
    text,
    until,
    tap,
    inWallet,
    errors,
    end: async (name) => {
      ok(`${name}: no script errors`, !errors.length, errors);
      await context.close();
    },
  };
};
const jobs = {
  async 'old account'() {
    const [burner, old] = [await fresh(), await fresh(false)],
      s = await start([{ name: 'MetaMask', accounts: [burner, old], shares: [old] }]);
    await s.tap('MetaMask');
    ok(
      'shows the account it was given and its balance',
      await s.until(new RegExp(`${short(old)}[\\s\\S]*0 test BNB`)),
      await s.text(),
    );
    await s.tap('Use another account');
    ok(
      'the wallet can hand over another one',
      await s.until(new RegExp(`${short(burner)}[\\s\\S]*100 test BNB`)),
      await s.text(),
    );
    await s.tap(`Continue with ${short(burner)}`);
    ok(
      'and that one signs in',
      (await s.until('Create your PIN')) &&
        (await s.p.evaluate(
          (a) => document.querySelector('.who').textContent.includes(a),
          short(burner),
        )),
      await s.text(),
    );
    await s.p.evaluate(() =>
      [...document.querySelectorAll('button')]
        .find((b) => b.textContent.includes('Sign out'))
        .click(),
    );
    ok('signing out leads back', await s.until('Sign in'));
    await wait(200);
    ok(
      'and really disconnects',
      await s.inWallet('MetaMask', (w) => w.shares.length === 0 && w.heard.length === 0),
      await s.inWallet('MetaMask', (w) => JSON.stringify([w.shares, w.heard.length])),
    );
    ok('without a complaint', !/disconnected|locked/.test(await s.text()), await s.text());
    await s.end('old account');
  },
  async 'simple wallet'() {
    const [a, b] = [await fresh(), await fresh()],
      s = await start([
        { name: 'Coin', simple: true, one: true, accounts: [a, b], shares: [a, b] },
      ]);
    await s.tap('Coin');
    await s.until(short(a));
    await s.tap('Use another account');
    ok(
      'a wallet that cannot ask explains what to do',
      await s.until('pick another account there'),
      await s.text(),
    );
    await s.inWallet('Coin', (w) => {
      w.accounts.reverse();
      w.tell('accountsChanged', w.seen());
    });
    ok(
      'the other account shows up by itself',
      await s.until(`Continue with ${short(b)}`),
      await s.text(),
    );
    await s.tap('Continue');
    ok('and signs in', await s.until('Create your PIN'), await s.text());
    await s.inWallet('Coin', (w) => {
      w.accounts.reverse();
      w.tell('accountsChanged', w.seen());
    });
    ok(
      'switching later signs out and says why',
      await s.until(`You switched to ${short(a)}`),
      await s.text(),
    );
    await s.tap('Coin');
    await s.tap('Continue');
    ok('and you can go on', await s.until('Create your PIN'), await s.text());
    await s.inWallet('Coin', (w) => {
      w.tell('accountsChanged', []);
    });
    ok(
      'locking the wallet signs out and says why',
      await s.until('is locked or was disconnected'),
      await s.text(),
    );
    await s.end('simple wallet');
  },
  async 'no answer'() {
    const a = await fresh(),
      s = await start([
        { name: 'Slow', hang: true, accounts: [a], shares: [] },
        { name: 'Busy', pending: true, accounts: [a], shares: [] },
        { name: 'No', refuse: true, accounts: [a], shares: [] },
        { name: 'Good', accounts: [a], shares: [] },
      ]);
    await s.tap('Slow');
    ok(
      'says which wallet to open',
      (await s.until('Open Slow to continue')) && (await s.until('Nothing happening?')),
      await s.text(),
    );
    await s.tap('Cancel');
    ok(
      'waiting can be cancelled',
      await s.p.evaluate(() =>
        [...document.querySelectorAll('.sign-list button')].every((b) => !b.disabled),
      ),
      await s.text(),
    );
    await s.tap('Busy');
    ok(
      'an open request is explained',
      await s.until('Busy already has an open request'),
      await s.text(),
    );
    await s.tap('No');
    ok('a refusal is explained', await s.until('Request cancelled in No'), await s.text());
    await s.tap('Good');
    await s.tap('Continue with 0x');
    ok('another wallet still works', await s.until('Create your PIN'), await s.text());
    await s.inWallet('Busy', (w) => w.tell('accountsChanged', []));
    await wait(200);
    ok(
      'a wallet you do not use cannot sign you out',
      /Create your PIN/.test(await s.text()),
      await s.text(),
    );
    await s.end('no answer');
  },
  async network() {
    const a = await fresh(),
      s = await start([{ name: 'New', chain: '0x1', knows: false, accounts: [a], shares: [] }]);
    await s.tap('New');
    await s.tap('Continue with 0x');
    ok(
      'adds the network and goes there',
      (await s.until('Create your PIN')) && (await s.inWallet('New', (w) => w.chain === '0x7a69')),
      await s.text(),
    );
    await s.end('unknown network');
    const t = await start([
      { name: 'Closed', chain: '0x1', knows: false, closed: true, accounts: [a], shares: [] },
    ]);
    await t.tap('Closed');
    await t.tap('Continue with 0x');
    ok('a wallet without this network says so', await t.until('Closed cannot use'), await t.text());
    ok(
      'and you can go back',
      (await t.tap('Back')) && (await t.tap('Demo wallet')) && (await t.until('Wallet locked')),
      await t.text(),
    );
    await t.end('closed wallet');
    const r = await start([
      { name: 'Refuses', chain: '0x1', refuseChain: true, accounts: [a], shares: [] },
    ]);
    await r.tap('Refuses');
    await r.tap('Continue with 0x');
    ok(
      'refusing the network is explained',
      await r.until('Request cancelled in Refuses'),
      await r.text(),
    );
    await r.inWallet('Refuses', (w) => {
      w.refuseChain = false;
    });
    await r.tap('Continue with 0x');
    ok('and a second try works', await r.until('Create your PIN'), await r.text());
    await r.end('refused network');
  },
  async 'moved away'() {
    const a = await fresh(),
      s = await start([{ name: 'Rover', accounts: [a], shares: [] }]);
    await s.tap('Rover');
    await s.tap('Continue with 0x');
    await s.until('Create your PIN');
    const pin = async (six) => {
      await wait(300);
      for (const c of six) {
        await s.p.keyboard.press(c);
        await wait(25);
      }
      await wait(700);
    };
    await pin('274951');
    await pin('274951');
    await s.tap('Skip for now');
    await s.inWallet('Rover', (w) => {
      w.chain = '0x1';
    });
    await s.tap('Create account');
    ok(
      'goes back to the right network before it sends',
      (await s.until('Wallet locked', 12000)) &&
        (await s.inWallet('Rover', (w) => w.chain === '0x7a69')),
      await s.text(),
    );
    await pin('274951');
    await s.until('Balance');
    await wait(900);
    await s.tap('Add');
    await s.inWallet('Rover', (w) => {
      w.shares = [];
    });
    await s.tap('Get 10,000');
    ok('a forgotten account is explained', await s.until('no longer shares'), await s.text());
    await s.end('moved away');
  },
  async pay() {
    const [a, b] = [await fresh(), await fresh()],
      to = Buffer.from(b.slice(2), 'hex').toString('base64url'),
      s = await start([{ name: 'Payer', accounts: [a, b], shares: [a] }], `/pay?chain=local#${to}`);
    await s.tap('Payer');
    ok(
      'paying shows the account first',
      await s.until(`Continue with ${short(a)}`),
      await s.text(),
    );
    await s.tap('Continue');
    ok('and says who pays', await s.until(`Paying from ${short(a)}`), await s.text());
    await s.tap('Change');
    ok('it can be changed', await s.until('Connect any BNB Chain wallet'), await s.text());
    await s.tap('Payer');
    await s.tap('Continue');
    await s.until('Paying from');
    await s.inWallet('Payer', (w) => {
      w.tell('accountsChanged', [w.accounts[1]]);
    });
    ok('switching in the middle is explained', await s.until('You switched to'), await s.text());
    await s.end('pay');
  },
  async launch() {
    const s = await start(
      [
        {
          name: 'MetaMask',
          chain: '0x61',
          accounts: ['0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed'],
          shares: [],
        },
      ],
      '/launch',
    );
    if (await s.until('Launch Innerfold on', 1200)) {
      await s.tap('MetaMask');
      ok(
        'before the launch the account is shown first',
        await s.until('Continue with 0x5aAe'),
        await s.text(),
      );
      return s.end('launch');
    }
    ok(
      'the launch page shows the contract and no button to launch',
      (await s.until(/Innerfold is on[\s\S]*0x\w{40}/)) && !/MetaMask/.test(await s.text()),
      await s.text(),
    );
    await s.end('launch');
  },
};
await Promise.all(
  Object.entries(jobs)
    .filter(([k]) => !only || k === only)
    .map(([k, f]) => f().catch((e) => ok(k, false, e.message))),
);
console.log(bad ? `${bad} of ${n} to fix` : `all ${n} good`);
await browser.close();
process.exit(bad ? 1 : 0);
