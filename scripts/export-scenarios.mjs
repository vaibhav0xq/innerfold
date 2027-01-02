// Records random sequences on web/src/core/rules.ts for the Python replay in audit/.

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const web = path.join(root, 'web');
const require = createRequire(path.join(web, 'package.json'));
const { createServer } = await import(pathToFileURL(require.resolve('vite')));
const vite = await createServer({
  root: web,
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: 'custom',
  logLevel: 'error',
  optimizeDeps: { noDiscovery: true, include: [] },
});
const { Rules, empty } = await vite.ssrLoadModule('/src/core/rules.ts');

let seed = 20270101;
const below = (n) => (seed = (seed * 48271) % 2147483647) % n;
const pick = (list) => list[below(list.length)];
const PEOPLE = ['ann', 'ben', 'cas', 'dov'];
const PINS = [274951, 880011, 605040];
const DOLLARS = [0, 1, 19, 20, 21, 300, 5000];
const KEEP = 2n ** 64n - 1n;
const KEEP_LIMIT = KEEP - 1n;
const NOTE = ['0x', '0x', '0x'];

const view = (s) => ({
  balance: s.money,
  decoy: s.fake,
  second: s.second,
  decoy_mode: s.fakeMode,
  second_mode: s.secondMode,
  tripped: s.tripped,
  limit: s.limit,
  spent: s.spent,
  next_limit: s.nextLimit,
  limit_at: s.limitAt,
  first: s.first,
  shown: s.shown,
});

const record = () => {
  let now = 1_700_000_000;
  const rules = new Rules(empty(), () => now);
  const calls = [];
  for (const who of PEOPLE) {
    const modes = [1 + below(2), below(3)];
    const limit = below(2) ? KEEP : 500_000_000n;
    rules.create(who, PINS, modes, 'none', limit);
    calls.push({ do: 'create', now, who, pins: PINS, modes, limit });
  }
  for (let i = 0; i < 60; i++) {
    now += pick([1, 600, 86_400]);
    const who = pick(PEOPLE);
    const pin = pick([...PINS, PINS[0], 123987]);
    const amount = BigInt(pick(DOLLARS)) * 1_000_000n;
    const to = Array.from({ length: 4 }, () => pick(PEOPLE));
    const base = { now, who };
    if (below(25) === 0) {
      rules.recover(who, PINS[0]);
      calls.push({ ...base, do: 'recover', pin: PINS[0] });
      continue;
    }
    switch (below(4)) {
      case 0: {
        const seat = below(6);
        rules.add(who, amount, to, seat);
        calls.push({ ...base, do: 'add', amount, to, seat });
        break;
      }
      case 1: {
        const seat = below(6);
        const ask = BigInt(pick(DOLLARS)) * 1_000_000n;
        const seen = rules.visit(who, { to, pin, seat, amount, ask, reader: who, note: NOTE });
        const { enough } = rules.visits(who).at(-1);
        calls.push({ ...base, do: 'visit', pin, to, seat, amount, ask, enough, view: view(seen) });
        break;
      }
      case 2: {
        const input = {
          pin,
          step: below(3),
          newPin: 0,
          amount: below(3) ? amount : KEEP,
          mode: below(3),
          limit: below(2) ? KEEP_LIMIT : pick([amount, 500_000_000n, KEEP]),
          note: NOTE,
        };
        const { note, ...rest } = input;
        calls.push({ ...base, do: 'arrange', ...rest, view: view(rules.arrange(who, input)) });
        break;
      }
      default: {
        const { out, ...seen } = rules.takeOut(who, { pin, amount, to: who, note: NOTE });
        calls.push({ ...base, do: 'takeOut', pin, amount, out, view: view(seen) });
      }
    }
  }
  return calls;
};

// Amounts exceed 2^53, so write them as plain integers instead of JSON strings.
const json = JSON.stringify(Array.from({ length: 25 }, record), (_, v) =>
  typeof v === 'bigint' ? `#${v}#` : v,
).replace(/"#(\d+)#"/g, '$1');
fs.writeFileSync(path.join(root, 'audit/fixtures/scenarios.json'), json + '\n');
await vite.close();
