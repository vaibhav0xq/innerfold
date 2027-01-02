import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { contacts, nameOf } from '../../core/demo';
import { payLink } from '../../core/links';
import { money, parse, short, usd, wrongAddress } from '../../core/money';
import { leftToday, type Address, type Wallet } from '../../core/types';
import { useApp } from '../../state/app';
import { Avatar } from './Avatar';
import { Back, Button, Copy, Field, Progress, Qr, TextButton } from '../controls';

const Rail = createContext(false);
export const InRail = Rail.Provider;

const Room = ({
  money: m,
  left,
  hidden,
}: {
  money: bigint;
  left: bigint | null;
  hidden: boolean;
}) => (
  <>
    Available: {hidden ? '••••••' : money(m)}
    {left !== null && left < m && `, ${hidden ? '••••' : money(left)} today`}
  </>
);

const useFocus = () => {
  const { view } = useApp();
  return !useContext(Rail) || view !== 'home';
};

export function Sub({
  title,
  onBack,
  children,
}: {
  title: string;
  onBack(): void;
  children: ReactNode;
}) {
  if (useContext(Rail)) return <div className="sheet sub">{children}</div>;
  return (
    <div className="sheet sub">
      <button type="button" className="goback" onClick={onBack} aria-label="Go back">
        <Back />
      </button>
      <h1>{title}</h1>
      {children}
    </div>
  );
}

export function Done({ title, text, onBack }: { title: string; text: ReactNode; onBack(): void }) {
  const Title = useContext(Rail) ? 'h2' : 'h1';
  return (
    <div className="sheet done" role="status">
      <svg width="56" height="56" viewBox="0 0 56 56" fill="none" aria-hidden="true">
        <circle cx="28" cy="28" r="26.5" stroke="currentColor" strokeWidth="2" />
        <path className="tick" d="M17 29.5l8 7.5 15-18" stroke="currentColor" strokeWidth="3" />
      </svg>
      <Title>{title}</Title>
      <p className="lead">{text}</p>
      <Button wide onClick={onBack}>
        Done
      </Button>
    </div>
  );
}

export function Send({ onBack, onOut }: { onBack(): void; onOut(): void }) {
  const { bank, opened, pin, run, doing, stage, show, error, hidden } = useApp();
  const focus = useFocus();
  const [to, setTo] = useState('');
  const [text, setText] = useState('');
  const [label, setLabel] = useState('');
  const [sent, setSent] = useState<{ amount: bigint; to: Address } | null>(null);
  const amount = parse(text);
  const wrong = wrongAddress(to);
  const good = !wrong;
  const tooMuch = amount !== null && opened !== null && amount > opened.money;
  const left = opened ? leftToday(opened.limit) : null;
  const over = amount !== null && left !== null && amount > left;
  if (!bank || !opened) return null;
  if (sent)
    return (
      <Done
        title={`${money(sent.amount)} sent`}
        onBack={onBack}
        text={
          <>
            To {nameOf(sent.to) ?? short(sent.to)}. The amount is encrypted and four possible
            recipients are listed.
          </>
        }
      />
    );

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!good || !amount || tooMuch || over) return;
    void run('send', async (on) => {
      const address = to.trim() as Address;
      show(await bank.pay(pin, address, amount, label || (nameOf(address) ?? ''), on));
      setSent({ amount, to: address });
    });
  };
  return (
    <Sub title="Send" onBack={onBack}>
      <form onSubmit={submit}>
        <Field
          label="Amount"
          big
          prefix="$"
          inputMode="decimal"
          placeholder="0"
          value={text}
          onChange={(e) => setText(e.target.value)}
          autoFocus={focus}
          disabled={Boolean(doing)}
          hint={
            text && amount === null ? (
              <span className="bad">Enter an amount like 12.50</span>
            ) : tooMuch ? (
              <span className="bad">Amount exceeds your balance of {money(opened.money)}</span>
            ) : over ? (
              <span className="bad">Above your daily limit. {money(left!)} left today.</span>
            ) : (
              <Room money={opened.money} left={left} hidden={hidden} />
            )
          }
        />
        <Field
          label="Recipient"
          placeholder="0x address"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          disabled={Boolean(doing)}
          hint={to && wrong ? <span className="bad">{wrong}</span> : undefined}
        />
        {bank.kind === 'demo' && (
          <div className="chips">
            {contacts.map((c) => (
              <button
                key={c.name}
                type="button"
                aria-pressed={to.toLowerCase() === c.address.toLowerCase()}
                onClick={() => setTo(c.address)}
              >
                <Avatar name={c.name} />
                {c.name}
              </button>
            ))}
          </div>
        )}
        <TextButton onClick={onOut} disabled={Boolean(doing)}>
          Recipient does not use Innerfold?
        </TextButton>
        <Field
          label="Private note"
          placeholder="Optional"
          maxLength={32}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          disabled={Boolean(doing)}
        />
        <div className="foot">
          {error && (
            <p className="bad" role="alert">
              {error}
            </p>
          )}
          {doing === 'send' ? (
            <Progress stage={stage} asks={bank.asks} wallet={bank.walletName} />
          ) : (
            <Button
              wide
              type="submit"
              disabled={!good || !amount || tooMuch || over || Boolean(doing)}
            >
              {amount && !tooMuch ? `Send ${money(amount)}` : 'Send'}
            </Button>
          )}
        </div>
      </form>
    </Sub>
  );
}

export function Add({ onBack }: { onBack(): void }) {
  const { bank, pin, run, doing, stage, show, error } = useApp();
  const focus = useFocus();
  const [text, setText] = useState('');
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [added, setAdded] = useState<bigint | null>(null);
  const amount = parse(text);
  const load = async () => {
    // Signing out clears the bank while this panel is still open.
    if (!bank) return;
    setWallet(await bank.wallet().catch(() => ({ dollars: 0n, fuel: true })));
  };
  useEffect(() => {
    void load();
  }, [bank]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!bank) return null;
  if (added) {
    return (
      <Done
        title={`${money(added)} added`}
        onBack={onBack}
        text="This deposit is public. Payments you make from here are private."
      />
    );
  }
  const tooMuch = amount !== null && wallet !== null && amount > wallet.dollars;
  const none = wallet !== null && wallet.dollars === 0n;
  const faucet = () =>
    void run('faucet', async (on) => {
      await bank.faucet(on);
      await load();
    });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!amount || tooMuch) return;
    void run('add', async (on) => {
      await bank.add(amount, on);
      show(await bank.open(pin, on));
      setAdded(amount);
    });
  };
  return (
    <Sub title="Add money" onBack={onBack}>
      <form onSubmit={submit}>
        <Field
          label="Amount"
          big
          prefix="$"
          inputMode="decimal"
          placeholder="0"
          value={text}
          onChange={(e) => setText(e.target.value)}
          autoFocus={focus}
          disabled={Boolean(doing)}
          hint={
            text && amount === null ? (
              <span className="bad">Enter an amount like 12.50</span>
            ) : wallet ? (
              tooMuch ? (
                <span className="bad">
                  {bank.walletName === 'your wallet' ? 'Your wallet' : bank.walletName} balance:{' '}
                  {money(wallet.dollars)}
                </span>
              ) : (
                `${bank.walletName === 'your wallet' ? 'Your wallet' : bank.walletName} balance: ${money(wallet.dollars)}`
              )
            ) : (
              'Checking wallet balance'
            )
          }
        />
        {wallet && !wallet.fuel && (
          <p className="notice">
            You need test BNB to pay network fees.{' '}
            <a href="https://www.bnbchain.org/en/testnet-faucet" target="_blank" rel="noreferrer">
              Get test BNB
            </a>
          </p>
        )}
        <div className="chips">
          {[100, 1_000, 5_000].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setText(String(n))}
              disabled={Boolean(doing)}
            >
              ${n.toLocaleString('en-US')}
            </button>
          ))}
        </div>
        {none ? (
          <div className="notice first-step">
            <p>You have no test dollars yet. They are free and have no real value.</p>
            {doing === 'faucet' ? (
              <Progress stage={stage} asks={bank.asks} wallet={bank.walletName} />
            ) : (
              <Button wide onClick={faucet} disabled={Boolean(doing)}>
                Get 10,000 test dollars
              </Button>
            )}
          </div>
        ) : (
          <TextButton disabled={Boolean(doing)} onClick={faucet}>
            {doing === 'faucet' ? 'Requesting test dollars' : 'Get 10,000 test dollars'}
          </TextButton>
        )}
        <div className="foot">
          {error && (
            <p className="bad" role="alert">
              {error}
            </p>
          )}
          {doing === 'add' ? (
            <Progress stage={stage} asks={bank.asks} wallet={bank.walletName} />
          ) : (
            <Button wide type="submit" disabled={!amount || tooMuch || Boolean(doing)}>
              {amount && !tooMuch ? `Add ${money(amount)}` : 'Add'}
            </Button>
          )}
        </div>
      </form>
    </Sub>
  );
}

export function TakeOut({ onBack }: { onBack(): void }) {
  const { bank, opened, pin, run, doing, stage, show, error, hidden } = useApp();
  const focus = useFocus();
  const [text, setText] = useState('');
  const [to, setTo] = useState(bank?.me ?? '');
  const [left, setLeft] = useState<bigint | null>(null);
  const [unpaid, setUnpaid] = useState(() => bank?.unpaid() ?? false);
  const amount = parse(text);
  if (!bank || !opened) return null;
  if (unpaid) {
    return (
      <Sub title="Finish withdrawal" onBack={onBack}>
        <p className="lead">
          Your money left this account but was not paid out yet. Confirm once more in{' '}
          {bank.walletName} to receive it.
        </p>
        <div className="foot">
          {error && (
            <p className="bad" role="alert">
              {error}
            </p>
          )}
          {doing === 'finish' ? (
            <Progress stage={stage} asks={bank.asks} wallet={bank.walletName} />
          ) : (
            <Button
              wide
              disabled={Boolean(doing)}
              onClick={() =>
                void run('finish', async (on) => {
                  await bank.finish(on);
                  setUnpaid(false);
                })
              }
            >
              Finish withdrawal
            </Button>
          )}
        </div>
      </Sub>
    );
  }
  if (left)
    return (
      <Done
        title={`${money(left)} withdrawn`}
        onBack={onBack}
        text="This withdrawal is public on BNB Chain."
      />
    );
  const wrong = wrongAddress(to);
  const good = !wrong;
  const tooMuch = amount !== null && amount > opened.money;
  const today = leftToday(opened.limit);
  const over = amount !== null && today !== null && amount > today;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!good || !amount || tooMuch || over) return;
    void run('out', async (on) => {
      show(await bank.takeOut(pin, to.trim() as Address, amount, on));
      setLeft(amount);
      setUnpaid(bank.unpaid());
    });
  };
  return (
    <Sub title="Withdraw" onBack={onBack}>
      <form onSubmit={submit}>
        <Field
          label="Amount"
          big
          prefix="$"
          inputMode="decimal"
          placeholder="0"
          value={text}
          onChange={(e) => setText(e.target.value)}
          autoFocus={focus}
          disabled={Boolean(doing)}
          hint={
            text && amount === null ? (
              <span className="bad">Enter an amount like 12.50</span>
            ) : tooMuch ? (
              <span className="bad">Amount exceeds your balance of {money(opened.money)}</span>
            ) : over ? (
              <span className="bad">Above your daily limit. {money(today!)} left today.</span>
            ) : (
              <Room money={opened.money} left={today} hidden={hidden} />
            )
          }
        />
        <Field
          label="Recipient"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          disabled={Boolean(doing)}
          hint={
            good ? (
              to.toLowerCase() === bank.me.toLowerCase() ? (
                'Your connected wallet'
              ) : undefined
            ) : (
              <span className="bad">{wrong}</span>
            )
          }
        />
        <div className="foot">
          <p className="hint">Withdrawals to regular wallets are public, including their amount.</p>
          {error && (
            <p className="bad" role="alert">
              {error}
            </p>
          )}
          {doing === 'out' ? (
            <Progress stage={stage} asks={bank.asks} wallet={bank.walletName} />
          ) : (
            <Button
              wide
              type="submit"
              disabled={!good || !amount || tooMuch || over || Boolean(doing)}
            >
              {amount && !tooMuch ? `Withdraw ${money(amount)}` : 'Withdraw'}
            </Button>
          )}
        </div>
      </form>
    </Sub>
  );
}

export function Receive({ onBack }: { onBack(): void }) {
  const { bank } = useApp();
  const link = bank ? payLink(bank.me, bank.kind === 'demo') : '';
  const qr = useMemo(() => <Qr text={link} />, [link]);
  if (!bank) return null;
  return (
    <Sub title="Receive" onBack={onBack}>
      <div className="code">{qr}</div>
      <p className="lead">
        Share this link to get paid from any BNB Chain wallet. Each payment lists four possible
        recipients, including you.
      </p>
      <Copy text={link}>Copy payment link</Copy>
      <p className="address">{bank.me}</p>
      <p className="hint">
        Innerfold users can also send to this address. Payments up to {money(usd(20))} go to the
        account you open next. This stops people from testing your PIN with small payments.
      </p>
    </Sub>
  );
}
