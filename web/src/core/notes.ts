import { bytes, fromHex, toHex } from './random';
import type { Hex, Micro } from './types';

/**
 * Encrypted notes stored with every visit. Without the key a note is indistinguishable from
 * random bytes.
 *
 * Layout: 12-byte nonce, 68-byte plaintext, 16-byte AES-GCM tag.
 *
 *   0        kind
 *   1        seat index or changed slot
 *   2..9     amount
 *   10..41   label or letter secret
 *   42       number of recorded arrivals, up to 2
 *   43..66   arrivals: index and amount
 */
export const NOTE = {
  none: 0,
  paid: 1,
  letter: 2,
  change: 3,
  out: 4,
  opening: 5,
  limit: 6,
} as const;
export type NoteKind = (typeof NOTE)[keyof typeof NOTE];

export interface Got {
  index: number;
  amount: Micro;
}

export interface Note {
  kind: NoteKind;
  seat: number;
  amount: Micro;
  label: string;
  secret: Hex | null;
  got: Got[];
}

export type Blob96 = readonly [Hex, Hex, Hex];
export const MOST_GOT = 2;
const TEXT = 68;

const split = (b: Uint8Array): Blob96 => [
  toHex(b.slice(0, 32)),
  toHex(b.slice(32, 64)),
  toHex(b.slice(64, 96)),
];
const join = (b: readonly Hex[]): Uint8Array<ArrayBuffer> =>
  fromHex(b.map((x) => x.slice(2)).join(''));

export const noise = (): Blob96 => split(bytes(96));

async function lock(key: bigint): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    fromHex(key.toString(16).padStart(32, '0')),
    'AES-GCM',
    false,
    ['encrypt', 'decrypt'],
  );
}

/** Truncates a label to 32 UTF-8 bytes without splitting a character. */
export function fit(label: string): string {
  let out = label.trim();
  while (new TextEncoder().encode(out).length > 32) out = [...out].slice(0, -1).join('');
  return out;
}

export async function seal(note: Partial<Note>, key: bigint): Promise<Blob96> {
  const text = new Uint8Array(TEXT);
  const view = new DataView(text.buffer);
  text[0] = note.kind ?? NOTE.none;
  text[1] = note.seat ?? 0;
  view.setBigUint64(2, note.amount ?? 0n);
  text.set(
    note.secret ? fromHex(note.secret) : new TextEncoder().encode(fit(note.label ?? '')),
    10,
  );
  const got = (note.got ?? []).slice(0, MOST_GOT);
  text[42] = got.length;
  got.forEach((g, i) => {
    view.setUint32(43 + i * 12, g.index);
    view.setBigUint64(47 + i * 12, g.amount);
  });
  const nonce = bytes(12);
  const sealed = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, await lock(key), text),
  );
  const all = new Uint8Array(96);
  all.set(nonce);
  all.set(sealed, 12);
  return split(all);
}

/** Returns null when `key` does not match. */
export async function unseal(blob: readonly Hex[], key: bigint): Promise<Note | null> {
  if (!key) return null;
  const all = join(blob);
  let text: Uint8Array;
  try {
    text = new Uint8Array(
      await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: all.slice(0, 12) },
        await lock(key),
        all.slice(12),
      ),
    );
  } catch {
    return null;
  }
  const view = new DataView(text.buffer);
  const kind = text[0] as NoteKind;
  const field = text.slice(10, 42);
  return {
    kind,
    seat: text[1]!,
    amount: view.getBigUint64(2),
    label: kind === NOTE.letter ? '' : new TextDecoder().decode(field).replace(/\0+$/, ''),
    secret: kind === NOTE.letter ? toHex(field) : null,
    got: Array.from({ length: text[42]! }, (_, i) => ({
      index: view.getUint32(43 + i * 12),
      amount: view.getBigUint64(47 + i * 12),
    })),
  };
}
