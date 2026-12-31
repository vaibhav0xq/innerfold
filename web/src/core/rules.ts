import type { Blob96 } from './notes';
import { bytes, toHex } from './random';
import { Plain, type Address, type Hex, type Micro } from './types';

/**
 * TypeScript port of Innerfold.sol on plaintext values. `scripts/compare-demo.mjs` checks both
 * against each other.
 */
export const BOXES = 3;
export const SHOWN = 5;
export const TRIES = 50;
export const QUIET = 86_400;
export const SMALL: Micro = 20_000_000n;
const NONE = 255;

export interface Account {
  born: number;
  guard: Address;
  pin: number[];
  money: Micro[];
  key: bigint[];
  mode: number[];
  quietUntil: number;
  tripped: number;
  spill: Micro;
  day: number;
  tries: number;
  swept: number;
}

export interface Arrival {
  from: Address;
  time: number;
  open: Micro;
  amount: Micro;
  box: number;
}

export interface Visit {
  time: number;
  kind: 'Visit' | 'Change' | 'Payout';
  to: readonly Address[];
  note: Blob96;
  ask: Micro;
  enough: boolean;
  reader: Address;
}

export interface World {
  accounts: Record<string, Account>;
  arrivals: Record<string, Arrival[]>;
  visits: Record<string, Visit[]>;
  members: Address[];
}

export interface Seen {
  index: number;
  money: Micro;
  key: bigint;
  fake: Micro;
  second: Micro;
  fakeKey: bigint;
  secondKey: bigint;
  fakeMode: number;
  secondMode: number;
  tripped: number;
  first: number;
  shown: Micro[];
}

interface Session {
  me: number;
  money: Micro;
  toReal: Micro;
}

export const empty = (): World => ({ accounts: {}, arrivals: {}, visits: {}, members: [] });
const id = (a: Address) => a.toLowerCase();
const freshKey = () => BigInt(toHex(bytes(16)));

export class Rules {
  /** `now` returns seconds, like block.timestamp. */
  constructor(
    readonly world: World,
    private readonly now: () => number,
  ) {}

  account(who: Address): Account | undefined {
    return this.world.accounts[id(who)];
  }

  arrivals(who: Address): Arrival[] {
    return (this.world.arrivals[id(who)] ??= []);
  }

  visits(who: Address): Visit[] {
    return (this.world.visits[id(who)] ??= []);
  }

  create(who: Address, pins: readonly number[], modes: readonly number[], guard: Address): void {
    if (this.account(who)) throw new Plain('This wallet already has an account.');
    const waiting = this.world.accounts[`waiting:${id(who)}`];
    delete this.world.accounts[`waiting:${id(who)}`];
    this.world.accounts[id(who)] = {
      born: this.now(),
      guard,
      pin: [...pins],
      money: [0n, 0n, 0n],
      key: [freshKey(), freshKey(), freshKey()],
      mode: [0, ...modes],
      quietUntil: 0,
      tripped: 0,
      spill: waiting?.spill ?? 0n,
      day: 0,
      tries: 0,
      swept: 0,
    };
    this.world.members.push(who);
  }

  visit(
    who: Address,
    input: {
      to: readonly Address[];
      pin: number;
      amounts: readonly Micro[];
      ask: Micro;
      reader: Address;
      note: Blob96;
    },
  ): Seen {
    const s = this.enter(who, input.pin);
    input.to.forEach((to, i) => {
      const amount = input.amounts[i]!;
      const paid = amount <= s.money ? amount : 0n;
      s.money -= paid;
      this.give(to, who, 0n, paid);
    });
    const enough = input.ask <= s.money;
    const seen = this.leave(who, s);
    return this.record(who, seen, {
      kind: 'Visit',
      to: input.to,
      note: input.note,
      ask: input.ask,
      enough,
      reader: input.reader,
    });
  }

  arrange(
    who: Address,
    input: { pin: number; step: number; newPin: number; amount: Micro; mode: number; note: Blob96 },
  ): Seen {
    const s = this.enter(who, input.pin);
    const a = this.account(who)!;
    const real = s.me === 0;
    const target =
      s.me === NONE ? -1 : input.step === 0 ? s.me : real && input.step < BOXES ? input.step : -1;
    if (target >= 0 && input.newPin !== 0) a.pin[target] = input.newPin;
    if (real && target > 0) {
      const all = s.money + a.money[target]!;
      if (input.amount <= all) {
        s.money = all - input.amount;
        a.money[target] = input.amount;
      }
      if (input.mode !== 0) a.mode[target] = input.mode;
    }
    const seen = this.leave(who, s);
    return this.record(who, seen, {
      kind: 'Change',
      to: [],
      note: input.note,
      ask: 0n,
      enough: false,
      reader: who,
    });
  }

  takeOut(
    who: Address,
    input: { pin: number; amount: Micro; to: Address; note: Blob96 },
  ): Seen & { out: Micro } {
    const s = this.enter(who, input.pin);
    const out = input.amount <= s.money ? input.amount : 0n;
    s.money -= out;
    const seen = this.leave(who, s);
    return {
      ...this.record(who, seen, {
        kind: 'Payout',
        to: [input.to],
        note: input.note,
        ask: 0n,
        enough: false,
        reader: who,
      }),
      out,
    };
  }

  add(from: Address, amount: Micro, to: readonly Address[], seat: number): void {
    const lucky = seat >= 1 && seat < to.length ? seat : 0;
    for (const i of [1, 2, 3, 0]) this.give(to[i]!, from, amount, i === lucky ? amount : 0n);
  }

  private enter(who: Address, pin: number): Session {
    const a = this.account(who);
    if (!a) throw new Plain('This wallet has no account yet.');
    const now = this.now();
    const today = Math.floor(now / 86_400);
    if (a.day !== today) {
      a.day = today;
      a.tries = 0;
    }
    if (a.tries >= TRIES)
      throw new Plain('Daily limit of 50 PIN entries reached. Try again tomorrow.');
    a.tries++;

    const hit = a.pin.indexOf(pin);
    const quiet = a.quietUntil > now;
    if (hit > 0 && a.mode[hit] === 2) {
      a.quietUntil = now + QUIET;
      a.tripped = now;
    }
    const me = hit < 0 || (hit === 0 && quiet) ? NONE : hit;
    const s: Session = { me, money: me === NONE ? 0n : a.money[me]!, toReal: 0n };
    if (me === 0) s.money += a.spill;
    else s.toReal += a.spill;
    a.spill = 0n;
    const all = this.arrivals(who);
    for (let i = a.swept; i < all.length; i++) {
      const x = all[i]!;
      x.box = x.amount <= SMALL && me !== NONE ? me : 0;
      if (x.box === me) s.money += x.amount;
      else s.toReal += x.amount;
    }
    a.swept = all.length;
    return s;
  }

  private leave(who: Address, s: Session): Omit<Seen, 'index'> {
    const a = this.account(who)!;
    a.money[0]! += s.toReal;
    if (s.me !== NONE) a.money[s.me] = s.money;
    const real = s.me === 0;
    const first = Math.max(0, a.swept - SHOWN);
    return {
      money: s.money,
      key: s.me === NONE ? 0n : a.key[s.me]!,
      fake: real ? a.money[1]! : 0n,
      second: real ? a.money[2]! : 0n,
      fakeKey: real ? a.key[1]! : 0n,
      secondKey: real ? a.key[2]! : 0n,
      fakeMode: real ? a.mode[1]! : 0,
      secondMode: real ? a.mode[2]! : 0,
      tripped: real ? a.tripped : 0,
      first,
      shown: this.arrivals(who)
        .slice(first, a.swept)
        .map((x) => (x.box === s.me ? x.amount : 0n)),
    };
  }

  private record(who: Address, seen: Omit<Seen, 'index'>, visit: Omit<Visit, 'time'>): Seen {
    const all = this.visits(who);
    all.push({ time: this.now(), ...visit });
    return { index: all.length - 1, ...seen };
  }

  private give(to: Address, from: Address, open: Micro, amount: Micro): void {
    const all = this.arrivals(to);
    const a = this.account(to);
    // Payments to addresses without an account wait until they join.
    const swept = a?.swept ?? 0;
    if (all.length - swept === SHOWN) {
      if (a) a.spill += amount;
      else (this.world.accounts[`waiting:${id(to)}`] ??= { spill: 0n } as Account).spill += amount;
      return;
    }
    all.push({ from, time: this.now(), open, amount, box: 0 });
  }
}

// Serialized with BigInt support for localStorage.
export const freeze = (w: unknown): string =>
  JSON.stringify(w, (_, v: unknown) => (typeof v === 'bigint' ? `${v}n` : v));
export const thaw = <T>(text: string): T =>
  JSON.parse(text, (_, v: unknown) =>
    typeof v === 'string' && /^\d+n$/.test(v) ? BigInt(v.slice(0, -1)) : v,
  ) as T;
export const fakeHandle = (): Hex => toHex(bytes(32));
