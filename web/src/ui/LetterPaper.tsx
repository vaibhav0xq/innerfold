import { money, short } from '../core/money';
import { place } from '../core/places';
import type { Address, Hex, Micro } from '../core/types';
import { Qr } from './controls';
import { Logo } from './site/Logo';

const date = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const clock = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'UTC',
});
const exact = (time: number) => `${date.format(time)}, ${clock.format(time)} UTC`;

export interface LetterFacts {
  me: Address;
  amount: Micro | null;
  time: number;
  demo: boolean;
  /** The letter exists, but this page has not read the result. */
  made?: boolean;
  /** Missing in the preview, before the contract has compared the amounts. */
  result?: { enough: boolean; checked: number; link: string; tx: Hex | null };
}

/** Proof of funds document. The wallet preview and the public page share it. */
export function LetterPaper({ me, amount, time, demo, made, result }: LetterFacts) {
  const { chain, innerfold } = place();
  const explorer = demo ? undefined : chain.blockExplorers?.default.url;
  const ok = result?.enough ?? true;
  return (
    <article className="letterhead" data-preview={!result}>
      <header>
        <Logo />
        <span>Proof of funds</span>
      </header>
      <p className="claim">
        Account <span>{short(me)}</span> {ok ? 'held' : 'did not hold'} at least{' '}
        <strong>{amount ? money(amount) : '$0'}</strong> on <span>{date.format(time)}.</span>
      </p>
      <p className="verdict" data-state={!result ? 'open' : ok ? 'yes' : 'no'}>
        {result && (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={ok ? 'M5 12.5l4.6 4.6L19 7.4' : 'M6.5 6.5l11 11M17.5 6.5l-11 11'} />
          </svg>
        )}
        <b>{made ? 'Created' : !result ? 'Preview' : ok ? 'Confirmed' : 'Not confirmed'}</b>
        <span>
          {made
            ? 'The result appears when someone opens the link.'
            : !result
              ? 'The contract checks the amount when you create the letter.'
              : demo
                ? 'Checked with demo money in this browser.'
                : `Your browser verified this on ${exact(result.checked)}.`}
        </span>
      </p>
      <dl>
        <dt>Account</dt>
        <dd className="code-line">{me}</dd>
        <dt>Minimum amount</dt>
        <dd>{amount ? money(amount) : 'Your choice'}</dd>
        <dt>Time of check</dt>
        <dd>{result || made ? exact(time) : 'When you create the letter'}</dd>
        <dt>Network</dt>
        <dd>{demo ? 'Demo, not on a blockchain' : chain.name}</dd>
        <dt>Currency</dt>
        <dd>
          {demo ? 'Demo dollars' : 'Test dollars'}. <b>No real value.</b>
        </dd>
        {result && explorer && (
          <>
            <dt>Record</dt>
            <dd>
              {result.tx ? (
                <a href={`${explorer}/tx/${result.tx}`} target="_blank" rel="noreferrer">
                  Transaction {result.tx.slice(0, 10)}
                </a>
              ) : (
                <a href={`${explorer}/address/${me}`} target="_blank" rel="noreferrer">
                  Account history
                </a>
              )}
              {' and '}
              <a href={`${explorer}/address/${innerfold}`} target="_blank" rel="noreferrer">
                contract
              </a>
            </dd>
          </>
        )}
      </dl>
      <div className="notes">
        <section>
          <h2>Not included</h2>
          <ul>
            <li>Exact balance</li>
            <li>Name of the account owner</li>
            <li>Balance after the time of check</li>
          </ul>
        </section>
        <section>
          <h2>How to verify</h2>
          <ol>
            <li>
              {result && !demo ? 'Scan the code or open the link' : 'Open the link'} on{' '}
              {location.host}. The result must say Confirmed.
            </li>
            <li>Compare account and time with the public record.</li>
            <li>To confirm the owner, ask for a small payment from this account.</li>
          </ol>
        </section>
        {result && <Qr text={result.link} label="QR code of this letter" />}
      </div>
    </article>
  );
}
