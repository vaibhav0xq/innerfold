import { getAddress } from 'viem';
import { fromHex, toHex } from './random';
import type { Address, Hex } from './types';

// Secrets are stored in the URL fragment, which browsers do not send to the server.

const pack = (h: Hex) =>
  btoa(String.fromCharCode(...fromHex(h)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
function unpack(s: string): Hex {
  return toHex(
    Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)),
  );
}

const base = (page: string, demo: boolean) =>
  `${location.origin}/${page}${demo ? '?demo' : location.search.includes('chain=local') ? '?chain=local' : ''}`;

export const letterLink = (me: Address, index: number, secret: Hex, demo = false) =>
  `${base('letter', demo)}#${pack(me)}.${index.toString(36)}.${pack(secret)}`;
export const watchLink = (me: Address, secret: Hex, demo = false) =>
  `${base('watch', demo)}#${pack(me)}.${pack(secret)}`;

export const payLink = (me: Address, demo = false) => `${base('pay', demo)}#${pack(me)}`;

export function readPayLink(hash: string): Address | null {
  try {
    return getAddress(unpack(hash.replace(/^#/, '')));
  } catch {
    return null;
  }
}

export function readLetterLink(hash: string): { me: Address; index: number; secret: Hex } | null {
  const [a, i, s] = hash.replace(/^#/, '').split('.');
  try {
    if (!a || !i || !s) return null;
    const me = getAddress(unpack(a));
    const secret = unpack(s);
    return secret.length === 66 ? { me, index: parseInt(i, 36), secret } : null;
  } catch {
    return null;
  }
}

export function readWatchLink(hash: string): { me: Address; secret: Hex } | null {
  const [a, s] = hash.replace(/^#/, '').split('.');
  try {
    if (!a || !s) return null;
    const me = getAddress(unpack(a));
    const secret = unpack(s);
    return secret.length === 66 ? { me, secret } : null;
  } catch {
    return null;
  }
}
