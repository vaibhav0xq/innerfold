import { useState, type FormEvent } from 'react';
import { money, parse, when } from '../../core/money';
import { useApp } from '../../state/app';
import { Arrow, Button, Copy, Field, Progress } from '../controls';
import { LetterPaper } from '../LetterPaper';
import { Sub } from './Moves';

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
          Open letter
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
        Create a letter that confirms a minimum amount without showing your balance. Anyone with the
        link can verify it.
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
        <LetterPaper
          me={bank.me}
          amount={tooMuch ? null : amount}
          time={Date.now()}
          demo={bank.kind === 'demo'}
        />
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
