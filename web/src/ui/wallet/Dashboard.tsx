import { useEffect, useState } from 'react';
import { money } from '../../core/money';
import type { Wallet } from '../../core/types';
import { useApp, type View } from '../../state/app';
import { TextButton } from '../controls';
import { Avatar } from './Avatar';
import { BalanceChart } from './Chart';
import { Feed } from './Feed';
import { Icon, type IconName } from './Icon';
import { EmptyAccount, Notices, long } from './Overview';

const ACTIONS: [view: View, name: string, icon: IconName][] = [
  ['send', 'Send', 'send'],
  ['receive', 'Receive', 'receive'],
  ['add', 'Add', 'plus'],
  ['out', 'Withdraw', 'down'],
];

function Actions() {
  const { phase, setView, setGate, opened, doing } = useApp();
  const go = (v: View) =>
    phase === 'open' ? setView(v) : v === 'receive' || v === 'add' ? setGate(v) : setGate('pin', v);
  return (
    <div className="actions">
      {ACTIONS.map(([v, name, icon]) => (
        <button
          key={v}
          type="button"
          onClick={() => go(v)}
          disabled={
            Boolean(doing) ||
            (phase === 'open' && opened?.money === 0n && (v === 'send' || v === 'out'))
          }
        >
          <i>
            <Icon name={icon} />
          </i>
          {name}
        </button>
      ))}
    </div>
  );
}

function Features() {
  const { setGate } = useApp();
  return (
    <section className="features">
      <h2>What you can do</h2>
      <div className="feature-grid">
        <button type="button" onClick={() => setGate('pin', 'send')}>
          <span className="mini mini-pay" aria-hidden="true">
            {['Nina', 'Omar', 'Lena', 'Theo'].map((n) => (
              <Avatar key={n} name={n} />
            ))}
            <em>Amount encrypted</em>
          </span>
          <b>Private payments</b>
          <span>Send money with an encrypted amount.</span>
        </button>
        <button type="button" onClick={() => setGate('pin', 'proof')}>
          <span className="mini mini-letter" aria-hidden="true">
            <i />
            <strong>At least $100,000</strong>
            <i />
            <i />
            <em>Confirmed</em>
          </span>
          <b>Proof of funds</b>
          <span>Confirm a minimum balance with a letter.</span>
        </button>
        <button type="button" onClick={() => setGate('pin', 'security')}>
          <span className="mini mini-pins" aria-hidden="true">
            <i>
              Real PIN<u>••••••</u>
            </i>
            <i>
              Fake PIN<u>••••••</u>
            </i>
          </span>
          <b>Fake PINs</b>
          <span>Open a decoy account under pressure.</span>
        </button>
        <button type="button" onClick={() => setGate('pin', 'security')}>
          <span className="mini mini-alarm" aria-hidden="true">
            <i>
              Call them now<u>Their fake PIN was used</u>
            </i>
          </span>
          <b>Emergency alert</b>
          <span>Warn one person you trust.</span>
        </button>
      </div>
    </section>
  );
}

function Locked() {
  const { bank } = useApp();
  return (
    <>
      <section className="hero-sum">
        <h1>Balance</h1>
        <p className="sum masked" role="img" aria-label="Hidden">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <i key={i} />
          ))}
        </p>
        <p className="under">{bank ? 'Wallet locked' : 'Not signed in'}</p>
      </section>
      <Actions />
      <Features />
    </>
  );
}

/** The connected wallet and Innerfold hold separate balances. */
function Outside() {
  const { bank, opened, hidden } = useApp();
  const [wallet, setWallet] = useState<Wallet | null>(null);
  useEffect(() => {
    if (bank?.kind !== 'chain') return;
    let gone = false;
    bank
      .wallet()
      .then((w) => !gone && setWallet(w))
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, [bank, opened]);
  if (bank?.kind !== 'chain') return null;
  const name = bank.walletName === 'your wallet' ? 'your wallet' : bank.walletName;
  return (
    <p className="under outside">
      Private balance in Innerfold.
      {wallet &&
        ` Another ${hidden ? '••••' : money(wallet.dollars)} in test dollars is in ${name}, where everyone can see it.`}
    </p>
  );
}

function Unlocked() {
  const { opened, setView, hidden, setHidden } = useApp();
  if (!opened) return null;
  if (opened.empty) return <EmptyAccount />;
  return (
    <>
      <section className="hero-sum">
        <h1>Balance</h1>
        <button
          type="button"
          className="peek"
          aria-label={hidden ? 'Show balance' : 'Hide balance'}
          onClick={() => setHidden(!hidden)}
        >
          <Icon name={hidden ? 'eyeoff' : 'eye'} />
        </button>
        <p className="sum" data-hidden={hidden} style={long(money(opened.money))}>
          {hidden ? '••••••' : money(opened.money)}
        </p>
        <Outside />
      </section>
      <Actions />
      <Notices />
      {!hidden && <BalanceChart entries={opened.entries} now={opened.money} />}
      <section className="recent">
        <header>
          <h2>Activity</h2>
          {opened.entries.length > 0 && (
            <TextButton onClick={() => setView('activity')}>View all</TextButton>
          )}
        </header>
        {opened.entries.length ? (
          <Feed brief entries={opened.entries.slice(0, 6)} />
        ) : (
          <p className="hint">No activity yet. Add money to get started.</p>
        )}
      </section>
    </>
  );
}

export function Dashboard() {
  const { phase } = useApp();
  return <div className="dash">{phase === 'open' ? <Unlocked /> : <Locked />}</div>;
}
