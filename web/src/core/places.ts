import { createPublicClient, defineChain, fallback, http, type PublicClient } from 'viem';
import { bscTestnet } from 'viem/chains';
import live from './live.json';
import local from './local.json';
import type { Address } from './types';

/** Network configuration. */
export interface Place {
  readonly name: 'testnet' | 'local';
  readonly chain: typeof bscTestnet;
  readonly innerfold: Address | null;
  readonly cash: Address;
  readonly dollars: Address;
  readonly rpc: readonly string[];
  readonly client: PublicClient;
}

const make = (p: Omit<Place, 'client'>): Place => ({
  ...p,
  client: createPublicClient({
    chain: p.chain,
    transport:
      p.rpc.length > 1
        ? fallback(p.rpc.map((u) => http(u, { batch: { wait: 12 }, retryCount: 1 })))
        : http(p.rpc[0], { batch: { wait: 12 } }),
    pollingInterval: p.name === 'local' ? 80 : 350,
  }) as PublicClient,
});

const LAUNCHED = 'innerfold.launched.2';
/** A contract deployed from /launch is used on this device until live.json is set. */
function launched(): Address | null {
  try {
    const a = localStorage.getItem(LAUNCHED);
    return a && /^0x[0-9a-fA-F]{40}$/.test(a) ? (a as Address) : null;
  } catch {
    return null;
  }
}
export const rememberLaunch = (a: Address): void => {
  try {
    localStorage.setItem(LAUNCHED, a);
  } catch {}
};

let testnet: Place | null = null;
let nearby: Place | null = null;

/** Returns BNB testnet or the local chain with ?chain=local. */
export const place = (): Place =>
  placeNamed(new URLSearchParams(location.search).get('chain') === 'local' ? 'local' : 'testnet');

export function placeNamed(name: Place['name']): Place {
  if (name === 'local') {
    nearby ??= make({
      name: 'local',
      chain: defineChain({
        id: 31337,
        name: 'This computer',
        nativeCurrency: { name: 'BNB', symbol: 'BNB', decimals: 18 },
        rpcUrls: { default: { http: ['http://127.0.0.1:8545'] } },
      }) as unknown as typeof bscTestnet,
      innerfold: local.innerfold as Address,
      cash: local.cash as Address,
      dollars: local.dollars as Address,
      rpc: ['http://127.0.0.1:8545'],
    });
    return nearby;
  }
  const innerfold = (live.innerfold as Address | null) ?? launched();
  if (testnet && testnet.innerfold === innerfold) return testnet;
  testnet = make({
    name: 'testnet',
    chain: bscTestnet,
    innerfold,
    // Test tokens deployed by Zama on BNB testnet.
    cash: '0xbD875FBC6048461f703691793049Da082CeF9e78',
    dollars: '0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC',
    rpc: [
      'https://bsc-testnet-rpc.publicnode.com',
      'https://bsc-testnet.bnbchain.org',
      'https://data-seed-prebsc-1-s1.bnbchain.org:8545',
    ],
  });
  return testnet;
}
