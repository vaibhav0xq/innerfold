import { useState } from 'react';
import { money } from '../../core/money';
import { useApp, type View } from '../../state/app';
import { Progress, Toggle } from '../controls';
import { Icon, type IconName } from './Icon';
import { Add, InRail, Receive, Send, TakeOut } from './Moves';
import { DemoTools } from './Overview';

const MOVES: [view: View, name: string][] = [
  ['send', 'Send'],
  ['receive', 'Receive'],
  ['add', 'Add'],
  ['out', 'Withdraw'],
];
function Moves() {
  const { view, setView, doing } = useApp();
  const [round, setRound] = useState(0);
  const now: View = MOVES.some(([v]) => v === view) ? view : 'send';
  const back = () => {
    setRound(round + 1);
    setView('home');
  };
  return (
    <section className="pane moves">
      <button type="button" className="shut" aria-label="Close" onClick={back}>
        <Icon name="close" />
      </button>
      <div className="seg" role="group" aria-label="Move money">
        {MOVES.map(([v, name]) => (
          <button
            key={v}
            type="button"
            aria-pressed={now === v}
            disabled={Boolean(doing)}
            onClick={() => setView(v)}
          >
            {name}
          </button>
        ))}
      </div>
      <InRail value key={`${now}${round}`}>
        {now === 'send' && <Send onBack={back} onOut={() => setView('out')} />}
        {now === 'receive' && <Receive onBack={back} />}
        {now === 'add' && <Add onBack={back} />}
        {now === 'out' && <TakeOut onBack={back} />}
      </InRail>
    </section>
  );
}

function Protection() {
  const { bank, opened, pin, run, show, doing, stage, setView, hidden } = useApp();
  const held = (m: bigint) => (hidden ? '••••' : money(m));
  if (!opened || !bank) return null;
  const rows: [icon: IconName, name: string, state: string, view: View][] = [
    [
      'key',
      'Fake PIN',
      opened.fake.set ? `${held(opened.fake.money)} in decoy account` : 'Not set up',
      'security',
    ],
    [
      'key',
      'Second fake PIN',
      opened.second.set ? `${held(opened.second.money)} in decoy account` : 'Not set up',
      'security',
    ],
    [
      'clock',
      'Daily limit',
      opened.limit.amount === null ? 'No limit' : `${held(opened.limit.amount)} a day`,
      'security',
    ],
    ['person', 'Alert contact', 'Manage', 'security'],
  ];
  return (
    <section className="pane guard">
      <header>
        <h2>Protection</h2>
      </header>
      <ul>
        {rows.map(([icon, name, state, view]) => (
          <li key={name}>
            <button type="button" onClick={() => setView(view)} disabled={Boolean(doing)}>
              <Icon name={icon} />
              <b>{name}</b>
              <small>{state}</small>
            </button>
          </li>
        ))}
      </ul>
      {opened.fake.set &&
        (doing === 'alarm1' ? (
          <Progress stage={stage} asks={bank.asks} wallet={bank.walletName} />
        ) : (
          <Toggle
            label="Silent alarm"
            hint="Hides this account for 24 hours after your fake PIN is used"
            on={opened.fake.alarm}
            disabled={Boolean(doing)}
            onChange={(on) =>
              void run('alarm1', async (tell) =>
                show(await bank.change(pin, 1, { alarm: on }, tell)),
              )
            }
          />
        ))}
    </section>
  );
}

export function Rail() {
  const { opened, bank, view } = useApp();
  if (opened?.empty) return null;
  return (
    <aside className="rail" aria-label="Move money" data-up={MOVES.some(([v]) => v === view)}>
      <Moves />
      <Protection />
      {bank?.kind === 'demo' && (
        <section className="pane quiet">
          <DemoTools />
        </section>
      )}
    </aside>
  );
}
