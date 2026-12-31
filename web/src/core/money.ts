import { isAddress } from 'viem';
import type { Address, Micro } from './types';

export const DOLLAR = 1_000_000n;
export const usd = (dollars: number): Micro => BigInt(Math.round(dollars * 1_000_000));

const whole = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

/** Formats an amount. Cents are omitted when zero. */
export function money(m: Micro): string {
  const cents = (m < 0n ? -m : m) / 10_000n;
  const rest = cents % 100n;
  return `${m < 0n ? '-' : ''}$${whole.format(cents / 100n)}${rest ? `.${String(rest).padStart(2, '0')}` : ''}`;
}

/**
 * Parses user input. Returns null when invalid. Commas are only accepted as thousands separators.
 */
export function parse(text: string): Micro | null {
  const [, units = '', part = ''] =
    /^\$?\s*(\d{1,11}|\d{1,3}(?:,\d{3}){1,3})?(?:\.(\d{0,2}))?$/.exec(text.trim()) ?? [];
  if (!units && !part) return null;
  return BigInt(units.replace(/,/g, '') || '0') * DOLLAR + BigInt(part.padEnd(6, '0'));
}

/** Validates an address including its EIP-55 checksum. Returns an error message or null. */
export function wrongAddress(text: string): string | null {
  const a = text.trim();
  if (!isAddress(a, { strict: false }) || /^0x0+$/.test(a)) return 'Enter a valid address';
  return isAddress(a) ? null : 'This address has a typo. Copy it again.';
}

export const short = (a: Address): string => `${a.slice(0, 6)}…${a.slice(-4)}`;

const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });

export function when(time: number, now = Date.now()): string {
  const days = Math.floor(
    (new Date(now).setHours(0, 0, 0, 0) - new Date(time).setHours(0, 0, 0, 0)) / 86_400_000,
  );
  if (days <= 0) return now - time < 60_000 ? 'Just now' : `Today, ${clock.format(time)}`;
  if (days === 1) return `Yesterday, ${clock.format(time)}`;
  return day.format(time);
}

export const moment = (time: number): string => `${day.format(time)}, ${clock.format(time)}`;
