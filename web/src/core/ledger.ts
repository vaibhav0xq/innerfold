import type { Blob96 } from './notes';
import type { Address, Hex, Micro, OnStage, Wallet } from './types';

/** Interface shared by the contract client (`chain.ts`) and the demo (`demo.ts`). */
export interface Ledger {
  readonly kind: 'demo' | 'chain';
  readonly me: Address;
  readonly walletName: string;
  readonly asks: boolean;
  warm(): void;
  /** `pinAt` is the time in milliseconds a requested PIN applies, or 0. */
  account(): Promise<{ born: number; triesLeft: number; pinAt: number }>;
  members(): Promise<Address[]>;
  visits(): Promise<RawVisit[]>;
  arrivals(): Promise<RawArrival[]>;
  create(
    input: { pins: readonly number[]; modes: readonly number[]; limit: Micro; guard: Address },
    on: OnStage,
  ): Promise<void>;
  visit(input: VisitInput, on: OnStage): Promise<RawView>;
  arrange(input: ArrangeInput, on: OnStage): Promise<RawView>;
  takeOut(
    input: { pin: number; amount: Micro; to: Address; note: Blob96 },
    on: OnStage,
  ): Promise<RawView>;
  add(input: { amount: Micro; to: readonly Address[]; seat: number }, on: OnStage): Promise<void>;
  setGuard(guard: Address, on: OnStage): Promise<void>;
  recover(pin: number, on: OnStage): Promise<void>;
  /** Detaches from the connected wallet. */
  close?(forget: boolean): void;
  /** True when a withdrawal still needs its payout transaction. */
  unpaid(): boolean;
  finish(on: OnStage): Promise<void>;
  wallet(): Promise<Wallet>;
  faucet(on: OnStage): Promise<void>;
}

export const SEATS = 4;
export const KEEP: Micro = 0xffff_ffff_ffff_ffffn;
/** As a limit: none. As `limitAt`: no change is waiting. */
export const NEVER: Micro = 0xffff_ffff_ffff_ffffn;
export const KEEP_LIMIT: Micro = 0xffff_ffff_ffff_fffen;
export const NOBODY: Address = '0x0000000000000000000000000000000000000000';

export interface VisitInput {
  to: readonly Address[];
  pin: number;
  /** Index into `to` of the recipient. */
  seat: number;
  amount: Micro;
  ask: Micro;
  reader: Address;
  note: Blob96;
}

export interface ArrangeInput {
  pin: number;
  step: number;
  newPin: number;
  amount: Micro;
  mode: number;
  limit: Micro;
  note: Blob96;
}

export interface RawVisit {
  time: number;
  kind: 'Visit' | 'Change' | 'Payout';
  to: readonly Address[];
  note: Blob96;
  sealed: Hex;
}

export interface RawArrival {
  from: Address;
  time: number;
  open: Micro;
  sealed: Hex;
}

/** Decrypted result of a visit. */
export interface RawView {
  index: number;
  money: Micro;
  key: bigint;
  fake: Micro;
  second: Micro;
  fakeKey: bigint;
  secondKey: bigint;
  fakeMode: number;
  secondMode: number;
  /** Unix time in milliseconds or 0. */
  tripped: number;
  limit: Micro;
  spent: Micro;
  nextLimit: Micro;
  /** Unix time in seconds or `NEVER`. 0 unless the real account is open. */
  limitAt: Micro;
  first: number;
  shown: readonly Micro[];
}
