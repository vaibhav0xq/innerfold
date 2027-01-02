import { getAddress } from 'viem';
import { privateKeyToAddress } from 'viem/accounts';
import { KEEP_LIMIT } from './ledger';
import type { ArrangeInput, Ledger, RawArrival, RawView, RawVisit, VisitInput } from './ledger';
import { NOTE, noise, seal } from './notes';
import { Rules, TRIES, empty, fakeHandle, freeze, thaw, type World } from './rules';
import { usd } from './money';
import { START_LIMIT } from './types';
import type { Address, Hex, Micro, OnStage, Stage, Wallet } from './types';

/** In-memory ledger that follows the contract rules. Used by the demo wallet. */
export const DEMO_ME: Address = getAddress('0x7F3c0B1b7dA24b41C8f1b5cE0e2d6a93F0E2A91C');
export const DEMO_PIN = '258013';
export const DEMO_FAKE = '111111';

const people: Record<string, Address> = {
  Nina: '0x3aE1f4D0c5B9a27e6F81D4c2b0A9E7f35C6d8B12',
  'Studio Nine': '0x91Bd07C3e8A5f64D2c1B9E0a7F3d5C8b46E2f0A9',
  Arjun: '0xC40f9A6b2D8e71F5a3C0d9B4E6f2A8c17D5b3E04',
  Meera: '0x5D27b8E1f0C6a94B3e7D2F8c5A1b0E9d63F4c7A8',
  'Office rent': '0xE86c1D5a9F3b07C2d4E8A6f1B9c0D7e25A3f4B61',
  Laptop: '0x08F5e3B7a1D9c62E4b0F8d3A5C7e1B9f60D2a4C5',
  Coffee: '0xb719D0e4F6A2c85B1d3E7f9C0a4B6D8e52F1c3A7',
};
export const nameOf = (a: Address | null): string | null =>
  a
    ? (Object.entries(people).find(([, x]) => x.toLowerCase() === a.toLowerCase())?.[0] ?? null)
    : null;
export const contacts = ['Nina', 'Arjun', 'Meera', 'Studio Nine'].map((name) => ({
  name,
  address: getAddress(people[name]!),
}));

interface Saved {
  world: World;
  dollars: Micro;
  /** Clock offset in seconds. */
  ahead: number;
  sealed: Hex[];
}

const PLACE = 'innerfold.demo.4';
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
const real = () => Math.floor(Date.now() / 1000);

export class DemoLedger implements Ledger {
  readonly kind = 'demo';
  readonly me = DEMO_ME;
  readonly walletName = 'Demo wallet';
  readonly asks = false;
  /** Multiplier for simulated latency. */
  constructor(private readonly pace = 1) {}

  /** State is loaded and saved on every call so several tabs stay in sync. */
  private async with<T>(work: (rules: Rules, saved: Saved) => T, change = true): Promise<T> {
    const saved = await load();
    const out = work(new Rules(saved.world, () => real() + saved.ahead), saved);
    if (change) store(saved);
    return out;
  }

  private async steps(on: OnStage, stages: [Stage, number][]): Promise<void> {
    for (const [stage, ms] of stages) {
      on(stage);
      await pause(ms * this.pace);
    }
  }

  warm(): void {
    void load();
  }

  account() {
    return this.with((r) => {
      const a = r.account(this.me);
      const today = Math.floor(Date.now() / 86_400_000);
      return {
        born: a?.born ?? 0,
        triesLeft: TRIES - (a && a.day >= today ? a.tries : 0),
        pinAt: (a?.freshAt ?? 0) * 1000,
      };
    }, false);
  }

  members() {
    return this.with((r) => [...r.world.members], false);
  }

  visits(): Promise<RawVisit[]> {
    return this.with(
      (r) =>
        r.visits(this.me).map((v) => ({
          time: v.time * 1000,
          kind: v.kind,
          to: v.to,
          note: v.note,
          sealed: v.note[2],
        })),
      false,
    );
  }

  arrivals(): Promise<RawArrival[]> {
    return this.with(
      (r, s) =>
        r.arrivals(this.me).map((a, i) => ({
          from: a.from,
          time: a.time * 1000,
          open: a.open,
          sealed: (s.sealed[i] ??= fakeHandle()),
        })),
      false,
    );
  }

  async create(
    input: { pins: readonly number[]; modes: readonly number[]; limit: Micro; guard: Address },
    on: OnStage,
  ) {
    await this.steps(on, [
      ['seal', 350],
      ['chain', 450],
    ]);
    await this.with((r) => r.create(this.me, input.pins, input.modes, input.guard, input.limit));
  }

  private async look(
    on: OnStage,
    work: (r: Rules, s: Saved) => ReturnType<Rules['visit']>,
  ): Promise<RawView> {
    await this.steps(on, [
      ['seal', 220],
      ['chain', 260],
      ['read', 160],
    ]);
    const seen = await this.with(work);
    return { ...seen, tripped: seen.tripped * 1000 };
  }

  visit(input: VisitInput, on: OnStage) {
    return this.look(on, (r) => r.visit(this.me, input));
  }

  arrange(input: ArrangeInput, on: OnStage) {
    return this.look(on, (r) => r.arrange(this.me, input));
  }

  takeOut(input: { pin: number; amount: Micro; to: Address; note: RawVisit['note'] }, on: OnStage) {
    return this.look(on, (r, s) => {
      const { out, ...seen } = r.takeOut(this.me, input);
      if (input.to.toLowerCase() === this.me.toLowerCase()) s.dollars += out;
      return seen;
    });
  }

  async add(input: { amount: Micro; to: readonly Address[]; seat: number }, on: OnStage) {
    await this.steps(on, [
      ['seal', 220],
      ['chain', 420],
    ]);
    await this.with((r, s) => {
      s.dollars -= input.amount;
      r.add(this.me, input.amount, input.to, input.seat);
    });
  }

  async setGuard(guard: Address, on: OnStage) {
    await this.steps(on, [['chain', 420]]);
    await this.with((r) => {
      r.account(this.me)!.guard = guard;
    });
  }

  async recover(pin: number, on: OnStage) {
    await this.steps(on, [
      ['seal', 220],
      ['chain', 420],
    ]);
    await this.with((r) => r.recover(this.me, pin));
  }

  unpaid() {
    return false;
  }

  async finish() {}

  wallet(): Promise<Wallet> {
    return this.with((_, s) => ({ dollars: s.dollars, fuel: true }), false);
  }

  async faucet(on: OnStage) {
    await this.steps(on, [['chain', 420]]);
    await this.with((_, s) => {
      s.dollars += usd(10_000);
    });
  }

  /** Simulates an incoming private payment. */
  async receive(name: string, amount: Micro) {
    await this.with((r) => {
      const to = [people['Office rent']!, this.me, people['Laptop']!, people['Coffee']!];
      r.visit(people[name]!, {
        to,
        pin: 1,
        seat: 1,
        amount: amount,
        ask: 0n,
        reader: this.me,
        note: noise(),
      });
    });
  }

  /** Advances the demo clock by one day. */
  async tomorrow() {
    await this.with((_, s) => {
      s.ahead += 86_400;
    });
  }

  /** True when `pin` is the real PIN and the silent alarm is hiding the account. */
  static async hidden(pin: string): Promise<boolean> {
    const { world, ahead } = await load();
    const a = world.accounts[DEMO_ME.toLowerCase()];
    return a !== undefined && a.pin[0] === Number(pin) && a.quietUntil > real() + ahead;
  }

  /** Simulates a payment from an external wallet. */
  static async pay(amount: Micro) {
    const saved = await load();
    const from = people.Arjun!;
    new Rules(saved.world, () => real() + saved.ahead).add(
      from,
      amount,
      [people.Meera!, DEMO_ME, people.Nina!, people['Studio Nine']!],
      1,
    );
    store(saved);
  }

  static async letter(me: Address, index: number, secret: Hex) {
    const { world } = await load();
    const v = world.visits[me.toLowerCase()]?.[index];
    if (!v || v.reader.toLowerCase() !== privateKeyToAddress(secret).toLowerCase()) return null;
    return { atLeast: v.ask, enough: v.enough, time: v.time * 1000 };
  }

  static async alarm(me: Address, secret: Hex) {
    const { world } = await load();
    const a = world.accounts[me.toLowerCase()];
    if (!a || a.guard.toLowerCase() !== privateKeyToAddress(secret).toLowerCase()) return null;
    return a.tripped * 1000;
  }

  /** Returns the current demo PINs. */
  static async pins(): Promise<[string, string]> {
    const { world } = await load();
    const pin = world.accounts[DEMO_ME.toLowerCase()]?.pin ?? [0, 0];
    return [String(pin[0]).padStart(6, '0'), String(pin[1]).padStart(6, '0')];
  }

  static reset() {
    try {
      localStorage.removeItem(PLACE);
    } catch {}
    memory = null;
  }
}

let memory: Saved | null = null;
let making: Promise<Saved> | null = null;

async function load(): Promise<Saved> {
  try {
    const text = localStorage.getItem(PLACE);
    if (text) return thaw<Saved>(text);
  } catch {}
  if (memory) return memory;
  making ??= story().then((s) => {
    store(s);
    making = null;
    return s;
  });
  return making;
}

function store(saved: Saved): void {
  memory = saved;
  try {
    localStorage.setItem(PLACE, freeze(saved));
  } catch {}
}

/** Seeds 40 days of history. Ends with $184,300 in the real account and $48 in the decoy. */
async function story(): Promise<Saved> {
  let clock = 0;
  const world = empty();
  const r = new Rules(world, () => clock);
  const at = (days: number, hour: number) => {
    clock = Math.floor(new Date().setHours(0, 0, 0, 0) / 1000) - days * 86_400 + hour * 3600;
  };
  const p = people;
  const pay = { ask: 0n, reader: DEMO_ME };
  const me = Number(DEMO_PIN);
  const fake = Number(DEMO_FAKE);

  at(40, 9);
  for (const address of Object.values(p)) {
    r.create(address, [1, 2, 3], [0, 0], DEMO_ME);
    r.add(address, usd(400_000), [address, address, address, address], 0);
  }
  at(26, 11);
  r.create(DEMO_ME, [me, fake, 9_000_001], [1, 0], DEMO_ME);
  r.add(DEMO_ME, usd(120_000), [p.Meera!, DEMO_ME, p.Laptop!, p.Coffee!], 1);
  const { key, fakeKey } = r.visit(DEMO_ME, {
    to: [p.Nina!, p.Coffee!, p.Arjun!, p.Meera!],
    pin: me,
    seat: 0,
    amount: 0n,
    ...pay,
    note: noise(),
  });
  const line = (
    kind: 1 | 5,
    amount: number,
    label = '',
    seat = 0,
    got: { index: number; amount: Micro }[] = [],
    k = key,
  ) => seal({ kind, amount: usd(amount), label, seat, got }, k);
  at(26, 12);
  r.arrange(DEMO_ME, {
    pin: me,
    step: 1,
    newPin: 0,
    amount: usd(60),
    mode: 0,
    limit: KEEP_LIMIT,
    note: await line(NOTE.opening, 60, '', 0, [], fakeKey),
  });
  at(19, 10);
  r.visit(DEMO_ME, {
    to: [p.Arjun!, p['Office rent']!, p.Nina!, p.Coffee!],
    pin: me,
    seat: 1,
    amount: usd(1_200),
    ...pay,
    note: await line(NOTE.paid, 1_200, 'Office rent', 1, [{ index: 0, amount: usd(120_000) }]),
  });
  at(15, 16);
  r.visit(p['Studio Nine']!, {
    to: [p.Laptop!, p.Meera!, DEMO_ME, p.Arjun!],
    pin: 1,
    seat: 2,
    amount: usd(14_000),
    ...pay,
    note: noise(),
  });
  at(12, 14);
  r.add(DEMO_ME, usd(50_000), [DEMO_ME, p.Nina!, p.Coffee!, p['Studio Nine']!], 0);
  at(12, 15);
  r.visit(DEMO_ME, {
    to: [p.Meera!, p.Nina!, p.Coffee!, p['Studio Nine']!],
    pin: me,
    seat: 0,
    amount: 0n,
    ...pay,
    note: noise(),
  });
  at(9, 18);
  r.visit(DEMO_ME, {
    to: [p.Coffee!, p.Meera!, p.Laptop!, p.Arjun!],
    pin: fake,
    seat: 0,
    amount: usd(4),
    ...pay,
    note: await line(NOTE.paid, 4, 'Coffee', 0, [], fakeKey),
  });
  at(7, 13);
  r.visit(DEMO_ME, {
    to: [p.Nina!, p.Coffee!, p.Laptop!, p['Office rent']!],
    pin: me,
    seat: 2,
    amount: usd(940),
    ...pay,
    note: await line(NOTE.paid, 940, 'Laptop', 2, [
      { index: 1, amount: usd(14_000) },
      { index: 2, amount: usd(50_000) },
    ]),
  });
  at(3, 20);
  r.visit(DEMO_ME, {
    to: [p.Meera!, p.Arjun!, p.Coffee!, p.Nina!],
    pin: fake,
    seat: 1,
    amount: usd(8),
    ...pay,
    note: await line(NOTE.paid, 8, 'Lunch', 1, [], fakeKey),
  });
  at(1, 17);
  r.visit(p.Nina!, {
    to: [DEMO_ME, p.Laptop!, p['Office rent']!, p.Meera!],
    pin: 1,
    seat: 0,
    amount: usd(2_500),
    ...pay,
    note: noise(),
  });
  // Set last, because the history has larger payments.
  world.accounts[DEMO_ME.toLowerCase()]!.limit = START_LIMIT;
  world.accounts[DEMO_ME.toLowerCase()]!.guard = '0x0000000000000000000000000000000000000000';
  return { world, dollars: usd(25_000), ahead: 0, sealed: [] };
}
