// Runs a random sequence on the demo rules and the contract and compares every result.
// Usage: node scripts/compare-demo.mjs [moves] [seed]

import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
const web = path.join(path.dirname(fileURLToPath(import.meta.url)), '../web'),
  need = createRequire(path.join(web, 'package.json')),
  load = (m) => import(pathToFileURL(need.resolve(m)));
const moves = +(process.argv[2] ?? 60);
let seed = +(process.argv[3] ?? Date.now() % 1e6);
console.log('seed', seed);
const dice = (n) => {
  seed = (seed * 48271) % 2147483647;
  return seed % n;
};
globalThis.location = { search: '?chain=local', origin: '' };
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => store.get(k) ?? null,
  setItem: (k, v) => store.set(k, v),
  removeItem: (k) => store.delete(k),
};
const { createServer } = await load('vite'),
  vite = await createServer({
    root: web,
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: 'custom',
    logLevel: 'error',
    optimizeDeps: { noDiscovery: true, include: [] },
  });
globalThis.self = globalThis;
globalThis.Worker = class {
  constructor() {
    this.up = vite.ssrLoadModule('/src/core/fhe.worker.ts').then(() => {
      globalThis.postMessage = (data) => this.onmessage({ data });
    });
  }
  postMessage(data) {
    void this.up.then(() => globalThis.onmessage({ data }));
  }
  terminate() {}
};
const at = (f) => vite.ssrLoadModule(`/src/core/${f}.ts`),
  { ChainLedger } = await at('chain'),
  { Rules, empty } = await at('rules'),
  { place } = await at('places'),
  { noise } = await at('notes');
const { createWalletClient, http } = await load('viem'),
  { privateKeyToAccount, generatePrivateKey } = await load('viem/accounts'),
  here = place(),
  rpc = (method, params) => here.client.request({ method, params });
const make = async () => {
  const account = privateKeyToAccount(generatePrivateKey());
  await rpc('anvil_setBalance', [account.address, '0x56bc75e2d63100000']);
  return new ChainLedger(
    here,
    createWalletClient({ account, chain: here.chain, transport: http(here.rpc[0]) }),
    'test',
    false,
  );
};
let clock = 0;
const rules = new Rules(empty(), () => clock),
  people = [await make(), await make()],
  strangers = [0, 1].map(() => privateKeyToAccount(generatePrivateKey()).address),
  quiet = () => {};
const tick = async () => {
    clock = Number((await here.client.getBlock()).timestamp);
  },
  PINS = [258013, 111111, 222222, 904417, 258013],
  U = 1_000_000n,
  KEEP = 0xffff_ffff_ffff_ffffn;
for (const [i, p] of people.entries()) {
  const input = {
    pins: [258013, 111111, 222222],
    modes: i ? [1, 2] : [2, 0],
    limit: i ? KEEP : 3_000n * U,
    guard: '0x0000000000000000000000000000000000000000',
  };
  await p.create(input, quiet);
  await tick();
  rules.create(p.me, input.pins, input.modes, input.guard, input.limit);
  await p.faucet(quiet);
  await rpc('anvil_setBalance', [p.me, '0x56bc75e2d63100000']);
  for (let k = 0; k < 9; k++) await p.faucet(quiet);
}
const seats = () =>
    Array.from({ length: 4 }, () => [people[0].me, people[1].me, ...strangers][dice(4)]),
  small = (n) => BigInt(dice(n * 100)) * 10_000n;
let checked = 0,
  bad = 0;
const names = {};
for (let m = 0; m < moves; m++) {
  if (dice(5) === 0) {
    await rpc('evm_increaseTime', [dice(30 * 3600)]);
    await rpc('evm_mine', []);
  }
  const p = people[dice(2)],
    pin = PINS[dice(5)],
    what = dice(10),
    note = noise();
  let real = null,
    demo = null,
    name = '';
  if (what < 2) {
    name = 'add';
    const input = { amount: dice(3) ? small(9000) : small(30), to: seats(), seat: dice(4) };
    await p.add(input, quiet);
    await tick();
    rules.add(p.me, input.amount, input.to, input.seat);
  } else if (what < 6) {
    name = 'visit';
    const input = {
      to: seats(),
      pin,
      seat: dice(6),
      amount: [0n, small(25), small(6000), KEEP - BigInt(dice(1000))][dice(4)],
      ask: small(9000),
      reader: strangers[0],
      note,
    };
    real = await p.visit(input, quiet);
    await tick();
    demo = rules.visit(p.me, input);
  } else if (what < 8) {
    name = 'change';
    const input = {
      pin,
      step: dice(4),
      newPin: 0,
      amount: dice(3) ? small(3000) : KEEP,
      mode: dice(3),
      limit: [KEEP - 1n, KEEP - 1n, small(3000), KEEP][dice(4)],
      note,
    };
    real = await p.arrange(input, quiet);
    await tick();
    demo = rules.arrange(p.me, input);
  } else if (what === 8) {
    name = 'recover';
    const fresh = PINS[dice(5)];
    await p.recover(fresh, quiet);
    await tick();
    rules.recover(p.me, fresh);
  } else {
    name = 'payout';
    const input = { pin, amount: small(2000), to: strangers[1], note };
    real = await p.takeOut(input, quiet);
    const blocks = await here.client.getBlockNumber();
    clock = Number((await here.client.getBlock({ blockNumber: blocks - 1n })).timestamp);
    demo = rules.takeOut(p.me, input);
  }
  names[name] = (names[name] ?? 0) + 1;
  if (!real) continue;
  const flat = (v) => ({
    index: v.index,
    money: v.money,
    fake: v.fake,
    second: v.second,
    fakeMode: v.fakeMode,
    secondMode: v.secondMode,
    tripped: v.tripped,
    limit: v.limit,
    spent: v.spent,
    nextLimit: v.nextLimit,
    limitAt: v.limitAt,
    first: v.first,
    shown: v.shown.join(),
    key: v.key !== 0n,
    fakeKey: v.fakeKey !== 0n,
  });
  const a = flat(real),
    b = flat({ ...demo, tripped: demo.tripped * 1000 });
  for (const k of Object.keys(a)) {
    checked++;
    if (a[k] !== b[k]) {
      bad++;
      console.log(
        `move ${m} ${name} pin ${pin}: ${k} is ${a[k]} on the chain and ${b[k]} in the demo`,
      );
    }
  }
  if (bad > 6) break;
}
console.log(
  `${moves} moves ${JSON.stringify(names)}, ${checked} answers compared, ${bad} different`,
);
await vite.close();
process.exit(bad ? 1 : 0);
