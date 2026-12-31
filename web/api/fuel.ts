import {
  createPublicClient,
  createWalletClient,
  http,
  isAddress,
  parseEther,
  type Hex,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { bscTestnet } from 'viem/chains';

/**
 * Sends a one-time amount of test BNB to a new passkey wallet so it can pay its first fee.
 * Requires FUEL_KEY, the key of a wallet that only holds test BNB. Returns 503 when it is not
 * set.
 */
const GIFT = parseEther('0.004');
const rpc = http('https://bsc-testnet-rpc.publicnode.com');

export default async function handler(
  req: { method?: string; body?: { to?: unknown } },
  res: { status(code: number): { json(body: unknown): void } },
) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const key = process.env.FUEL_KEY as Hex | undefined;
  const to = req.body?.to;
  if (!key) return res.status(503).json({ error: 'No fuel here yet' });
  if (typeof to !== 'string' || !isAddress(to))
    return res.status(400).json({ error: 'Not an address' });
  const chain = createPublicClient({ chain: bscTestnet, transport: rpc });
  const [coins, used] = await Promise.all([
    chain.getBalance({ address: to }),
    chain.getTransactionCount({ address: to }),
  ]);
  // Only wallets with no balance and no transactions qualify.
  if (coins > 0n || used > 0) return res.status(409).json({ error: 'This wallet is not new' });
  const giver = createWalletClient({
    account: privateKeyToAccount(key),
    chain: bscTestnet,
    transport: rpc,
  });
  const hash = await giver.sendTransaction({ to, value: GIFT });
  await chain.waitForTransactionReceipt({ hash });
  return res.status(200).json({ hash });
}
