import {
  BaseError,
  ContractFunctionRevertedError,
  UserRejectedRequestError,
  parseEventLogs,
  type Account,
  type Chain,
  type Transport,
  type WalletClient,
} from 'viem';
import { generatePrivateKey, privateKeyToAddress } from 'viem/accounts';
import { cashAbi, dollarsAbi, innerfoldAbi } from './abi';
import { locksmith, type Plaintext } from './fhe';
import type { ArrangeInput, Ledger, RawArrival, RawView, RawVisit, VisitInput } from './ledger';
import { usd } from './money';
import type { Place } from './places';
import { Plain, type Address, type Hex, type Micro, type OnStage, type Wallet } from './types';

const ZERO: Hex = `0x${'0'.repeat(64)}`;
const KINDS = ['Visit', 'Change', 'Payout'] as const;
/** Records per contract read. */
const PAGE = 200n;
type Signer = WalletClient<Transport, Chain, Account>;
/** Hooks into the connected wallet. Not set for passkey wallets. */
interface Behind {
  ready(): Promise<void>;
  close(): void;
  release(): Promise<void>;
}

/** Reads started during decryption. Each result is used once. */
interface Ahead {
  until: number;
  visits: RawVisit[];
  arrivals: RawArrival[];
  account: { born: number; triesLeft: number; pinAt: number };
}

export class ChainLedger implements Ledger {
  readonly kind = 'chain';
  readonly me: Address;
  private readonly at: Address;
  private ahead: Partial<Ahead> = {};
  private crowd: { at: number; list: Promise<Address[]> } | null = null;

  constructor(
    private readonly place: Place,
    private readonly signer: Signer,
    readonly walletName: string,
    readonly asks: boolean,
    private readonly behind?: Behind,
  ) {
    if (!place.innerfold) throw new Plain('Innerfold is not available on this network yet.');
    this.at = place.innerfold;
    this.me = signer.account.address;
  }

  /** Removes wallet listeners. `forget` also revokes the site permission. */
  close(forget: boolean): void {
    this.behind?.close();
    if (forget) void this.behind?.release();
  }

  private once<K extends 'visits' | 'arrivals' | 'account'>(name: K): Ahead[K] | undefined {
    const value = this.ahead[name] as Ahead[K] | undefined;
    delete this.ahead[name];
    return Date.now() < (this.ahead.until ?? 0) ? value : undefined;
  }

  private get chain() {
    return this.place.client;
  }

  private get contract() {
    return { address: this.at, abi: innerfoldAbi } as const;
  }

  warm(): void {
    void this.members().catch(() => {});
    void locksmith(this.place)
      .load()
      .catch(() => {});
  }

  async account() {
    return this.once('account') ?? this.readAccount();
  }

  private async readAccount() {
    const [[born, , , , , triesLeft], pinAt] = await Promise.all([
      this.chain.readContract({ ...this.contract, functionName: 'accountOf', args: [this.me] }),
      this.chain.readContract({ ...this.contract, functionName: 'pinRequestOf', args: [this.me] }),
    ]);
    return { born: Number(born), triesLeft: Number(triesLeft), pinAt: Number(pinAt) * 1000 };
  }

  /** Reuses the list for a few minutes. It only supplies decoy recipients. */
  async members(): Promise<Address[]> {
    if (!this.crowd || Date.now() - this.crowd.at > 180_000) {
      const list = this.readMembers();
      this.crowd = { at: Date.now(), list };
      list.catch(() => (this.crowd = null));
    }
    return [...(await this.crowd.list)];
  }

  private async readMembers(): Promise<Address[]> {
    const count = await this.chain.readContract({ ...this.contract, functionName: 'memberCount' });
    // Reads a random page so the cost stays constant as membership grows.
    const from = count > PAGE ? BigInt(Math.floor(Math.random() * Number(count - PAGE))) : 0n;
    return [
      ...(await this.chain.readContract({
        ...this.contract,
        functionName: 'membersOf',
        args: [from, PAGE],
      })),
    ];
  }

  /** Reads all pages of a list. */
  private async pages<T>(
    count: bigint,
    page: (from: bigint) => Promise<readonly T[]>,
  ): Promise<T[]> {
    return (
      await Promise.all(
        Array.from({ length: Number((count + PAGE - 1n) / PAGE) }, (_, i) =>
          page(BigInt(i) * PAGE),
        ),
      )
    ).flat();
  }

  async visits(): Promise<RawVisit[]> {
    return this.once('visits') ?? this.readVisits();
  }

  private async readVisits(): Promise<RawVisit[]> {
    const [, , count] = await this.chain.readContract({
      ...this.contract,
      functionName: 'accountOf',
      args: [this.me],
    });
    const all = await this.pages(count, (from) =>
      this.chain.readContract({
        ...this.contract,
        functionName: 'visitsOf',
        args: [this.me, from, PAGE],
      }),
    );
    return all.map((v) => ({
      time: Number(v.time) * 1000,
      kind: KINDS[v.kind]!,
      to: v.to.filter((a) => !/^0x0+$/.test(a)),
      note: v.note,
      sealed: v.enough === ZERO ? v.note[0] : v.enough,
    }));
  }

  async arrivals(): Promise<RawArrival[]> {
    return this.once('arrivals') ?? this.readArrivals();
  }

  private async readArrivals(): Promise<RawArrival[]> {
    const [, , , count] = await this.chain.readContract({
      ...this.contract,
      functionName: 'accountOf',
      args: [this.me],
    });
    const all = await this.pages(count, (from) =>
      this.chain.readContract({
        ...this.contract,
        functionName: 'arrivalsOf',
        args: [this.me, from, PAGE],
      }),
    );
    return all.map((a) => ({
      from: a.from,
      time: Number(a.time) * 1000,
      open: BigInt(a.open),
      sealed: a.amount,
    }));
  }

  private seal(values: Plaintext[], on: OnStage) {
    on('seal');
    return locksmith(this.place).seal(values, this.at, this.me);
  }

  /** Sends a transaction and waits for its receipt. */
  private async send(
    on: OnStage,
    write: (fee: { gas: bigint; gasPrice: bigint }) => Promise<Hex>,
    estimate: () => Promise<bigint>,
  ) {
    on('sign');
    let hash: Hex;
    try {
      await this.behind?.ready();
      // FHE gas can rise between estimate and execution, so add 25%.
      const [need, price] = await Promise.all([estimate(), this.chain.getGasPrice()]);
      // Set the gas price explicitly. Some wallets suggest ten times the network price.
      hash = await write({ gas: (need * 5n) / 4n, gasPrice: (price * 11n) / 10n });
    } catch (e) {
      throw plain(e);
    }
    on('chain');
    const receipt = await this.chain.waitForTransactionReceipt({ hash });
    if (receipt.status !== 'success') throw new Plain('Transaction failed. No funds were moved.');
    return receipt;
  }

  async create(
    input: { pins: readonly number[]; modes: readonly number[]; limit: Micro; guard: Address },
    on: OnStage,
  ) {
    const { handles: h, proof } = await this.seal(
      [
        ...input.pins.map((value) => ({ type: 'uint32' as const, value })),
        ...input.modes.map((value) => ({ type: 'uint8' as const, value })),
        { type: 'uint64', value: input.limit },
      ],
      on,
    );
    const call = {
      ...this.contract,
      functionName: 'create',
      args: [[h[0]!, h[1]!, h[2]!], [h[3]!, h[4]!], h[5]!, proof, input.guard],
    } as const;
    await this.send(
      on,
      (fee) => this.signer.writeContract({ ...call, ...fee }),
      () => this.chain.estimateContractGas({ ...call, account: this.signer.account }),
    );
  }

  /** Ephemeral key that may decrypt one view. Never persisted. */
  private eye() {
    const key = generatePrivateKey();
    void locksmith(this.place)
      .prepare(this.at, key)
      .catch(() => {});
    return { key, address: privateKeyToAddress(key) };
  }

  private async look(
    on: OnStage,
    eye: ReturnType<ChainLedger['eye']>,
    block: bigint,
  ): Promise<RawView> {
    on('read');
    // Needed right after decryption, so load them in parallel.
    this.ahead = {};
    const early = Promise.all([this.readVisits(), this.readArrivals()]).catch(() => null);
    const at = { blockNumber: block };
    const [v, [born, , visits, arrivals, , triesLeft], pinAt] = await Promise.all([
      this.chain
        .readContract({ ...this.contract, functionName: 'viewOf', args: [this.me], ...at })
        .catch(() =>
          this.chain.readContract({ ...this.contract, functionName: 'viewOf', args: [this.me] }),
        ),
      this.chain
        .readContract({ ...this.contract, functionName: 'accountOf', args: [this.me], ...at })
        .catch(() =>
          this.chain.readContract({ ...this.contract, functionName: 'accountOf', args: [this.me] }),
        ),
      this.chain.readContract({ ...this.contract, functionName: 'pinRequestOf', args: [this.me] }),
    ]);
    const shown = v.shown.filter((h) => h !== ZERO);
    const names = [
      v.money,
      v.key,
      v.fake,
      v.second,
      v.fakeKey,
      v.secondKey,
      v.fakeMode,
      v.secondMode,
      v.tripped,
      v.limit,
      v.spent,
      v.nextLimit,
      v.limitAt,
      ...shown,
    ];
    const c = await locksmith(this.place).read(names, this.at, eye.key);
    // A public node can lag behind the block of the transaction. Keep only complete results.
    const history = await early;
    if (history && BigInt(history[0].length) >= visits && BigInt(history[1].length) >= arrivals)
      this.ahead = {
        until: Date.now() + 2000,
        visits: history[0],
        arrivals: history[1],
        account: {
          born: Number(born),
          triesLeft: Number(triesLeft),
          pinAt: Number(pinAt) * 1000,
        },
      };
    return {
      index: Number(visits) - 1,
      money: c[0]!,
      key: c[1]!,
      fake: c[2]!,
      second: c[3]!,
      fakeKey: c[4]!,
      secondKey: c[5]!,
      fakeMode: Number(c[6]),
      secondMode: Number(c[7]),
      tripped: Number(c[8]) * 1000,
      limit: c[9]!,
      spent: c[10]!,
      nextLimit: c[11]!,
      limitAt: c[12]!,
      first: Number(v.first),
      shown: c.slice(13),
    };
  }

  async visit(input: VisitInput, on: OnStage): Promise<RawView> {
    const eye = this.eye();
    const { handles: h, proof } = await this.seal(
      [
        { type: 'uint32', value: input.pin },
        { type: 'uint8', value: input.seat },
        { type: 'uint64', value: input.amount },
        { type: 'uint64', value: input.ask },
      ],
      on,
    );
    const to = [input.to[0]!, input.to[1]!, input.to[2]!, input.to[3]!] as const;
    const call = {
      ...this.contract,
      functionName: 'visit',
      args: [to, h[0]!, h[1]!, h[2]!, h[3]!, proof, eye.address, input.reader, input.note],
    } as const;
    const { blockNumber } = await this.send(
      on,
      (fee) => this.signer.writeContract({ ...call, ...fee }),
      () => this.chain.estimateContractGas({ ...call, account: this.signer.account }),
    );
    return this.look(on, eye, blockNumber);
  }

  async arrange(input: ArrangeInput, on: OnStage): Promise<RawView> {
    const eye = this.eye();
    const { handles: h, proof } = await this.seal(
      [
        { type: 'uint32', value: input.pin },
        { type: 'uint8', value: input.step },
        { type: 'uint32', value: input.newPin },
        { type: 'uint64', value: input.amount },
        { type: 'uint8', value: input.mode },
        { type: 'uint64', value: input.limit },
      ],
      on,
    );
    const call = {
      ...this.contract,
      functionName: 'arrange',
      args: [h[0]!, h[1]!, h[2]!, [h[3]!, h[5]!], h[4]!, proof, eye.address, input.note],
    } as const;
    const { blockNumber } = await this.send(
      on,
      (fee) => this.signer.writeContract({ ...call, ...fee }),
      () => this.chain.estimateContractGas({ ...call, account: this.signer.account }),
    );
    return this.look(on, eye, blockNumber);
  }

  async takeOut(
    input: { pin: number; amount: Micro; to: Address; note: RawVisit['note'] },
    on: OnStage,
  ): Promise<RawView> {
    const eye = this.eye();
    const { handles: h, proof } = await this.seal(
      [
        { type: 'uint32', value: input.pin },
        { type: 'uint64', value: input.amount },
      ],
      on,
    );
    const call = {
      ...this.contract,
      functionName: 'takeOut',
      args: [h[0]!, h[1]!, proof, input.to, eye.address, input.note],
    } as const;
    const receipt = await this.send(
      on,
      (fee) => this.signer.writeContract({ ...call, ...fee }),
      () => this.chain.estimateContractGas({ ...call, account: this.signer.account }),
    );
    const [left] = parseEventLogs({ abi: innerfoldAbi, logs: receipt.logs, eventName: 'TakenOut' });
    // Read the new balance and finalize the token payout in parallel.
    if (left) this.owe(left.args.request);
    // A rejected payout leaves funds in the token contract. Store the request so it can be
    // finalized later.
    const [view] = await Promise.all([
      this.look(on, eye, receipt.blockNumber),
      this.finish().catch(() => {}),
    ]);
    return view;
  }

  private get owed() {
    return `innerfold.payout.${this.at.toLowerCase()}.${this.me.toLowerCase()}`;
  }

  private debts(): Hex[] {
    try {
      return JSON.parse(localStorage.getItem(this.owed) ?? '[]') as Hex[];
    } catch {
      return [];
    }
  }

  private owe(add: Hex | null, paid?: Hex): void {
    const left = this.debts().filter((x) => x !== paid);
    try {
      localStorage.setItem(this.owed, JSON.stringify(add ? [...left, add] : left));
    } catch {}
  }

  unpaid(): boolean {
    return this.debts().length > 0;
  }

  async finish(on: OnStage = () => {}): Promise<void> {
    for (const request of this.debts()) {
      await this.payOut(request, on);
      this.owe(null, request);
    }
  }

  private async payOut(request: Hex, on: OnStage): Promise<void> {
    const { value, proof } = await locksmith(this.place).readPublic(request);
    const call = {
      address: this.place.cash,
      abi: cashAbi,
      functionName: 'finalizeUnwrap',
      args: [request, value, proof],
    } as const;
    await this.send(
      on,
      (fee) => this.signer.writeContract({ ...call, ...fee }),
      () => this.chain.estimateContractGas({ ...call, account: this.signer.account }),
    );
  }

  async add(input: { amount: Micro; to: readonly Address[]; seat: number }, on: OnStage) {
    const { handles: h, proof } = await this.seal([{ type: 'uint8', value: input.seat }], on);
    const dollars = { address: this.place.dollars, abi: dollarsAbi } as const;
    const allowed = await this.chain.readContract({
      ...dollars,
      functionName: 'allowance',
      args: [this.me, this.at],
    });
    if (allowed < input.amount) {
      const ok = { ...dollars, functionName: 'approve', args: [this.at, input.amount] } as const;
      await this.send(
        on,
        (fee) => this.signer.writeContract({ ...ok, ...fee }),
        () => this.chain.estimateContractGas({ ...ok, account: this.signer.account }),
      );
    }
    const to = [input.to[0]!, input.to[1]!, input.to[2]!, input.to[3]!] as const;
    const call = {
      ...this.contract,
      functionName: 'add',
      args: [input.amount, to, h[0]!, proof],
    } as const;
    await this.send(
      on,
      (fee) => this.signer.writeContract({ ...call, ...fee }),
      () => this.chain.estimateContractGas({ ...call, account: this.signer.account }),
    );
  }

  async recover(pin: number, on: OnStage) {
    const { handles: h, proof } = await this.seal([{ type: 'uint32', value: pin }], on);
    const call = { ...this.contract, functionName: 'recover', args: [h[0]!, proof] } as const;
    await this.send(
      on,
      (fee) => this.signer.writeContract({ ...call, ...fee }),
      () => this.chain.estimateContractGas({ ...call, account: this.signer.account }),
    );
  }

  async setGuard(guard: Address, on: OnStage) {
    const call = { ...this.contract, functionName: 'setGuard', args: [guard] } as const;
    await this.send(
      on,
      (fee) => this.signer.writeContract({ ...call, ...fee }),
      () => this.chain.estimateContractGas({ ...call, account: this.signer.account }),
    );
  }

  async wallet(): Promise<Wallet> {
    const [dollars, coin] = await Promise.all([
      this.chain.readContract({
        address: this.place.dollars,
        abi: dollarsAbi,
        functionName: 'balanceOf',
        args: [this.me],
      }),
      this.chain.getBalance({ address: this.me }),
    ]);
    return { dollars, fuel: coin > 1_500_000_000_000_000n };
  }

  async faucet(on: OnStage) {
    const call = {
      address: this.place.dollars,
      abi: dollarsAbi,
      functionName: 'mint',
      args: [this.me, usd(10_000)],
    } as const;
    await this.send(
      on,
      (fee) => this.signer.writeContract({ ...call, ...fee }),
      () => this.chain.estimateContractGas({ ...call, account: this.signer.account }),
    );
  }
}

/** Maps wallet and RPC errors to user-facing messages. */
export function plain(e: unknown): Error {
  if (e instanceof Plain) return e;
  if (e instanceof BaseError) {
    if (e.walk((x) => x instanceof UserRejectedRequestError))
      return new Plain('Request cancelled in your wallet.');
    if (e.walk((x) => (x as { code?: number }).code === -32002))
      return new Plain('Your wallet already has an open request. Open it and answer that first.');
    if (e.walk((x) => (x as { code?: number }).code === 4100))
      return new Plain('This account is no longer connected. Sign out and connect it again.');
    if (
      e.walk(
        (x) => (x as { code?: number }).code === 4900 || (x as { code?: number }).code === 4901,
      )
    )
      return new Plain('Your wallet lost its connection. Check your internet, then try again.');
    const revert = e.walk(
      (x) => x instanceof ContractFunctionRevertedError,
    ) as ContractFunctionRevertedError | null;
    const name = revert?.data?.errorName ?? '';
    if (name === 'TooManyTries')
      return new Plain('Daily limit of 50 PIN entries reached. Try again tomorrow.');
    if (name === 'NoAccount') return new Plain('This wallet has no account yet.');
    if (name === 'AlreadyJoined') return new Plain('This wallet already has an account.');
    if (name === 'ERC20InsufficientBalance')
      return new Plain('Amount exceeds your wallet balance.');
    if (/insufficient funds|exceeds the balance/i.test(e.message))
      return new Plain('You need test BNB to pay network fees.');
    return new Plain(`The network said no. ${e.shortMessage}`);
  }
  const text = e instanceof Error ? e.message : String(e);
  if (/dynamically imported module|importing a module|encryption worker stopped/i.test(text))
    return new Plain('Encryption did not load. Reload this page and try again.');
  if (/reject|denied|cancel/i.test(text)) return new Plain('Request cancelled in your wallet.');
  return e instanceof Error ? e : new Error(text);
}

export async function readLetter(place: Place, me: Address, index: number, secret: Hex) {
  if (!place.innerfold) return null;
  const [v] = await place.client.readContract({
    address: place.innerfold,
    abi: innerfoldAbi,
    functionName: 'visitsOf',
    args: [me, BigInt(index), 1n],
  });
  if (!v || v.ask === ZERO) return null;
  const [atLeast, enough] = await locksmith(place).read([v.ask, v.enough], place.innerfold, secret);
  return { atLeast: atLeast!, enough: enough === 1n, time: Number(v.time) * 1000 };
}

/** Finds the transaction of a visit by its time. Returns null if the node has no such block. */
export async function findVisit(place: Place, me: Address, time: number): Promise<Hex | null> {
  const at = BigInt(Math.floor(time / 1000));
  let high = await place.client.getBlock();
  let low = await place.client.getBlock({
    blockNumber: high.number > 5000n ? high.number - 5000n : 0n,
  });
  while (low.timestamp >= at && low.number > 0n) {
    const back = (high.number - low.number) * 4n;
    high = low;
    low = await place.client.getBlock({ blockNumber: low.number > back ? low.number - back : 0n });
  }
  // Several blocks can share a second. Narrow down to the first one.
  for (let i = 0; high.number - low.number > 1n && i < 60; i++) {
    const span = high.number - low.number;
    const guess =
      i % 2 ? span / 2n : (span * (at - low.timestamp)) / (high.timestamp - low.timestamp || 1n);
    const step = guess < 1n ? 1n : guess >= span ? span - 1n : guess;
    const mid = await place.client.getBlock({ blockNumber: low.number + step });
    if (mid.timestamp >= at) high = mid;
    else low = mid;
  }
  for (let n = high.number; ; n++) {
    const block = await place.client.getBlock({ blockNumber: n, includeTransactions: true });
    if (block.timestamp !== at) return null;
    const mine = block.transactions.find(
      (t) =>
        t.from.toLowerCase() === me.toLowerCase() &&
        t.to?.toLowerCase() === place.innerfold?.toLowerCase(),
    );
    if (mine) return mine.hash;
  }
}

export async function readAlarm(place: Place, me: Address, secret: Hex): Promise<number | null> {
  if (!place.innerfold) return null;
  const h = await place.client.readContract({
    address: place.innerfold,
    abi: innerfoldAbi,
    functionName: 'alarmOf',
    args: [me],
  });
  if (h === ZERO) return null;
  const [at] = await locksmith(place).read([h], place.innerfold, secret);
  return Number(at) * 1000;
}
