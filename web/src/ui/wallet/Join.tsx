import { useCallback, useState } from 'react';
import { useApp } from '../../state/app';
import { Button, Copy, Progress, TextButton, Toggle } from '../controls';
import { Leaf } from '../Leaf';
import { EASY } from './easy';
import { PinScreen } from './PinScreen';

type Step = 'pin' | 'pin again' | 'fake' | 'fake again' | 'extras' | 'link';

export function Join() {
  const { bank, run, doing, stage, joined } = useApp();
  const [step, setStep] = useState<Step>('pin');
  const [pin, setPin] = useState('');
  const [fake, setFake] = useState<string | null>(null);
  const [alarm, setAlarm] = useState(false);
  const [watch, setWatch] = useState(false);
  const [link, setLink] = useState('');
  const [say, setSay] = useState('');
  const [shake, setShake] = useState(0);

  const no = useCallback((why: string) => {
    setSay(why);
    setShake((s) => s + 1);
  }, []);
  const next = useCallback((to: Step) => {
    setSay('');
    setShake(0);
    setStep(to);
  }, []);

  const typed = useCallback(
    (six: string) => {
      if (step === 'pin') {
        if (EASY.has(six)) return no('This PIN is too easy to guess.');
        setPin(six);
        next('pin again');
      } else if (step === 'pin again') {
        if (six === pin) return next('fake');
        next('pin');
        no('PINs do not match. Try again.');
      } else if (step === 'fake') {
        if (six === pin) return no('Fake PIN must be different from your real PIN.');
        setFake(six);
        next('fake again');
      } else if (step === 'fake again') {
        if (six === fake) return next('extras');
        next('fake');
        no('PINs do not match. Try again.');
      }
    },
    [step, pin, fake, next, no],
  );

  const finish = () =>
    run('join', async (on) => {
      const made = await bank!.join(
        { pin, fakePin: fake, alarm: alarm && Boolean(fake), watch: watch && Boolean(fake) },
        on,
      );
      if (!made) return joined();
      setLink(made);
      setStep('link');
    });

  if (step === 'link') {
    return (
      <Leaf>
        <div className="screen">
          <h1>Share this link with your alert contact</h1>
          <p className="lead">
            They see a warning when your fake PIN is used. They cannot see your balance or activity.
          </p>
          <p className="link">{link.replace(/^https?:\/\//, '')}</p>
          <div className="foot">
            <Copy text={link}>Copy link</Copy>
            <Button wide onClick={joined}>
              Done
            </Button>
          </div>
        </div>
      </Leaf>
    );
  }
  if (step === 'extras') {
    return (
      <Leaf>
        <div className="screen">
          <h1>{fake ? 'Extra protection' : 'Review'}</h1>
          {fake ? (
            <div className="toggles">
              <Toggle
                label="Silent alarm"
                on={alarm}
                onChange={setAlarm}
                hint="Your real account appears empty for 24 hours after your fake PIN is used."
              />
              <Toggle
                label="Alert contact"
                on={watch}
                onChange={setWatch}
                hint="One person gets a private page that warns them when your fake PIN is used."
              />
            </div>
          ) : (
            <p className="lead">You can add a fake PIN later in Settings. That takes 24 hours.</p>
          )}
          <div className="foot">
            <p className="hint">
              We cannot reset your PIN. If you forget it, your funds cannot be recovered.
            </p>
            {doing ? (
              <Progress stage={stage} asks={bank!.asks} wallet={bank!.walletName} />
            ) : (
              <Button wide onClick={finish}>
                Create account
              </Button>
            )}
          </div>
        </div>
      </Leaf>
    );
  }
  const text = {
    pin: ['Create your PIN', 'This PIN opens your real account.'],
    'pin again': ['Confirm your PIN', 'Enter the same 6 digits again.'],
    fake: [
      'Create your fake PIN',
      'This PIN opens a decoy account. Use it if someone forces you to unlock your wallet.',
    ],
    'fake again': ['Confirm your fake PIN', 'Choose one you can remember under pressure.'],
  }[step];
  return (
    <PinScreen
      key={step}
      title={text[0]!}
      lead={say || text[1]}
      bad={Boolean(say)}
      shake={shake}
      onDone={typed}
      linger
      landed={step.startsWith('fake') ? 'Decoy account' : 'Real account'}
      extra={
        step === 'fake' && (
          <TextButton
            onClick={() => {
              setFake(null);
              next('extras');
            }}
          >
            Skip for now
          </TextButton>
        )
      }
    />
  );
}
