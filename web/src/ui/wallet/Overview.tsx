import { useEffect, useState, type CSSProperties } from 'react';
import { DemoLedger } from '../../core/demo';
import { money, moment, usd } from '../../core/money';
import type { Opened } from '../../core/types';
import { useApp, type View } from '../../state/app';
import { Arrow, Button, Progress, TextButton } from '../controls';
import { Log } from './Activity';

export const long = (text: string) => ({ '--len': Math.max(6, text.length) }) as CSSProperties;

export function EmptyAccount() {
  const { bank, lock } = useApp();
  return (
    <div className="sheet empty">
      <p className="sum" style={long('Empty')}>
        Empty
      </p>
      <p className="lead">This account has no balance or activity.</p>
      <Button wide onClick={() => lock('pin')}>
        Enter another PIN
      </Button>
      {bank?.kind === 'demo' && <DemoHidden />}
    </div>
  );
}

export function guardsOf(
  opened: Opened,
  hidden = false,
): [name: string, state: string, view: View][] {
  const held = (m: bigint) => (hidden ? '••••' : money(m));
  const letters = opened.entries.filter((e) => e.kind === 'letter').length;
  return [
    [
      'Fake PIN',
      opened.fake.set ? `${held(opened.fake.money)} in decoy account` : 'Not set up',
      'security',
    ],
    ['Silent alarm', opened.fake.alarm || opened.second.alarm ? 'On' : 'Off', 'security'],
    [
      'Second fake PIN',
      opened.second.set ? `${held(opened.second.money)} in decoy account` : 'Not set up',
      'security',
    ],
    ['Alert contact', 'Manage', 'security'],
    [
      'Proof of funds',
      letters ? `${letters} ${letters === 1 ? 'letter' : 'letters'}` : 'Create letter',
      'proof',
    ],
  ];
}

export function Notices() {
  const { bank, opened, pin, run, doing, stage, show } = useApp();
  if (!opened || !bank) return null;
  const bare = opened.fake.set && opened.fake.money === 0n && opened.money >= usd(1);
  const share = opened.money >= usd(500) ? usd(50) : opened.money / 10n;
  return (
    <>
      {opened.tripped && Date.now() - opened.tripped < 14 * 86_400_000 && (
        <p className="notice red">
          Your fake PIN was used on {moment(opened.tripped)}. This account was hidden for 24 hours.
        </p>
      )}
      {opened.pinAt !== null && (
        <p className="notice">
          A new PIN was requested for this wallet. Opening your account with your PIN stops it. If
          it was not you, someone else can use your wallet app.
        </p>
      )}
      {opened.limit.next && (
        <p className="notice">
          Your daily limit goes up on {moment(opened.limit.next.at)}. If you did not ask for this,
          cancel it in Settings.
        </p>
      )}
      {bare && (
        <div className="notice">
          <p>Your decoy account is empty. A small balance makes it more believable.</p>
          {doing === 'fill' ? (
            <Progress stage={stage} asks={bank.asks} wallet={bank.walletName} />
          ) : (
            <TextButton
              onClick={() =>
                run('fill', async (on) => show(await bank.change(pin, 1, { hold: share }, on)))
              }
              disabled={Boolean(doing)}
            >
              Move {money(share)} to decoy account
            </TextButton>
          )}
        </div>
      )}
    </>
  );
}

export function Overview({ go }: { go(view: View): void }) {
  const { bank, opened, doing, hidden, setHidden, hidesBalance } = useApp();
  if (!opened || !bank) return null;
  if (opened.empty) return <EmptyAccount />;
  return (
    <div className="sheet money">
      <h1 className="only">Balance</h1>
      <p className="sum" data-hidden={hidden} style={long(money(opened.money))}>
        {hidden ? '••••••' : money(opened.money)}
      </p>
      {(hidden || hidesBalance) && (
        <TextButton onClick={() => setHidden(!hidden)}>
          {hidden ? 'Show balance' : 'Hide balance'}
        </TextButton>
      )}
      <div className="do">
        <Button onClick={() => go('send')} disabled={opened.money === 0n}>
          Send
        </Button>
        <Button tone="line" onClick={() => go('add')}>
          Add
        </Button>
        <Button tone="line" onClick={() => go('receive')}>
          Receive
        </Button>
        <Button tone="line" onClick={() => go('out')} disabled={opened.money === 0n}>
          Withdraw
        </Button>
      </div>
      <Notices />
      <section className="recent">
        <div className="act">
          <h2>Recent activity</h2>
          {opened.entries.length > 0 && (
            <TextButton onClick={() => go('activity')}>View all</TextButton>
          )}
        </div>
        {opened.entries.length ? (
          <Log entries={opened.entries.slice(0, 5)} />
        ) : (
          <p className="hint">No activity yet. Add money to get started.</p>
        )}
      </section>
      <section className="guards">
        <h2>Protection</h2>
        <ul className="rows">
          {guardsOf(opened, hidden).map(([name, state, view]) => (
            <li key={name}>
              <button type="button" onClick={() => go(view)} disabled={Boolean(doing)}>
                <span>{name}</span>
                <small>{state}</small>
                <Arrow />
              </button>
            </li>
          ))}
        </ul>
      </section>
      {bank.kind === 'demo' && <DemoTools />}
    </div>
  );
}

function useDemo() {
  const { bank, run, show, pin } = useApp();
  return (name: string, work: (demo: DemoLedger) => Promise<void>) => () =>
    run(name, async (on) => {
      await work(new DemoLedger());
      show(await bank!.open(pin, on));
    });
}

function Tomorrow() {
  const { doing } = useApp();
  const act = useDemo();
  return (
    <TextButton disabled={Boolean(doing)} onClick={act('later', (d) => d.tomorrow())}>
      {doing === 'later' ? 'Skipping 24 hours' : 'Skip 24 hours'}
    </TextButton>
  );
}

function DemoHidden() {
  const { pin } = useApp();
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    void DemoLedger.hidden(pin).then(setHidden);
  }, [pin]);
  if (!hidden) return null;
  return (
    <div className="demo">
      <p>Demo note: silent alarm was triggered, so your real account appears empty for 24 hours.</p>
      <Tomorrow />
    </div>
  );
}

export function DemoTools() {
  const { doing } = useApp();
  const act = useDemo();
  return (
    <div className="demo">
      <p>Demo tools</p>
      <TextButton
        disabled={Boolean(doing)}
        onClick={act('friend', (d) => d.receive('Nina', usd(250)))}
      >
        {doing === 'friend' ? 'Receiving payment' : 'Receive $250 from Nina'}
      </TextButton>
      <Tomorrow />
    </div>
  );
}
