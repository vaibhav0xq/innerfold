import { short } from '../../core/money';
import { useApp } from '../../state/app';
import { Button, Progress, TextButton } from '../controls';
import { Icon } from './Icon';
import { Keypad } from './Keypad';
import { Add, InRail, Receive } from './Moves';
import { useDemoPins, useUnlock } from './useUnlock';

/** Shown while the wallet is locked. Never mentions balances, fake PINs or alarms. */
export function LockScreen() {
  const { bank } = useApp();
  return <div className="lock-screen">{bank && <LockCard />}</div>;
}

function LockCard() {
  const { bank, look, view, gate, setGate, doing, stage, error } = useApp();
  const { typed, shake } = useUnlock();
  const { demo, pins, changed, reset } = useDemoPins();
  if (!bank) return null;
  if (gate === 'add' || gate === 'receive') {
    const back = () => setGate('home');
    return (
      <section className="pane">
        <header>
          <h1>{gate === 'add' ? 'Add money' : 'Receive'}</h1>
          <TextButton onClick={back}>Back</TextButton>
        </header>
        <InRail value>{gate === 'add' ? <Add onBack={back} /> : <Receive onBack={back} />}</InRail>
      </section>
    );
  }
  return (
    <section className="pane unlock">
      <header>
        <span className="lock-mark">
          <Icon name="lock" />
        </span>
        <h1>Wallet locked</h1>
        <p className="locked-who">
          {demo ? 'Demo wallet' : `${short(bank.me)} in ${bank.walletName}`}
        </p>
      </header>
      {look === 'vault' ? (
        <>
          <p className="pane-say">Type your PIN on the wall of your 3D vault.</p>
          <Button wide onClick={() => setGate('pin', view)}>
            Unlock in 3D vault
          </Button>
        </>
      ) : (
        <>
          <div className="pane-say" role="status">
            {doing === 'open' ? (
              <Progress stage={stage} asks={bank.asks} wallet={bank.walletName} />
            ) : (
              <p data-bad={Boolean(error)}>{error ?? 'Enter your 6 digit PIN.'}</p>
            )}
          </div>
          <Keypad onDone={typed} busy={Boolean(doing)} shake={shake} />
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
      <div className="no-pin" role="group" aria-label="Available without a PIN">
        <button type="button" onClick={() => setGate('add')} disabled={Boolean(doing)}>
          <Icon name="plus" />
          Add money
        </button>
        <button type="button" onClick={() => setGate('receive')} disabled={Boolean(doing)}>
          <Icon name="receive" />
          Receive
        </button>
      </div>
    </section>
  );
}
