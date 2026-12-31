import { useState } from 'react';
import { createWalletClient, custom, formatEther, getAddress, type Address } from 'viem';
import { innerfoldAbi } from '../core/abi';
import { plain } from '../core/chain';
import { place, rememberLaunch } from '../core/places';
import { Plain } from '../core/types';
import { check, type Found } from '../core/wallets';
import { useApp } from '../state/app';
import { Arrow, Button, Copy } from './controls';
import { short } from '../core/money';
import { Header } from './Header';
import { Connect } from './Connect';

const maker = [
  {
    type: 'constructor',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'cash_', type: 'address' }],
  },
] as const;

export function Launch() {
  const { run, doing, error, go, clearError } = useApp();
  const here = place();
  const [made, setMade] = useState<Address | null>(null);
  const at = made ?? here.innerfold;

  const launch = (w: Found, account: Address) =>
    run(w.id, async () => {
      const { provider } = w;
      try {
        await check(w, account, here);
        const { innerfoldBytecode } = await import('../core/bytecode');
        const args = [here.cash] as const;
        const [gas, price, coins] = await Promise.all([
          here.client.estimateGas({
            account,
            data: `${innerfoldBytecode}${here.cash.slice(2).padStart(64, '0')}`,
          }),
          here.client.getGasPrice(),
          here.client.getBalance({ address: account }),
        ]);
        const cost = (gas * price * 5n) / 4n;
        if (coins < cost)
          throw new Plain(
            `Launch costs about ${Number(formatEther(cost)).toFixed(5)} test BNB and ${short(account)} has ${Number(formatEther(coins)).toFixed(5)}.`,
          );
        const signer = createWalletClient({
          account,
          chain: here.chain,
          transport: custom(provider),
        });
        const hash = await signer.deployContract({
          abi: maker,
          bytecode: innerfoldBytecode,
          args,
          gas: (gas * 6n) / 5n,
          gasPrice: (price * 11n) / 10n,
        });
        const { contractAddress, status } = await here.client.waitForTransactionReceipt({ hash });
        if (status !== 'success' || !contractAddress) throw new Plain('Transaction failed.');
        const money = await here.client.readContract({
          address: contractAddress,
          abi: innerfoldAbi,
          functionName: 'cash',
        });
        if (money.toLowerCase() !== here.cash.toLowerCase())
          throw new Plain('Contract check failed after launch.');
        rememberLaunch(getAddress(contractAddress));
        setMade(getAddress(contractAddress));
      } catch (e) {
        throw plain(e);
      }
    });

  return (
    <>
      <Header />
      <main className="alone">
        <div className="card">
          <div className="screen">
            {at ? (
              <>
                <h1>Innerfold is on {here.chain.name}</h1>
                <p className="link">{at}</p>
                <Copy text={at}>Copy address</Copy>
                <a
                  className="open"
                  href={`https://testnet.bscscan.com/address/${at}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  View on BscScan
                  <Arrow />
                </a>
                <div className="foot">
                  <Button wide onClick={() => go('/wallet')}>
                    Open wallet
                  </Button>
                </div>
              </>
            ) : (
              <>
                <h1>Launch Innerfold on {here.chain.name}</h1>
                <p className="lead">
                  Confirm once in your wallet and pay a small fee in test BNB. The contract cannot
                  be changed after launch.
                </p>
                <Connect
                  className="rows"
                  busy={Boolean(doing)}
                  onUse={launch}
                  onTouch={clearError}
                />
                {error && (
                  <p className="bad" role="alert">
                    {error}
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      </main>
    </>
  );
}
