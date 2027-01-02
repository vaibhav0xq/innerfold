import { useEffect, useState } from 'react';
import { nameOf } from '../../core/demo';
import { money, moment, short, when } from '../../core/money';
import type { Entry, Outside } from '../../core/types';
import { useApp } from '../../state/app';
import { Feed } from './Feed';

export const nice = (e: Entry): string => {
  const who = nameOf(e.who) ?? (e.who ? short(e.who) : '');
  if (e.kind === 'got') return who || 'Payment received';
  if (e.kind === 'paid') return e.label || who;
  return {
    added: 'Deposit',
    elsewhere: 'Paid from connected wallet',
    out: 'Withdrawal',
    letter: 'Proof of funds',
    opening: 'Payment received',
    taken: 'Payment sent',
    moved: 'Moved to decoy account',
    back: 'Moved from decoy account',
  }[e.kind];
};
export const away = (e: Entry) =>
  e.kind === 'paid' ||
  e.kind === 'out' ||
  e.kind === 'elsewhere' ||
  e.kind === 'taken' ||
  e.kind === 'moved';
export const amount = (e: Entry): string =>
  e.kind === 'letter' ? `Min. ${money(e.amount)}` : `${away(e) ? '-' : '+'}${money(e.amount)}`;

export function Log({ entries, owner }: { entries: Entry[]; owner?: boolean }) {
  return (
    <ul className="log">
      {entries.map((e) => (
        <li
          key={e.id}
          data-kind={e.kind}
          data-way={e.kind === 'letter' ? 'none' : away(e) ? 'out' : 'in'}
        >
          <span>
            {owner && e.kind === 'opening'
              ? 'Added by you'
              : owner && e.kind === 'taken'
                ? 'Taken out by you'
                : nice(e)}
            <small>
              {e.kind === 'elsewhere' ? `${when(e.time)}. Outside this account` : when(e.time)}
            </small>
          </span>
          <b>{amount(e)}</b>
        </li>
      ))}
    </ul>
  );
}

function Sealed() {
  const { bank } = useApp();
  const [lines, setLines] = useState<Outside[] | null>(null);
  useEffect(() => {
    let gone = false;
    void bank?.outside().then((l) => {
      if (!gone) setLines(l);
    });
    return () => {
      gone = true;
    };
  }, [bank]);
  return (
    <ul className="log sealed">
      {lines?.map((l, i) => (
        <li key={i}>
          <span>
            {l.what}
            <small>
              {moment(l.time)}
              {l.names.length > 1 ? `. ${l.names.length} addresses listed` : ''}
            </small>
          </span>
          <b>{l.open !== null ? money(l.open) : <code>{l.sealed.slice(0, 14)}</code>}</b>
        </li>
      ))}
    </ul>
  );
}

const SHOWS = [
  ['All', () => true],
  ['Received', (e: Entry) => !away(e) && e.kind !== 'letter'],
  ['Sent', away],
] as const;

export function ActivityView() {
  const { opened, look } = useApp();
  const [find, setFind] = useState('');
  const [outside, setOutside] = useState(false);
  const [show, setShow] = useState(0);
  if (!opened) return null;
  const entries = opened.entries
    .filter(SHOWS[show]![1])
    .filter((e) => nice(e).toLowerCase().includes(find.trim().toLowerCase()));
  return (
    <div className="sheet activity">
      <h1>Activity</h1>
      <div className="bar-row">
        <div className="chips">
          {!outside &&
            SHOWS.map(([name], i) => (
              <button key={name} type="button" aria-pressed={show === i} onClick={() => setShow(i)}>
                {name}
              </button>
            ))}
        </div>
        {look === 'simple' && !outside && (
          <input
            className="find"
            type="search"
            placeholder="Search activity"
            aria-label="Search activity"
            value={find}
            onChange={(e) => setFind(e.target.value)}
          />
        )}
        <button
          type="button"
          className="flip"
          role="switch"
          aria-checked={outside}
          aria-label="Public view"
          onClick={() => setOutside(!outside)}
        >
          <span data-on={!outside}>Your view</span>
          <span data-on={outside}>Public view</span>
        </button>
      </div>
      {outside && (
        <p className="hint">
          Anyone can read these records on BNB Chain. PINs and balances are encrypted.
        </p>
      )}
      {outside ? (
        <Sealed />
      ) : entries.length ? (
        look === 'simple' ? (
          <Feed entries={entries} />
        ) : (
          <Log entries={entries} />
        )
      ) : (
        <p className="hint">{find ? 'No results.' : 'No activity yet.'}</p>
      )}
    </div>
  );
}
