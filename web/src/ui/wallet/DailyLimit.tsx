import { useState, type FormEvent } from 'react';
import { money, moment, parse, usd } from '../../core/money';
import type { Micro } from '../../core/types';
import { useApp } from '../../state/app';
import { Button, Field, Progress, TextButton } from '../controls';
import { Sub } from './Moves';

const SAID =
  'Most you can send or withdraw per day. Raising it takes 3 days, so nobody can take everything at once, even with your PIN.';
const named = (limit: Micro | null) => (limit === null ? 'No limit' : `${money(limit)} a day`);

export function DailyLimit({ onEdit }: { onEdit(): void }) {
  const { bank, opened, pin, run, show, doing, stage } = useApp();
  if (!bank || !opened) return null;
  const { amount, used, next } = opened.limit;
  const cancel = () => void run('limit', async (on) => show(await bank.setLimit(pin, amount, on)));
  return (
    <section className="part">
      <div className="part-said">
        <h2>Daily limit</h2>
        <p>{SAID}</p>
      </div>
      <div className="part-do">
        <p className="holds">
          <b>{named(amount)}</b>
          {amount !== null && <small>{money(used)} used today. Resets at 00:00 UTC.</small>}
        </p>
        {next && (
          <div className="notice">
            <p>
              Changes to <b>{next.amount === null ? 'no limit' : named(next.amount)}</b> on{' '}
              {moment(next.at)}. If you did not ask for this, cancel it now.
            </p>
            {doing !== 'limit' && (
              <TextButton onClick={cancel} disabled={Boolean(doing)}>
                Cancel change
              </TextButton>
            )}
          </div>
        )}
        {doing === 'limit' ? (
          <Progress stage={stage} asks={bank.asks} wallet={bank.walletName} />
        ) : (
          <div className="links">
            <TextButton onClick={onEdit} disabled={Boolean(doing)}>
              {amount === null ? 'Set limit' : 'Change limit'}
            </TextButton>
          </div>
        )}
      </div>
    </section>
  );
}

const IDEAS = [usd(100), usd(500), usd(1_000)];

export function EditLimit({ onBack }: { onBack(): void }) {
  const { bank, opened, pin, run, show, doing, stage, error } = useApp();
  const now = opened!.limit.amount;
  const [text, setText] = useState(now === null ? '' : String(Number(now / 10_000n) / 100));
  const want = text === '0' ? 0n : parse(text);
  const higher = now !== null && want !== null && want > now;
  const save = (limit: Micro | null) =>
    void run('limit', async (on) => {
      show(await bank!.setLimit(pin, limit, on));
      onBack();
    });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (want !== null) save(want);
  };
  const busy = Boolean(doing);
  return (
    <Sub title="Daily limit" onBack={onBack}>
      <form onSubmit={submit}>
        <Field
          label="Limit per day"
          big
          prefix="$"
          inputMode="decimal"
          placeholder="0"
          value={text}
          onChange={(e) => setText(e.target.value)}
          autoFocus
          disabled={busy}
          hint={
            text && want === null ? (
              <span className="bad">Enter an amount like 500</span>
            ) : higher ? (
              'Higher than now, so it applies in 3 days. You can cancel it until then.'
            ) : want === 0n && text ? (
              'Nothing can leave your account until you raise the limit. That takes 3 days.'
            ) : (
              'Applies at once.'
            )
          }
        />
        <div className="chips">
          {IDEAS.map((x) => (
            <button
              key={String(x)}
              type="button"
              disabled={busy}
              onClick={() => setText(String(x / 1_000_000n))}
            >
              {money(x)}
            </button>
          ))}
        </div>
        <div className="foot">
          {error && (
            <p className="bad" role="alert">
              {error}
            </p>
          )}
          {doing === 'limit' ? (
            <Progress stage={stage} asks={bank!.asks} wallet={bank!.walletName} />
          ) : (
            <Button wide type="submit" disabled={want === null || want === now || busy}>
              {higher ? 'Raise limit in 3 days' : 'Save limit'}
            </Button>
          )}
          {now !== null && doing !== 'limit' && (
            <TextButton onClick={() => save(null)} disabled={busy}>
              Remove limit in 3 days
            </TextButton>
          )}
        </div>
      </form>
    </Sub>
  );
}
