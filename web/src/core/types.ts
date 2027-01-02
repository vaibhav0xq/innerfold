export type Hex = `0x${string}`;
export type Address = Hex;
/** Amount in micro dollars (6 decimals). */
export type Micro = bigint;

/** Progress of a running transaction. */
export type Stage = 'seal' | 'sign' | 'chain' | 'read';
export type OnStage = (stage: Stage) => void;

export interface Setup {
  pin: string;
  fakePin: string | null;
  /** Enables the silent alarm for the fake PIN. */
  alarm: boolean;
  /** Creates an alert contact link. */
  watch: boolean;
  /** Daily limit of the real account. Null for none. */
  limit: Micro | null;
}

/** 0 is the open account, 1 its decoy, 2 its second decoy. */
export type Box = 0 | 1 | 2;

export interface Change {
  pin?: string;
  /** Target balance of a decoy. */
  hold?: Micro;
  alarm?: boolean;
}

/** Daily limit of the open account. Null means no limit. */
export interface Limit {
  amount: Micro | null;
  /** Sent, withdrawn or moved to a decoy today. */
  used: Micro;
  /** A higher limit that applies later. */
  next: { amount: Micro | null; at: number } | null;
}

/** What can still leave the account today. Null means no limit. */
export const leftToday = ({ amount, used }: Limit): Micro | null =>
  amount === null ? null : amount > used ? amount - used : 0n;

/** Suggested at signup. A decoy starts with it too, so both look like a normal account. */
export const START_LIMIT: Micro = 1_000_000_000n;
/** Time until a higher daily limit applies. */
export const LIMIT_WAIT = 3 * 86_400_000;
/** Time until a PIN requested without the current one applies. */
export const PIN_WAIT = 7 * 86_400_000;

export type EntryKind =
  | 'got'
  | 'added'
  | 'elsewhere'
  | 'paid'
  | 'out'
  | 'letter'
  | 'opening'
  | 'taken'
  | 'moved'
  | 'back';
// opening and taken are transfers as shown in the decoy. moved and back are the same transfers in
// the real account.

/** Activity entry of the open account. */
export interface Entry {
  id: string;
  time: number;
  kind: EntryKind;
  amount: Micro;
  label: string;
  who: Address | null;
  /** All addresses listed on-chain for this entry. */
  seats: readonly Address[];
  link?: string;
}

export interface FakeBox {
  set: boolean;
  alarm: boolean;
  money: Micro;
  /** Decoy history. Only readable by the real account. */
  entries: Entry[];
}

/** Decrypted account state. Kept in memory until lock. */
export interface Opened {
  /** The PIN matched no slot or the silent alarm hides the account. */
  empty: boolean;
  money: Micro;
  entries: Entry[];
  fake: FakeBox;
  second: FakeBox;
  /** Last time an alarm PIN was used. */
  tripped: number | null;
  triesLeft: number;
  /** Time of the last fake PIN request. Decoys record requests too. */
  asked: number | null;
  /** True when the waiting period is over and this is the real account. */
  ready: boolean;
  limit: Limit;
  /** Time at which a requested PIN would have applied. Public on-chain. */
  pinAt: number | null;
}

/** Waiting period for a new fake PIN. */
export const WAIT = 86_400_000;

/** Public view of an entry. */
export interface Outside {
  time: number;
  what: 'Visit' | 'Change' | 'Payout' | 'Deposit';
  names: readonly Address[];
  sealed: Hex;
  /** Only deposits have a public amount. */
  open: Micro | null;
}

export interface Wallet {
  dollars: Micro;
  /** True when the wallet can pay network fees. */
  fuel: boolean;
}

export interface Bank {
  readonly kind: 'demo' | 'chain';
  readonly me: Address;
  readonly walletName: string;
  /** True when actions need confirmation in a wallet app. */
  readonly asks: boolean;
  /** Preloads the encryption SDK. */
  warm(): void;
  joined(): Promise<boolean>;
  /** Returns the alert contact link if requested. */
  join(setup: Setup, on: OnStage): Promise<string | null>;
  open(pin: string, on: OnStage): Promise<Opened>;
  pay(pin: string, to: Address, amount: Micro, label: string, on: OnStage): Promise<Opened>;
  letter(pin: string, atLeast: Micro, on: OnStage): Promise<{ opened: Opened; link: string }>;
  change(pin: string, box: Box, change: Change, on: OnStage): Promise<Opened>;
  ask(pin: string, on: OnStage): Promise<Opened>;
  setLimit(pin: string, amount: Micro | null, on: OnStage): Promise<Opened>;
  /** Requests a new PIN without the current one. Returns the time it applies. */
  recover(pin: string, on: OnStage): Promise<number>;
  /** Time at which a requested PIN applies, or null. */
  pinRequest(): Promise<number | null>;
  takeOut(pin: string, to: Address, amount: Micro, on: OnStage): Promise<Opened>;
  /** True when a withdrawal is waiting for its payout. */
  unpaid(): boolean;
  finish(on: OnStage): Promise<void>;
  wallet(): Promise<Wallet>;
  faucet(on: OnStage): Promise<void>;
  add(amount: Micro, on: OnStage): Promise<void>;
  /** Creates a new alert contact link and invalidates the old one. */
  watchLink(on: OnStage): Promise<string>;
  outside(): Promise<Outside[]>;
}

/** Error with a user-facing message. */
export class Plain extends Error {}
