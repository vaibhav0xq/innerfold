import {
  createWalletClient,
  custom,
  getAddress,
  isAddress,
  numberToHex,
  type EIP1193Provider,
} from 'viem';
import { ChainLedger, plain } from './chain';
import { short } from './money';
import type { Place } from './places';
import { Plain, type Address } from './types';

export interface Found {
  id: string;
  name: string;
  icon: string | null;
  provider: EIP1193Provider;
}

type Announce = CustomEvent<{
  info: { uuid: string; name: string; icon: string; rdns: string };
  provider: EIP1193Provider;
}>;

/** Discovers injected wallets through EIP-6963. */
export function watchWallets(tell: (all: Found[]) => void): () => void {
  const all = new Map<string, Found>();
  const hear = (e: Event) => {
    const { info, provider } = (e as Announce).detail;
    all.set(info.rdns, {
      id: info.rdns,
      name: info.name,
      icon: info.icon?.trim().startsWith('data:image/') ? info.icon.trim() : null,
      provider,
    });
    tell([...all.values()]);
  };
  window.addEventListener('eip6963:announceProvider', hear);
  window.dispatchEvent(new Event('eip6963:requestProvider'));
  // Fallback to window.ethereum for in-app browsers.
  const old = (window as { ethereum?: EIP1193Provider }).ethereum;
  const late = setTimeout(() => {
    if (!all.size && old)
      tell([{ id: 'window', name: 'The wallet in this browser', icon: null, provider: old }]);
  }, 250);
  return () => {
    clearTimeout(late);
    window.removeEventListener('eip6963:announceProvider', hear);
  };
}

const code = (e: unknown): number | undefined =>
  (e as { code?: number; cause?: { code?: number } })?.code ??
  (e as { cause?: { code?: number } })?.cause?.code;
const list = (x: unknown): Address[] =>
  Array.isArray(x)
    ? x
        .filter((a): a is string => typeof a === 'string' && isAddress(a, { strict: false }))
        .map((a) => getAddress(a))
    : [];
const same = (a?: string, b?: string) => a?.toLowerCase() === b?.toLowerCase();

function said(e: unknown, w: Found): Error {
  if (e instanceof Plain) return e;
  if (code(e) === 4001) return new Plain(`Request cancelled in ${w.name}.`);
  if (code(e) === -32002)
    return new Plain(
      `${w.name} already has an open request. Open ${w.name} and answer it, then try again.`,
    );
  return plain(e);
}

/** Returns accounts already shared with this site without prompting. */
export async function shared(w: Found): Promise<Address[]> {
  try {
    return list(await w.provider.request({ method: 'eth_accounts' }));
  } catch {
    return [];
  }
}

/** Requests an account. */
export async function ask(w: Found): Promise<Address> {
  try {
    const [first] = list(await w.provider.request({ method: 'eth_requestAccounts' }));
    if (!first)
      throw new Plain(
        `No account found in ${w.name}. Open it, create or unlock an account, then try again.`,
      );
    return first;
  } catch (e) {
    throw said(e, w);
  }
}

/** Opens the account picker. Returns null when the wallet does not support it. */
export async function askOther(w: Found): Promise<Address | null> {
  try {
    await w.provider.request({
      method: 'wallet_requestPermissions',
      params: [{ eth_accounts: {} }],
    });
  } catch (e) {
    if (code(e) === 4001 || code(e) === -32002) throw said(e, w);
    return null;
  }
  const [first] = await shared(w);
  return first ?? null;
}

export function watchAccounts(w: Found, tell: (accounts: Address[]) => void): () => void {
  const hear = (accounts: unknown) => tell(list(accounts));
  w.provider.on?.('accountsChanged', hear as never);
  return () => {
    w.provider.removeListener?.('accountsChanged', hear as never);
  };
}

/** Revokes the site permission where supported. */
async function release(w: Found): Promise<void> {
  try {
    await w.provider.request({
      method: 'wallet_revokePermissions' as never,
      params: [{ eth_accounts: {} }] as never,
    });
  } catch {}
}

/** Switches the wallet to the required network and adds it if unknown. */
export async function move(w: Found, { chain, rpc }: Place): Promise<void> {
  const { provider } = w;
  const chainId = numberToHex(chain.id);
  const here = async () => Number(await provider.request({ method: 'eth_chainId' })) === chain.id;
  if (await here()) return;
  try {
    await provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId }] });
  } catch (e) {
    if (code(e) === 4001 || code(e) === -32002) throw said(e, w);
    try {
      await provider.request({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId,
            chainName: chain.name,
            nativeCurrency: chain.nativeCurrency,
            rpcUrls: [...rpc].filter((u) => u.startsWith('https') || u.includes('127.0.0.1')),
            blockExplorerUrls: [chain.blockExplorers?.default.url ?? 'https://testnet.bscscan.com'],
          },
        ],
      });
      // Some wallets add a network without switching to it.
      if (!(await here()))
        await provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId }] });
    } catch (e2) {
      if (code(e2) === 4001 || code(e2) === -32002) throw said(e2, w);
      throw new Plain(`${w.name} cannot use ${chain.name}. Try another wallet, like MetaMask.`);
    }
  }
  if (!(await here())) throw new Plain(`Switch ${w.name} to ${chain.name}, then try again.`);
}

/** Verifies account and network before every transaction. */
export async function check(w: Found, me: Address, place: Place): Promise<void> {
  if (!(await shared(w)).some((a) => same(a, me)))
    throw new Plain(
      `${w.name} no longer shares ${short(me)} with this site. Sign out and connect it again.`,
    );
  try {
    await move(w, place);
  } catch (e) {
    throw said(e, w);
  }
}

/** Connects the selected account. `gone` is called when the wallet switches or disconnects. */
export async function connect(
  w: Found,
  me: Address,
  place: Place,
  gone: (why: string) => void,
): Promise<ChainLedger> {
  await check(w, me, place);
  const signer = createWalletClient({
    account: me,
    chain: place.chain,
    transport: custom(w.provider),
  });
  const name = w.id === 'window' ? 'your wallet' : w.name;
  const stop = watchAccounts(w, ([first]) => {
    if (same(first, me)) return;
    stop();
    gone(
      first
        ? `You switched to ${short(first)} in ${name}. Sign in again to use it.`
        : `${name === 'your wallet' ? 'Your wallet' : name} is locked or was disconnected. Sign in again.`,
    );
  });
  return new ChainLedger(place, signer, name, true, {
    ready: () => check(w, me, place),
    close: stop,
    release: () => release(w),
  });
}
