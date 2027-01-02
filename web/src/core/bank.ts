import { generatePrivateKey, privateKeyToAddress } from 'viem/accounts';
import {
  KEEP,
  KEEP_LIMIT,
  NEVER,
  NOBODY,
  SEATS,
  type Ledger,
  type RawArrival,
  type RawView,
  type RawVisit,
} from './ledger';
import { letterLink, watchLink } from './links';
import { MOST_GOT, NOTE, noise, seal, unseal, type Blob96, type Got, type Note } from './notes';
import { below, bytes, deadPin, shuffle, toHex } from './random';
import {
  LIMIT_WAIT,
  PIN_WAIT,
  Plain,
  START_LIMIT,
  WAIT,
  type Address,
  type Bank,
  type Box,
  type Change,
  type Entry,
  type FakeBox,
  type Hex,
  type Limit,
  type Micro,
  type OnStage,
  type Opened,
  type Outside,
  type Setup,
  type Wallet,
} from './types';

const digits = (pin: string): number => {
  if (!/^\d{6}$/.test(pin)) throw new Plain('PIN must have 6 digits.');
  return Number(pin);
};
const same = (a: string | null, b: string | null) => a?.toLowerCase() === b?.toLowerCase();

const orNone = (limit: Micro): Micro | null => (limit === NEVER ? null : limit);

const realLimit = (view: RawView): Limit => ({
  amount: orNone(view.limit),
  used: view.spent,
  next:
    view.limitAt === NEVER
      ? null
      : { amount: orNone(view.nextLimit), at: Number(view.limitAt) * 1000 },
});

/** Applies the contract's rules to the notes of a decoy, so its setting behaves the same. */
function decoyLimit(book: { visit: RawVisit; note: Note }[], now: number): Limit {
  let amount: Micro | null = START_LIMIT;
  let next: Limit['next'] = null;
  const settle = (time: number) => {
    if (next && next.at <= time) [amount, next] = [next.amount, null];
  };
  const day = (time: number) => Math.floor(time / 86_400_000);
  let used = 0n;
  for (const { visit, note } of book) {
    settle(visit.time);
    if (note.kind === NOTE.limit) {
      const want = orNone(note.amount);
      if (amount === null || (want !== null && want <= amount)) [amount, next] = [want, null];
      else next = { amount: want, at: visit.time + LIMIT_WAIT };
    } else if ((note.kind === NOTE.paid || note.kind === NOTE.out) && day(visit.time) === day(now))
      used += note.amount;
  }
  settle(now);
  return { amount, used, next };
}

/**
 * Stores one 96-byte note per account in localStorage. Holds an encrypted note or random bytes,
 * which are indistinguishable.
 */
class Slip {
  constructor(private readonly name: string) {}

  /** Returns the stored note and replaces it with random bytes. */
  take(): Blob96 {
    let slip: Blob96 | null = null;
    try {
      const raw = JSON.parse(localStorage.getItem(this.name) ?? 'null') as Hex[] | null;
      if (raw?.length === 3 && raw.every((x) => /^0x[0-9a-f]{64}$/.test(x)))
        slip = [raw[0]!, raw[1]!, raw[2]!];
    } catch {}
    this.leave(noise());
    return slip ?? noise();
  }

  leave(slip: Blob96): void {
    try {
      localStorage.setItem(this.name, JSON.stringify(slip));
    } catch {}
  }
}

export class InnerfoldBank implements Bank {
  readonly kind;
  readonly me: Address;
  readonly walletName: string;
  readonly asks: boolean;
  private readonly slip: Slip;
  /** Decrypted state of the current session. Cleared on lock. */
  private open_: {
    key: bigint;
    fakeKey: bigint;
    secondKey: bigint;
    money: Micro;
    fake: Micro;
    second: Micro;
    got: Got[];
    limit: Limit;
  } | null = null;

  constructor(private readonly ledger: Ledger) {
    this.kind = ledger.kind;
    this.me = ledger.me;
    this.walletName = ledger.walletName;
    this.asks = ledger.asks;
    this.slip = new Slip(`innerfold.slip.${ledger.kind}.${ledger.me.toLowerCase()}`);
  }

  warm(): void {
    this.ledger.warm();
    // The first secp256k1 key in a page is slow to generate, so warm it up here.
    setTimeout(() => privateKeyToAddress(generatePrivateKey()), 0);
  }

  /** Ends the session. `forget` also revokes the site permission in the wallet. */
  close(forget: boolean): void {
    this.forget();
    this.ledger.close?.(forget);
  }

  forget(): void {
    this.open_ = null;
  }

  async joined(): Promise<boolean> {
    return (await this.ledger.account()).born > 0;
  }

  async join(setup: Setup, on: OnStage): Promise<string | null> {
    const secret = setup.watch ? generatePrivateKey() : null;
    if (setup.fakePin === setup.pin) throw new Plain('PINs must be different from each other.');
    await this.ledger.create(
      {
        pins: [digits(setup.pin), setup.fakePin ? digits(setup.fakePin) : deadPin(), deadPin()],
        modes: [setup.fakePin ? (setup.alarm ? 2 : 1) : 0, 0],
        limit: setup.limit ?? NEVER,
        guard: secret ? privateKeyToAddress(secret) : NOBODY,
      },
      on,
    );
    return secret ? watchLink(this.me, secret, this.kind === 'demo') : null;
  }

  async open(pin: string, on: OnStage): Promise<Opened> {
    const to = await this.crowd([]);
    const view = await this.ledger.visit(
      {
        to,
        pin: digits(pin),
        seat: 0,
        amount: 0n,
        ask: 0n,
        reader: this.stranger(),
        note: this.slip.take(),
      },
      on,
    );
    return this.read(view);
  }

  async pay(pin: string, to: Address, amount: Micro, label: string, on: OnStage): Promise<Opened> {
    const now = this.session();
    if (same(to, this.me)) throw new Plain('You cannot send to your own address.');
    if (amount <= 0n) throw new Plain('Enter an amount.');
    if (amount > now.money) throw new Plain('Amount exceeds your balance.');
    this.within(amount);
    const seats = shuffle(await this.crowd([to]));
    const seat = seats.findIndex((a) => same(a, to));
    const note = await seal({ kind: NOTE.paid, seat, amount, label, got: now.got }, now.key);
    const view = await this.ledger.visit(
      {
        to: seats,
        pin: digits(pin),
        seat,
        amount,
        ask: 0n,
        reader: this.stranger(),
        note,
      },
      on,
    );
    now.got = [];
    return this.still(view);
  }

  async letter(
    pin: string,
    atLeast: Micro,
    on: OnStage,
  ): Promise<{ opened: Opened; link: string }> {
    const now = this.session();
    if (atLeast <= 0n) throw new Plain('Enter an amount.');
    if (atLeast > now.money) throw new Plain('Amount exceeds your balance.');
    const secret = generatePrivateKey();
    const note = await seal({ kind: NOTE.letter, amount: atLeast, secret, got: now.got }, now.key);
    const view = await this.ledger.visit(
      {
        to: await this.crowd([]),
        pin: digits(pin),
        seat: 0,
        amount: 0n,
        ask: atLeast,
        reader: privateKeyToAddress(secret),
        note,
      },
      on,
    );
    now.got = [];
    return {
      opened: await this.still(view),
      link: letterLink(this.me, view.index, secret, this.kind === 'demo'),
    };
  }

  async change(pin: string, box: Box, change: Change, on: OnStage): Promise<Opened> {
    const now = this.session();
    if (box > 0 && change.pin === pin) throw new Plain('PINs must be different from each other.');
    if (change.hold !== undefined && change.hold > now.money + (box === 1 ? now.fake : now.second))
      throw new Plain('Amount exceeds your balance.');
    // Transfers to a decoy are recorded with the decoy key so its history matches its balance.
    const theirs = box === 1 ? now.fakeKey : box === 2 ? now.secondKey : 0n;
    const more = change.hold === undefined ? 0n : change.hold - (box === 1 ? now.fake : now.second);
    if (more > 0n) this.within(more);
    // Seat 1 marks a withdrawal from the decoy.
    const note =
      theirs && more !== 0n
        ? await seal(
            { kind: NOTE.opening, seat: more > 0n ? 0 : 1, amount: more > 0n ? more : -more },
            theirs,
          )
        : await seal({ kind: NOTE.change, seat: box, got: now.got }, now.key || 1n);
    const view = await this.ledger.arrange(
      {
        pin: digits(pin),
        step: box,
        newPin: change.pin ? digits(change.pin) : 0,
        amount: change.hold ?? KEEP,
        mode: change.alarm === undefined ? (box > 0 && change.pin ? 1 : 0) : change.alarm ? 2 : 1,
        limit: KEEP_LIMIT,
        note,
      },
      on,
    );
    return this.still(view);
  }

  /** Requests a fake PIN. Writes an encrypted, timestamped note and changes no contract state. */
  async ask(pin: string, on: OnStage): Promise<Opened> {
    const now = this.session();
    const note = await seal({ kind: NOTE.change, seat: 1, got: now.got }, now.key);
    return this.still(
      await this.ledger.arrange(
        { pin: digits(pin), step: 1, newPin: 0, amount: KEEP, mode: 0, limit: KEEP_LIMIT, note },
        on,
      ),
    );
  }

  /** Lower limits apply at once. Higher ones wait three days. The current limit cancels a wait. */
  async setLimit(pin: string, amount: Micro | null, on: OnStage): Promise<Opened> {
    const now = this.session();
    const limit = amount ?? NEVER;
    // A decoy shows the same setting. Its limit lives only in these notes.
    const note = await seal({ kind: NOTE.limit, amount: limit, got: now.got }, now.key);
    now.got = [];
    return this.still(
      await this.ledger.arrange(
        { pin: digits(pin), step: 0, newPin: 0, amount: KEEP, mode: 0, limit, note },
        on,
      ),
    );
  }

  async recover(pin: string, on: OnStage): Promise<number> {
    await this.ledger.recover(digits(pin), on);
    return (await this.pinRequest()) ?? Date.now() + PIN_WAIT;
  }

  async pinRequest(): Promise<number | null> {
    return (await this.ledger.account()).pinAt || null;
  }

  /** The contract moves nothing above the limit, so stop before sending. */
  private within(amount: Micro): void {
    const { limit } = this.session();
    if (limit.amount !== null && limit.used + amount > limit.amount)
      throw new Plain('This is above your daily limit.');
  }

  async takeOut(pin: string, to: Address, amount: Micro, on: OnStage): Promise<Opened> {
    const now = this.session();
    if (amount <= 0n) throw new Plain('Enter an amount.');
    if (amount > now.money) throw new Plain('Amount exceeds your balance.');
    this.within(amount);
    const note = await seal({ kind: NOTE.out, amount, got: now.got }, now.key);
    now.got = [];
    return this.still(await this.ledger.takeOut({ pin: digits(pin), amount, to, note }, on));
  }

  unpaid(): boolean {
    return this.ledger.unpaid();
  }

  finish(on: OnStage): Promise<void> {
    return this.ledger.finish(on);
  }

  wallet(): Promise<Wallet> {
    return this.ledger.wallet();
  }

  faucet(on: OnStage): Promise<void> {
    return this.ledger.faucet(on);
  }

  async add(amount: Micro, on: OnStage): Promise<void> {
    if (amount <= 0n) throw new Plain('Enter an amount.');
    const seats = shuffle(await this.crowd([this.me]));
    await this.ledger.add(
      { amount, to: seats, seat: seats.findIndex((a) => same(a, this.me)) },
      on,
    );
  }

  /** Pays from the connected wallet. Needs no PIN and no account. */
  async give(to: Address, amount: Micro, on: OnStage): Promise<void> {
    if (amount <= 0n) throw new Plain('Enter an amount.');
    const seats = shuffle(await this.crowd([to]));
    await this.ledger.add({ amount, to: seats, seat: seats.findIndex((a) => same(a, to)) }, on);
  }

  async watchLink(on: OnStage): Promise<string> {
    const secret = generatePrivateKey();
    await this.ledger.setGuard(privateKeyToAddress(secret), on);
    return watchLink(this.me, secret, this.kind === 'demo');
  }

  async outside(): Promise<Outside[]> {
    const [visits, arrivals] = await Promise.all([this.ledger.visits(), this.ledger.arrivals()]);
    const lines: Outside[] = visits.map((v) => ({
      time: v.time,
      what: v.kind,
      names: v.to,
      sealed: v.sealed,
      open: null,
    }));
    for (const a of arrivals)
      if (a.open > 0n)
        lines.push({
          time: a.time,
          what: 'Deposit',
          names: [a.from],
          sealed: a.sealed,
          open: a.open,
        });
    return lines.sort((a, b) => b.time - a.time);
  }

  private session() {
    if (!this.open_) throw new Plain('Unlock your wallet first.');
    return this.open_;
  }

  /** Random address used as a decoy recipient. */
  private stranger(): Address {
    return toHex(bytes(20));
  }

  /**
   * Returns `must` plus enough decoy recipients to fill all four seats. Existing members are
   * preferred.
   */
  private async crowd(must: Address[]): Promise<Address[]> {
    const others = shuffle(
      (await this.ledger.members()).filter(
        (m) => !same(m, this.me) && !must.some((x) => same(x, m)),
      ),
    );
    const seats = [...must, ...others.slice(0, SEATS - must.length)];
    while (seats.length < SEATS) seats.splice(below(seats.length + 1), 0, this.stranger());
    return seats;
  }

  /**
   * Throws when the PIN no longer opens this account, for example after a change on another
   * device.
   */
  private async still(view: RawView): Promise<Opened> {
    const opened = await this.read(view);
    if (opened.empty)
      throw new Plain(
        'This PIN no longer opens this account. No money was moved. Lock your wallet and enter your PIN again.',
      );
    return opened;
  }

  private async read(view: RawView): Promise<Opened> {
    const [visits, arrivals, account] = await Promise.all([
      this.ledger.visits(),
      this.ledger.arrivals(),
      this.ledger.account(),
    ]);
    const mine = await this.book(view.key, visits);
    const seen = new Map(mine.flatMap((n) => n.note.got.map((g) => [g.index, g.amount] as const)));
    const fresh: Got[] = [];
    view.shown.forEach((amount, i) => {
      if (amount > 0n && !seen.has(view.first + i)) fresh.push({ index: view.first + i, amount });
    });

    const limit = view.fakeKey
      ? realLimit(view)
      : decoyLimit(mine, visits.at(-1)?.time ?? Date.now());
    if (view.key) {
      this.open_ = {
        key: view.key,
        fakeKey: view.fakeKey,
        secondKey: view.secondKey,
        money: view.money,
        fake: view.fake,
        second: view.second,
        got: fresh.slice(-MOST_GOT),
        limit,
      };
      if (fresh.length) this.slip.leave(await seal({ got: this.open_.got }, view.key));
    } else {
      this.open_ = null;
    }

    const box = async (key: bigint, mode: number, money: Micro): Promise<FakeBox> => ({
      set: mode > 0,
      alarm: mode === 2,
      money,
      entries: key ? this.lines(await this.book(key, visits)) : [],
    });
    const [fake, second] = await Promise.all([
      box(view.fakeKey, view.fakeMode, view.fake),
      box(view.secondKey, view.secondMode, view.second),
    ]);
    // Only the real account holds the decoy keys, so these entries never appear in a decoy.
    const moved = [...fake.entries, ...second.entries]
      .filter((e) => e.kind === 'opening' || e.kind === 'taken')
      .map((e): Entry => ({ ...e, id: `m${e.id}`, kind: e.kind === 'opening' ? 'moved' : 'back' }));
    const asked =
      mine.filter(({ note }) => note.kind === NOTE.change && note.seat === 1).at(-1)?.visit.time ??
      null;
    const waited = asked !== null && (visits.at(-1)?.time ?? 0) - asked >= WAIT;
    return {
      asked: waited && !view.fakeKey ? null : asked,
      ready: waited && Boolean(view.fakeKey),
      empty: !view.key,
      money: view.money,
      entries: view.key
        ? [...this.lines(mine), ...this.incoming(view, arrivals, seen), ...moved].sort(
            (a, b) => b.time - a.time,
          )
        : [],
      fake,
      second,
      tripped: view.tripped || null,
      triesLeft: account.triesLeft,
      limit,
      pinAt: account.pinAt || null,
    };
  }

  /** Decrypts every note that belongs to `key`. */
  private async book(
    key: bigint,
    visits: RawVisit[],
  ): Promise<{ index: number; visit: RawVisit; note: Note }[]> {
    const notes = await Promise.all(visits.map((v) => unseal(v.note, key)));
    return notes.flatMap((note, index) => (note ? [{ index, visit: visits[index]!, note }] : []));
  }

  private lines(book: { index: number; visit: RawVisit; note: Note }[]): Entry[] {
    return book.flatMap(({ index, visit, note }): Entry[] => {
      const line = {
        id: `v${index}`,
        time: visit.time,
        amount: note.amount,
        label: note.label,
        seats: visit.to,
      };
      if (note.kind === NOTE.paid)
        return [{ ...line, kind: 'paid', who: visit.to[note.seat] ?? null }];
      if (note.kind === NOTE.out) return [{ ...line, kind: 'out', who: visit.to[0] ?? null }];
      if (note.kind === NOTE.opening)
        return [{ ...line, kind: note.seat === 1 ? 'taken' : 'opening', who: null, seats: [] }];
      if (note.kind === NOTE.letter)
        return [
          {
            ...line,
            kind: 'letter',
            who: null,
            link: letterLink(this.me, index, note.secret!, this.kind === 'demo'),
          },
        ];
      return [];
    });
  }

  private incoming(view: RawView, arrivals: RawArrival[], seen: Map<number, Micro>): Entry[] {
    return arrivals.flatMap((a, i): Entry[] => {
      const inView = i >= view.first && i < view.first + view.shown.length;
      const amount = (inView ? view.shown[i - view.first] : seen.get(i)) ?? 0n;
      const line = { id: `a${i}`, time: a.time, label: '', who: a.from, seats: [] };
      if (amount > 0n) return [{ ...line, kind: same(a.from, this.me) ? 'added' : 'got', amount }];
      // A deposit credited to another slot is shown as an outgoing payment.
      if (same(a.from, this.me) && a.open > 0n)
        return [{ ...line, kind: 'elsewhere', amount: a.open }];
      return [];
    });
  }
}
