import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { short } from '../../core/money';
import { useApp } from '../../state/app';
import { Button, Progress, TextButton } from '../controls';
import { Keypad } from './Keypad';
import { Recover } from './Recover';
import { Sunlight } from './Sunlight';
import { useDemoPins, useUnlock } from './useUnlock';

const LEAVE = 750;

/** Shown while the wallet is locked. Never mentions balances, fake PINs or alarms. */
export function LockScreen() {
  const { bank, phase, doing, theme } = useApp();
  const open = phase === 'open';
  const [digits, setDigits] = useState(0);
  const [shown, setShown] = useState(!open);
  // A new card for every lock, so digits of the last PIN never stay.
  const [round, setRound] = useState(0);
  const height = useRef(0);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return setShown(true);
    const timer = window.setTimeout(() => setShown(false), LEAVE);
    return () => clearTimeout(timer);
  }, [open]);
  useLayoutEffect(() => {
    if (open) return () => setRound((r) => r + 1);
    return undefined;
  }, [open]);
  useLayoutEffect(() => {
    if (!open && box.current) height.current = box.current.offsetHeight;
  });
  const busy = doing === 'open';
  const mood = useMemo(() => ({ digits, busy, leaving: open }), [digits, busy, open]);
  if (open && !shown) return null;
  // Stays for a moment after the PIN and fades out over the open wallet.
  return (
    <div
      ref={box}
      className="lock-screen"
      data-leaving={open}
      inert={open}
      aria-hidden={open}
      style={open ? { height: height.current } : undefined}
    >
      <Sunlight mood={mood} night={theme === 'dark'} />
      {bank && <LockCard key={round} leaving={open} onDigits={setDigits} />}
    </div>
  );
}

function LockCard({ leaving, onDigits }: { leaving: boolean; onDigits(count: number): void }) {
  const { bank, look, view, setGate, doing, stage, error } = useApp();
  const { typed, shake } = useUnlock();
  const { demo, pins, changed, reset } = useDemoPins();
  const [lost, setLost] = useState(false);
  if (!bank) return null;
  if (lost)
    return (
      <section className="pane unlock">
        <Recover onDigits={onDigits} onBack={() => setLost(false)} />
      </section>
    );
  return (
    <section className="pane unlock">
      <header>
        <span className="lock-mark">
          <svg width="22" height="24" viewBox="0 0 22 24" fill="none" aria-hidden="true">
            <path className="shackle" d="M6 11V7.5a5 5 0 0110 0V11" />
            <rect x="3.5" y="11" width="15" height="10.5" rx="2.5" />
            <path className="keyhole" d="M11 15v2.6" />
          </svg>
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
          <Keypad
            onDigits={onDigits}
            onDone={typed}
            busy={leaving || Boolean(doing)}
            shake={shake}
          />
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
      {!leaving && (
        <TextButton onClick={() => setLost(true)} disabled={Boolean(doing)}>
          Forgot PIN?
        </TextButton>
      )}
    </section>
  );
}
