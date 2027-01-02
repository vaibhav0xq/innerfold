import { useCallback, useState, type FormEvent, type ReactNode } from 'react';
import { moment, money, parse } from '../../core/money';
import { WAIT, type Box, type FakeBox } from '../../core/types';
import { useApp } from '../../state/app';
import { Button, Copy, Field, Progress, TextButton, Toggle } from '../controls';
import { DailyLimit, EditLimit } from './DailyLimit';
import { EASY } from './easy';
import { Keypad } from './Keypad';
import { Log } from './Activity';
import { Sub } from './Moves';

type Open = null | { box: Box; what: 'pin' | 'money' } | 'link' | 'limit';
const SAID = {
  1: [
    'Opens your decoy account. Use it if someone forces you to unlock your wallet.',
    'Not set up. A fake PIN opens a separate account with its own balance. Adding one takes 24 hours, so nobody can make you do it on the spot.',
  ],
  2: [
    'Opens a second decoy account. Use it if someone asks for another PIN.',
    'Not set up. Use it if someone asks for another PIN.',
  ],
} as const;
const TITLES = ['your PIN', 'fake PIN', 'second fake PIN'] as const;

export function Pins({ head, more }: { head: ReactNode; more: ReactNode }) {
  const { bank, opened, pin, run, doing, stage, show, error, clearError } = useApp();
  const [open, setOpen] = useState<Open>(null);
  const [link, setLink] = useState('');
  if (!bank || !opened) return null;
  const close = () => {
    clearError();
    setOpen(null);
  };

  if (open === 'link') {
    return (
      <Sub title="Share this link with your alert contact" onBack={close}>
        <p className="lead">
          They see a warning when a fake PIN is used with silent alarm on. Any earlier link no
          longer works.
        </p>
        <p className="link">{link.replace(/^https?:\/\//, '')}</p>
        <Copy text={link}>Copy link</Copy>
      </Sub>
    );
  }
  if (open === 'limit') return <EditLimit onBack={close} />;
  if (open?.what === 'pin') return <NewPin box={open.box} onBack={close} />;
  if (open?.what === 'money') return <Hold box={open.box as 1 | 2} onBack={close} />;

  const working = (name: string) =>
    doing === name && <Progress stage={stage} asks={bank.asks} wallet={bank.walletName} />;
  const alarm = (box: 1 | 2, b: FakeBox) => (
    <Toggle
      label="Silent alarm"
      on={b.alarm}
      disabled={Boolean(doing)}
      hint="Your real account appears empty for 24 hours after this PIN is used."
      onChange={(on) =>
        void run(`alarm${box}`, async (tell) =>
          show(await bank.change(pin, box, { alarm: on }, tell)),
        )
      }
    />
  );
  return (
    <div className="sheet pins">
      {head}
      <section className="part">
        <div className="part-said">
          <h2>Your PIN</h2>
          <p>Opens this account. If you forget it, request a new one on the lock screen.</p>
        </div>
        <div className="part-do">
          <div className="links">
            <TextButton onClick={() => setOpen({ box: 0, what: 'pin' })} disabled={Boolean(doing)}>
              Change PIN
            </TextButton>
          </div>
        </div>
      </section>
      <DailyLimit onEdit={() => setOpen('limit')} />
      {([1, 2] as const).map((box) => {
        const b = box === 1 ? opened.fake : opened.second;
        if (box === 2 && !opened.fake.set) return null;
        return (
          <section key={box} className="part">
            <div className="part-said">
              <h2>{box === 1 ? 'Fake PIN' : 'Second fake PIN'}</h2>
              <p>{b.set ? SAID[box][0] : SAID[box][1]}</p>
            </div>
            {b.set ? (
              <div className="part-do">
                <p className="holds">
                  Decoy balance: <b>{money(b.money)}</b>
                  <small>
                    Shown when your {box === 1 ? 'fake PIN' : 'second fake PIN'} is used.
                  </small>
                </p>
                <div className="links">
                  <TextButton
                    onClick={() => setOpen({ box, what: 'money' })}
                    disabled={Boolean(doing)}
                  >
                    Edit balance
                  </TextButton>
                  <TextButton
                    onClick={() => setOpen({ box, what: 'pin' })}
                    disabled={Boolean(doing)}
                  >
                    Change PIN
                  </TextButton>
                </div>
                {alarm(box, b)}
                {working(`alarm${box}`)}
                {b.entries.length > 0 && (
                  <div className="behind">
                    <h3>Decoy account activity</h3>
                    <Log
                      owner
                      entries={[...b.entries].sort((x, y) => y.time - x.time).slice(0, 5)}
                    />
                  </div>
                )}
              </div>
            ) : (
              <div className="part-do">
                {box === 1 && opened.asked && !opened.ready ? (
                  <p className="hint">
                    Requested. You can choose your fake PIN after {moment(opened.asked + WAIT)}.
                  </p>
                ) : (
                  working('ask') || (
                    <div className="links">
                      {box === 2 || opened.ready ? (
                        <TextButton
                          onClick={() => setOpen({ box, what: 'pin' })}
                          disabled={Boolean(doing)}
                        >
                          Set up
                        </TextButton>
                      ) : (
                        <TextButton
                          onClick={() =>
                            void run('ask', async (on) => show(await bank.ask(pin, on)))
                          }
                          disabled={Boolean(doing)}
                        >
                          Request fake PIN
                        </TextButton>
                      )}
                    </div>
                  )
                )}
              </div>
            )}
          </section>
        );
      })}
      <section className="part">
        <div className="part-said">
          <h2>Alert contact</h2>
          <p>
            One person gets a private page that warns them when a fake PIN is used with silent alarm
            on.
          </p>
        </div>
        <div className="part-do">
          {working('watch') || (
            <div className="links">
              <TextButton
                disabled={Boolean(doing)}
                onClick={() =>
                  run('watch', async (on) => {
                    setLink(await bank.watchLink(on));
                    setOpen('link');
                  })
                }
              >
                Create new link
              </TextButton>
            </div>
          )}
        </div>
      </section>
      {more}
      {error && (
        <p className="bad" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function NewPin({ box, onBack }: { box: Box; onBack(): void }) {
  const { bank, opened, pin, run, doing, stage, show, error } = useApp();
  const [first, setFirst] = useState('');
  const [say, setSay] = useState('');
  const [shake, setShake] = useState(0);
  const typed = useCallback(
    async (six: string) => {
      if (!first) {
        if (six === pin) {
          setSay(
            box === 0 ? 'This is already your PIN.' : 'It must be different from your real PIN.',
          );
          setShake((s) => s + 1);
          return;
        }
        if (EASY.has(six)) {
          setSay('This PIN is too easy to guess.');
          setShake((s) => s + 1);
          return;
        }
        setSay('');
        setFirst(six);
        return;
      }
      if (six !== first) {
        setFirst('');
        setSay('PINs do not match. Try again.');
        setShake((s) => s + 1);
        return;
      }
      const next = await run('pin', (on) => bank!.change(pin, box, { pin: six }, on));
      if (!next) return setFirst('');
      show(next, box === 0 ? six : undefined);
      onBack();
    },
    [bank, box, first, onBack, pin, run, show],
  );
  const known = box === 0 || (box === 1 ? opened?.fake.set : opened?.second.set);
  return (
    <Sub
      title={
        first ? 'Confirm PIN' : `${known ? 'New' : 'Choose a'} ${TITLES[box]!.replace('your ', '')}`
      }
      onBack={onBack}
    >
      <p className="lead" role="status" data-bad={Boolean(say)}>
        {say ||
          error ||
          (box === 0
            ? 'Your current PIN stops working immediately. Do not reuse a fake PIN here.'
            : 'Choose 6 digits you can remember under pressure. Every PIN must be different.')}
      </p>
      {doing === 'pin' && <Progress stage={stage} asks={bank!.asks} wallet={bank!.walletName} />}
      <Keypad key={first ? 'again' : 'new'} onDone={typed} busy={Boolean(doing)} shake={shake} />
    </Sub>
  );
}

function Hold({ box, onBack }: { box: 1 | 2; onBack(): void }) {
  const { bank, opened, pin, run, doing, stage, show, error } = useApp();
  const now = box === 1 ? opened!.fake.money : opened!.second.money;
  const [text, setText] = useState(now ? String(Number(now / 10_000n) / 100) : '');
  const want = parse(text);
  const all = opened!.money + now;
  const tooMuch = want !== null && want > all;
  const { limit } = opened!;
  const over =
    limit.amount !== null && want !== null && want > now && limit.used + want - now > limit.amount;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (want === null || tooMuch || over) return;
    void run('hold', async (on) => {
      show(await bank!.change(pin, box, { hold: want }, on));
      onBack();
    });
  };
  return (
    <Sub title={box === 1 ? 'Decoy balance' : 'Second decoy balance'} onBack={onBack}>
      <form onSubmit={submit}>
        <Field
          label="Balance"
          big
          prefix="$"
          inputMode="decimal"
          placeholder="0"
          value={text}
          onChange={(e) => setText(e.target.value)}
          autoFocus
          disabled={Boolean(doing)}
          hint={
            text && want === null ? (
              <span className="bad">Enter an amount like 12.50</span>
            ) : tooMuch ? (
              <span className="bad">Amount exceeds your total of {money(all)}</span>
            ) : over ? (
              <span className="bad">Above your daily limit of {money(limit.amount!)}</span>
            ) : (
              'Moved from your real account. Choose an amount you can afford to lose.'
            )
          }
        />
        <div className="foot">
          {error && (
            <p className="bad" role="alert">
              {error}
            </p>
          )}
          {doing === 'hold' ? (
            <Progress stage={stage} asks={bank!.asks} wallet={bank!.walletName} />
          ) : (
            <Button wide type="submit" disabled={want === null || tooMuch || over || want === now}>
              Save {money(want ?? 0n)}
            </Button>
          )}
        </div>
      </form>
    </Sub>
  );
}
