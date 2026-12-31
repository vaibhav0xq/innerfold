import { useState } from 'react';
import { money } from '../../core/money';
import { useApp, type View } from '../../state/app';
import { Button, Progress, TextButton, Toggle } from '../controls';
import { Icon, type IconName } from './Icon';
import { Keypad } from './Keypad';
import { Add, InRail, Receive, Send, TakeOut } from './Moves';
import { DemoTools } from './Overview';
import { useDemoPins, useUnlock } from './useUnlock';

const MOVES: [view: View, name: string][] = [
  ['send', 'Send'],
  ['receive', 'Receive'],
  ['add', 'Add'],
  ['out', 'Withdraw'],
];
const AFTER: Partial<Record<View, string>> = {
  send: 'to send money',
  out: 'to withdraw',
  activity: 'to see your activity',
  proof: 'to create a letter',
  security: 'to open settings',
};

function Locked() {
  const { bank, look, view, gate, setGate, doing, stage, error } = useApp();
  const { typed, shake } = useUnlock();
  const { demo, pins, changed, reset } = useDemoPins();
  const busy = doing === 'open' && bank !== null;
  if (gate === 'add' || gate === 'receive') {
    const back = () => setGate('home');
    return (
      <section className="pane">
        <header>
          <h2>{gate === 'add' ? 'Add money' : 'Receive'}</h2>
          <TextButton onClick={back}>Back</TextButton>
        </header>
        <InRail value>{gate === 'add' ? <Add onBack={back} /> : <Receive onBack={back} />}</InRail>
      </section>
    );
  }
  const say =
    error ??
    (gate === 'pin' && AFTER[view]
      ? `Enter your 6 digit PIN ${AFTER[view]}.`
      : 'Enter your 6 digit PIN.');
  return (
    <section className="pane unlock" data-asked={gate === 'pin'}>
      <header>
        <h2>Enter PIN</h2>
        <span className="lock-mark">
          <Icon name="lock" />
        </span>
      </header>
      {look === 'vault' ? (
        <>
          <p className="pane-say">
            Your vault is ready. Type your PIN on the wall and watch your box open.
          </p>
          <Button wide onClick={() => setGate('pin', view)}>
            Unlock in 3D vault
          </Button>
        </>
      ) : (
        <>
          <div className="pane-say" role="status">
            {busy ? (
              <Progress stage={stage} asks={bank!.asks} wallet={bank!.walletName} />
            ) : (
              <p data-bad={Boolean(error)}>{say}</p>
            )}
          </div>
          <Keypad onDone={typed} busy={!bank || Boolean(doing)} shake={shake} />
        </>
      )}
      {demo && look !== 'vault' && (
        <div className="try-pins">
          <p>Demo PINs{changed && <TextButton onClick={reset}>Reset demo</TextButton>}</p>
          <button type="button" onClick={() => void typed(pins[0])} disabled={Boolean(doing)}>
            <b>{pins[0]}</b>
            <span>Real account</span>
          </button>
          <button type="button" onClick={() => void typed(pins[1])} disabled={Boolean(doing)}>
            <b>{pins[1]}</b>
            <span>Decoy account</span>
          </button>
        </div>
      )}
      <p className="no-pin">
        Without a PIN{' '}
        <TextButton onClick={() => setGate('add')} disabled={Boolean(doing)}>
          Add money
        </TextButton>
        <TextButton onClick={() => setGate('receive')} disabled={Boolean(doing)}>
          Receive
        </TextButton>
      </p>
    </section>
  );
}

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
  const { phase, opened, bank, view } = useApp();
  if (phase !== 'open')
    return (
      <aside className="rail" aria-label="Unlock">
        <Locked />
      </aside>
    );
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
