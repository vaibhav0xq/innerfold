import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { InnerfoldBank } from '../core/bank';
import { DemoLedger } from '../core/demo';
import { readPayLink } from '../core/links';
import { money, parse, short, usd } from '../core/money';
import { place } from '../core/places';
import type { Wallet } from '../core/types';
import { connect } from '../core/wallets';
import { useApp } from '../state/app';
import { Button, Field, Progress, TextButton } from './controls';
import { Header } from './Header';
import { Connect } from './Connect';
import { Done } from './wallet/Moves';

export function Pay() {
  const to = useMemo(() => readPayLink(location.hash), []);
  const demo = useMemo(() => new URLSearchParams(location.search).has('demo'), []);
  const { run, doing, stage, error, go, clearError } = useApp();
  const [bank, setBank] = useState<InnerfoldBank | null>(null);
  const [wallet, setWallet] = useState<Wallet | null>(
    demo ? { dollars: usd(1_000), fuel: true } : null,
  );
  const [text, setText] = useState('');
  const [paid, setPaid] = useState<bigint | null>(null);
  const [why, setWhy] = useState('');
  useEffect(() => () => bank?.close(false), [bank]);
  const amount = parse(text);
  const tooMuch = amount !== null && wallet !== null && amount > wallet.dollars;

  if (!to)
    return (
      <main className="alone">
        <div className="card">
          <div className="screen">
            <h1>Payment link incomplete</h1>
            <p className="lead">Ask the sender for the full link.</p>
          </div>
        </div>
      </main>
    );
  if (paid)
    return (
      <main className="alone">
        <div className="card">
          <Done
            title={`${money(paid)} paid`}
            onBack={() => go('/')}
            text={`${short(to)} will see it after unlocking their account. The public record lists four possible recipients.`}
          />
        </div>
      </main>
    );

  const change = () => {
    bank?.close(true);
    setBank(null);
    setWallet(null);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!amount || tooMuch) return;
    void run('pay', async (on) => {
      if (demo) await DemoLedger.pay(amount);
      else await bank!.give(to, amount, on);
      setPaid(amount);
    });
  };
  const faucet = () =>
    run('faucet', async (on) => {
      await bank!.faucet(on);
      setWallet(await bank!.wallet());
    });
  const ready = demo || bank;
  return (
    <>
      <Header />
      <main className="alone">
        <div className="card">
          <div className="screen">
            <h1>
              Pay <span className="whole">{short(to)}</span>
            </h1>
            {!ready && !place().innerfold && (
              <p className="lead">Payments will open after testnet launch.</p>
            )}
            {!ready && place().innerfold && (
              <>
                <p className="lead">
                  Connect any BNB Chain wallet. You do not need an Innerfold account.
                </p>
                {why && (
                  <p className="bad" role="alert">
                    {why}
                  </p>
                )}
                <Connect
                  className="rows"
                  busy={Boolean(doing)}
                  onTouch={() => {
                    setWhy('');
                    clearError();
                  }}
                  none="No wallet found. Open this link in your wallet app."
                  onUse={(w, me) =>
                    run(w.id, async () => {
                      const next = new InnerfoldBank(
                        await connect(w, me, place(), (reason) => {
                          setBank(null);
                          setWallet(null);
                          setWhy(reason);
                        }),
                      );
                      next.warm();
                      setWallet(await next.wallet());
                      setBank(next);
                    })
                  }
                />
                {error && (
                  <p className="bad" role="alert">
                    {error}
                  </p>
                )}
              </>
            )}
            {ready && (
              <form onSubmit={submit}>
                <Field
                  label="Amount"
                  big
                  prefix="$"
                  inputMode="decimal"
                  placeholder="0"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  autoFocus
                  disabled={Boolean(doing)}
                  hint={
                    text && amount === null ? (
                      <span className="bad">Enter an amount like 12.50</span>
                    ) : (
                      wallet &&
                      (tooMuch ? (
                        <span className="bad">
                          Amount exceeds your balance of {money(wallet.dollars)}
                        </span>
                      ) : (
                        `Available: ${money(wallet.dollars)}`
                      ))
                    )
                  }
                />
                {bank && (
                  <p className="hint">
                    Paying from {short(bank.me)} in {bank.walletName}.{' '}
                    <TextButton onClick={change} disabled={Boolean(doing)}>
                      Change
                    </TextButton>
                  </p>
                )}
                {bank &&
                  (wallet?.dollars === 0n && doing !== 'faucet' ? (
                    <div className="notice first-step">
                      <p>You have no test dollars yet. They are free and have no real value.</p>
                      <Button wide onClick={() => void faucet()} disabled={Boolean(doing)}>
                        Get 10,000 test dollars
                      </Button>
                    </div>
                  ) : (
                    <TextButton disabled={Boolean(doing)} onClick={() => void faucet()}>
                      {doing === 'faucet' ? 'Requesting test dollars' : 'Get 10,000 test dollars'}
                    </TextButton>
                  ))}
                <div className="foot">
                  <p className="hint">
                    This amount is public. The recipient is hidden among four addresses.
                    {demo ? ' Demo payments stay in this browser.' : ''}
                  </p>
                  {error && (
                    <p className="bad" role="alert">
                      {error}
                    </p>
                  )}
                  {doing === 'pay' && !demo ? (
                    <Progress stage={stage} asks wallet={bank!.walletName} />
                  ) : (
                    <Button wide type="submit" disabled={!amount || tooMuch || Boolean(doing)}>
                      {amount && !tooMuch ? `Pay ${money(amount)}` : 'Pay'}
                    </Button>
                  )}
                </div>
              </form>
            )}
          </div>
        </div>
      </main>
    </>
  );
}
