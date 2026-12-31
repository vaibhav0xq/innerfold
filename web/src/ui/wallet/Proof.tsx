import { useState, type FormEvent } from 'react';
import { money, parse, short, when } from '../../core/money';
import { useApp } from '../../state/app';
import { Arrow, Button, Copy, Field, Progress } from '../controls';
import { Sub } from './Moves';

const today = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

export function Proof() {
  const { bank, opened, pin, run, doing, stage, show, error } = useApp();
  const [text, setText] = useState('');
  const [link, setLink] = useState<{ url: string; amount: bigint } | null>(null);
  if (!bank || !opened) return null;
  const amount = parse(text);
  const tooMuch = amount !== null && amount > opened.money;
  if (link) {
    return (
      <Sub title="Letter ready" onBack={() => setLink(null)}>
        <p className="lead">
          Confirms a balance of at least {money(link.amount)}. Anyone with this link can read it.
        </p>
        <p className="link">{link.url.replace(/^https?:\/\//, '')}</p>
        <Copy text={link.url}>Copy link</Copy>
        <a className="open" href={link.url} target="_blank" rel="noreferrer">
          Preview letter
          <Arrow />
        </a>
      </Sub>
    );
  }
  const letters = opened.entries.filter((e) => e.kind === 'letter');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!amount || tooMuch) return;
    void run('letter', async (on) => {
      const made = await bank.letter(pin, amount, on);
      show(made.opened);
      setLink({ url: made.link, amount });
      setText('');
    });
  };
  return (
    <div className="sheet proof">
      <h1>Proof of funds</h1>
      <p className="lead">
        Create a letter for a landlord, visa office or seller. It confirms a minimum amount without
        showing your balance.
      </p>
      <form onSubmit={submit}>
        <Field
          label="Minimum amount"
          big
          prefix="$"
          inputMode="decimal"
          placeholder="0"
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={Boolean(doing)}
          hint={
            text && amount === null ? (
              <span className="bad">Enter an amount like 12.50</span>
            ) : tooMuch ? (
              <span className="bad">Amount exceeds your balance of {money(opened.money)}</span>
            ) : (
              'Checked against your encrypted balance.'
            )
          }
        />
        {error && (
          <p className="bad" role="alert">
            {error}
          </p>
        )}
        {doing === 'letter' ? (
          <Progress stage={stage} asks={bank.asks} wallet={bank.walletName} />
        ) : (
          <Button wide type="submit" disabled={!amount || tooMuch || Boolean(doing)}>
            Create letter
          </Button>
        )}
      </form>
      <div className="preview" aria-hidden="true">
        <p className="pre-head">
          <b>Innerfold</b>
          <span>{today.format(Date.now())}</span>
        </p>
        <p>To whom it may concern,</p>
        <p className="pre-claim">
          The owner of account {short(bank.me)} had at least{' '}
          <strong>{amount && !tooMuch ? money(amount) : '$0'}</strong> on {today.format(Date.now())}
          .
        </p>
        <p>The exact balance is private and is not included in this letter.</p>
        <span className="pre-stamp">Confirmed</span>
      </div>
      {letters.length > 0 && (
        <>
          <div className="act">
            <h2>Your letters</h2>
          </div>
          <ul className="log letters">
            {letters.map((e) => (
              <li key={e.id}>
                <span>
                  {money(e.amount)} or more<small>{when(e.time)}</small>
                </span>
                <a href={e.link} target="_blank" rel="noreferrer">
                  Open
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
