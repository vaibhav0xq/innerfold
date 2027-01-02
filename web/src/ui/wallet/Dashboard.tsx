import { useEffect, useState } from 'react';
import { money } from '../../core/money';
import type { Wallet } from '../../core/types';
import { useApp, type View } from '../../state/app';
import { TextButton } from '../controls';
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
  const { setView, opened, doing } = useApp();
  return (
    <div className="actions">
      {ACTIONS.map(([v, name, icon]) => (
        <button
          key={v}
          type="button"
          onClick={() => setView(v)}
          disabled={Boolean(doing) || (opened?.money === 0n && (v === 'send' || v === 'out'))}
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
  return (
    <div className="dash">
      <Unlocked />
    </div>
  );
}
