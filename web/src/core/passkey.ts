import { createWalletClient, http, keccak256, concat, stringToHex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { ChainLedger } from './chain';
import type { Place } from './places';
import { bytes, toHex } from './random';
import { Plain, type Address } from './types';

/**
 * Derives a wallet key from the WebAuthn PRF extension. The key is computed on demand and never
 * stored.
 */
const QUESTION = new TextEncoder().encode('innerfold wallet v1');
const KNOWN = 'innerfold.passkey';

type Prf = { prf?: { enabled?: boolean; results?: { first?: BufferSource } } };
const answer = (c: PublicKeyCredential): Uint8Array | null => {
  const first = (c.getClientExtensionResults() as Prf).prf?.results?.first;
  return first
    ? new Uint8Array(first instanceof ArrayBuffer ? first : (first as ArrayBufferView).buffer)
    : null;
};
const ask = { prf: { eval: { first: QUESTION } } } as AuthenticationExtensionsClientInputs;
const no = 'This device cannot make a wallet from a fingerprint yet. Use a wallet app instead.';

export const hasPasskeys = (): boolean =>
  typeof PublicKeyCredential !== 'undefined' && window.isSecureContext;
export const knowsPasskey = (): boolean => {
  try {
    return localStorage.getItem(KNOWN) === 'yes';
  } catch {
    return false;
  }
};

async function make(): Promise<Uint8Array> {
  const c = (await navigator.credentials.create({
    publicKey: {
      rp: { name: 'Innerfold' },
      user: { id: bytes(16), name: 'Innerfold wallet', displayName: 'Innerfold wallet' },
      challenge: bytes(32),
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
      extensions: ask,
    },
  })) as PublicKeyCredential | null;
  if (!c) throw new Plain('No wallet was created.');
  if (!(c.getClientExtensionResults() as Prf).prf?.enabled && !answer(c)) throw new Plain(no);
  // Some authenticators only evaluate PRF on get(), not on create().
  return answer(c) ?? find(c.rawId);
}

async function find(id?: BufferSource): Promise<Uint8Array> {
  const c = (await navigator.credentials.get({
    publicKey: {
      challenge: bytes(32),
      userVerification: 'required',
      allowCredentials: id ? [{ type: 'public-key', id }] : [],
      extensions: ask,
    },
  })) as PublicKeyCredential | null;
  const secret = c && answer(c);
  if (!secret) throw new Plain(no);
  return secret;
}

export async function passkeyWallet(place: Place, fresh: boolean): Promise<ChainLedger> {
  let secret: Uint8Array;
  try {
    secret = await (fresh ? make() : find());
  } catch (e) {
    if (e instanceof Plain) throw e;
    if (e instanceof DOMException && e.name === 'NotAllowedError')
      throw new Plain('Fingerprint request cancelled.');
    throw new Plain(no);
  }
  const account = privateKeyToAccount(
    keccak256(concat([stringToHex('innerfold wallet v1'), toHex(secret)])),
  );
  try {
    localStorage.setItem(KNOWN, 'yes');
  } catch {}
  const signer = createWalletClient({ account, chain: place.chain, transport: http(place.rpc[0]) });
  await fuel(place, account.address);
  return new ChainLedger(place, signer, 'your wallet', false);
}

/** Requests test BNB for a new passkey wallet. */
async function fuel(place: Place, me: Address): Promise<void> {
  if ((await place.client.getBalance({ address: me })) > 1_500_000_000_000_000n) return;
  if (place.name === 'local') {
    await place.client.request({
      method: 'anvil_setBalance' as never,
      params: [me, '0x8ac7230489e80000'] as never,
    });
    return;
  }
  try {
    await fetch('/api/fuel', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ to: me }),
    });
  } catch {}
}
