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
export const LIMIT_WAIT = 3 * 86_400;
export const PIN_WAIT = 7 * 86_400;
export const NEVER: Micro = 2n ** 64n - 1n;
export const KEEP_LIMIT: Micro = NEVER - 1n;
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
  limit: Micro;
  spent: Micro;
  nextLimit: Micro;
  limitAt: Micro;
  fresh: number;
  freshOk: boolean;
  freshAt: number;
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
  limit: Micro;
  spent: Micro;
  nextLimit: Micro;
  limitAt: Micro;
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

  create(
    who: Address,
    pins: readonly number[],
    modes: readonly number[],
    guard: Address,
    limit: Micro = NEVER,
  ): void {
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
      limit,
      spent: 0n,
      nextLimit: 0n,
      limitAt: NEVER,
      fresh: 0,
      freshOk: false,
      freshAt: 0,
      day: 0,
      tries: 0,
      swept: 0,
    };
    this.world.members.push(who);
  }

  recover(who: Address, pin: number): void {
    const a = this.account(who);
    if (!a) throw new Plain('This wallet has no account yet.');
    a.fresh = pin;
    a.freshOk = true;
    a.freshAt = this.now() + PIN_WAIT;
    a.limitAt = NEVER;
  }

  visit(
    who: Address,
    input: {
      to: readonly Address[];
      pin: number;
      seat: number;
      amount: Micro;
      ask: Micro;
      reader: Address;
      note: Blob96;
    },
  ): Seen {
    const s = this.enter(who, input.pin);
    const paid = this.spend(who, s, input.amount);
    this.deal(input.to, who, 0n, input.seat, paid);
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
    input: {
      pin: number;
      step: number;
      newPin: number;
      amount: Micro;
      mode: number;
      limit: Micro;
      note: Blob96;
    },
  ): Seen {
    const s = this.enter(who, input.pin);
    const a = this.account(who)!;
    const real = s.me === 0;
    const target =
      s.me === NONE ? -1 : input.step === 0 ? s.me : real && input.step < BOXES ? input.step : -1;
    if (target >= 0 && input.newPin !== 0) a.pin[target] = input.newPin;
    if (real && target > 0) {
      const there = a.money[target]!;
      const all = s.money + there;
      const used = a.spent + (input.amount > there ? input.amount - there : 0n);
      if (input.amount <= all && used <= a.limit) {
        a.spent = used;
        s.money = all - input.amount;
        a.money[target] = input.amount;
      }
      if (input.mode !== 0) a.mode[target] = input.mode;
    }
    if (target === 0 && input.limit !== KEEP_LIMIT) {
      if (input.limit <= a.limit) {
        a.limit = input.limit;
        a.limitAt = NEVER;
      } else {
        a.nextLimit = input.limit;
        a.limitAt = BigInt(this.now() + LIMIT_WAIT);
      }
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
    const out = this.spend(who, s, input.amount);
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
    this.deal(to, from, amount, seat, amount);
  }

  private deal(to: readonly Address[], from: Address, open: Micro, seat: number, amount: Micro) {
    const lucky = seat >= 1 && seat < to.length ? seat : 0;
    for (const i of [1, 2, 3, 0]) this.give(to[i]!, from, open, i === lucky ? amount : 0n);
  }

  /** Takes an amount out of the open slot if its balance and the daily limit allow it. */
  private spend(who: Address, s: Session, want: Micro): Micro {
    const a = this.account(who)!;
    const used = a.spent + want;
    if (want > s.money || (s.me === 0 && used > a.limit)) return 0n;
    s.money -= want;
    if (s.me === 0) a.spent = used;
    return want;
  }

  private enter(who: Address, pin: number): Session {
    const a = this.account(who);
    if (!a) throw new Plain('This wallet has no account yet.');
    const now = this.now();
    const today = Math.floor(now / 86_400);
    if (a.day !== today) {
      a.day = today;
      a.tries = 0;
      a.spent = 0n;
    }
    if (a.tries >= TRIES)
      throw new Plain('Daily limit of 50 PIN entries reached. Try again tomorrow.');
    a.tries++;

    if (a.freshAt !== 0 && now >= a.freshAt) {
      if (a.freshOk) a.pin[0] = a.fresh;
      a.freshAt = 0;
    }
    if (a.limitAt <= BigInt(now)) {
      a.limit = a.nextLimit;
      a.limitAt = NEVER;
    }

    const hit = a.pin.indexOf(pin);
    if (a.freshAt !== 0 && hit === 0) a.freshOk = false;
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
      limit: real ? a.limit : 0n,
      spent: real ? a.spent : 0n,
      nextLimit: real ? a.nextLimit : 0n,
      limitAt: real ? a.limitAt : 0n,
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
