import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../../state/app';
import { Button, Progress, TextButton } from '../controls';
import { EASY } from './easy';
import { Keypad } from './Keypad';

const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' });

/** Requests a new PIN from the lock screen. Needs only the connected wallet and seven days. */
export function Recover({ onDigits, onBack }: { onDigits(n: number): void; onBack(): void }) {
  const { bank, run, doing, stage, error } = useApp();
  const [at, setAt] = useState<number | null | 'reading'>('reading');
  const [step, setStep] = useState<'start' | 'new' | 'again'>('start');
  const [first, setFirst] = useState('');
  const [say, setSay] = useState('');
  const [shake, setShake] = useState(0);
  useEffect(() => {
    let gone = false;
    bank
      ?.pinRequest()
      .then((x) => !gone && setAt(x))
      .catch(() => !gone && setAt(null));
    return () => {
      gone = true;
    };
  }, [bank]);
  const no = (why: string) => {
    setSay(why);
    setShake((s) => s + 1);
  };
  const typed = useCallback(
    async (six: string) => {
      if (step === 'new') {
        if (EASY.has(six)) return no('This PIN is too easy to guess.');
        setSay('');
        setFirst(six);
        return setStep('again');
      }
      if (six !== first) {
        setStep('new');
        return no('PINs do not match. Try again.');
      }
      const when = await run('recover', (on) => bank!.recover(six, on));
      setStep('start');
      if (when) setAt(when);
    },
    [bank, first, run, step],
  );
  if (!bank) return null;
  const waiting = typeof at === 'number' && at > Date.now();
  const back = (
    <TextButton onClick={onBack} disabled={Boolean(doing)}>
      Back
    </TextButton>
  );
  if (step === 'start')
    return (
      <div className="recover">
        <h1>{waiting ? 'New PIN requested' : 'Forgot your PIN?'}</h1>
        <p className="lead">
          {waiting
            ? `Your new PIN works from ${date.format(at)}. Entering your current PIN stops the request.`
            : 'Choose a new PIN now. It starts to work in 7 days. Entering your current PIN before that stops it, so nobody can take over your account unnoticed.'}
        </p>
        {error && (
          <p className="bad" role="alert">
            {error}
          </p>
        )}
        <Button
          wide
          tone={waiting ? 'line' : undefined}
          onClick={() => setStep('new')}
          disabled={at === 'reading'}
        >
          {waiting ? 'Request a different PIN' : 'Choose new PIN'}
        </Button>
        {back}
      </div>
    );
  return (
    <div className="recover">
      <h1>{step === 'new' ? 'Choose new PIN' : 'Confirm new PIN'}</h1>
      <div className="pane-say" role="status">
        {doing === 'recover' ? (
          <Progress stage={stage} asks={bank.asks} wallet={bank.walletName} />
        ) : (
          <p data-bad={Boolean(say)}>{say || 'Enter 6 digits.'}</p>
        )}
      </div>
      <Keypad key={step} onDigits={onDigits} onDone={typed} busy={Boolean(doing)} shake={shake} />
      {back}
    </div>
  );
}
