import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { InnerfoldBank } from '../core/bank';
import { DemoLedger } from '../core/demo';
import { readPayLink } from '../core/links';
import { money, parse, short, usd } from '../core/money';
import { place } from '../core/places';
import type { Wallet } from '../core/types';
import { connect } from '../core/wallets';
import { useApp } from '../state/app';
import { Button, Field, Progress, TextButton } from './controls';
import { Connect } from './Connect';
import { Logo } from './site/Logo';
import { Icon } from './wallet/Icon';
import { Done } from './wallet/Moves';
import { Sunlight, type Mood } from './wallet/Sunlight';

/** One card in the same light as the lock screen. */
function PayCard({ light, children }: { light: Mood; children: ReactNode }) {
  const { go, theme, setTheme } = useApp();
  return (
    <div className="shell">
      <header className="top">
        <a
          className="logo"
          href="/"
          aria-label="Innerfold, front page"
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey) return;
            e.preventDefault();
            go('/');
          }}
        >
          <Logo />
        </a>
        <div className="top-end">
          <button
            type="button"
            className="chip round"
            aria-label={theme === 'dark' ? 'Use light mode' : 'Use dark mode'}
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          >
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
          </button>
        </div>
      </header>
      <main id="content" data-view="locked">
        <div className="lock-screen">
          <Sunlight mood={light} night={theme === 'dark'} />
          <section className="pane pay-card">{children}</section>
        </div>
      </main>
    </div>
  );
}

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

  const typed = amount !== null;
  const paying = doing === 'pay';
  const light = useMemo(
    () => ({ digits: paid ? 6 : typed ? 3 : 0, busy: paying, leaving: false }),
    [paid, typed, paying],
  );

  if (!to)
    return (
      <PayCard light={light}>
        <h1>Payment link incomplete</h1>
        <p className="lead">Ask the sender for the full link.</p>
      </PayCard>
    );
  if (paid)
    return (
      <PayCard light={light}>
        <Done
          title={`${money(paid)} paid`}
          onBack={() => go('/')}
          text={`${short(to)} will see it after unlocking their account. The public record lists four possible recipients.`}
        />
      </PayCard>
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
    <PayCard light={light}>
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
    </PayCard>
  );
}
