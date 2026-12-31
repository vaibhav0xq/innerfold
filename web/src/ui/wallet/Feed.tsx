import { useState } from 'react';
import { money, moment, short } from '../../core/money';
import type { Entry } from '../../core/types';
import { nameOf } from '../../core/demo';
import { amount, away, nice } from './Activity';
import { Avatar } from './Avatar';
import { Icon, type IconName } from './Icon';

const TYPES: Record<Entry['kind'], [name: string, icon: IconName | null]> = {
  got: ['Received', null],
  paid: ['Sent', null],
  added: ['Deposit', 'receive'],
  opening: ['Received', null],
  taken: ['Sent', null],
  moved: ['Moved', 'key'],
  back: ['Moved', 'key'],
  elsewhere: ['External payment', 'send'],
  out: ['Withdrawal', 'send'],
  letter: ['Letter', 'proof'],
};
const SUB: Partial<Record<Entry['kind'], string>> = {
  added: 'From connected wallet',
  moved: 'Only you can see this',
  back: 'Only you can see this',
  elsewhere: 'Outside this account',
  out: 'To a regular wallet',
  letter: 'Minimum balance confirmed',
};
const open = (e: Entry) => e.kind === 'added' || e.kind === 'out' || e.kind === 'elsewhere';
const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' });
const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });
const dayOf = (time: number) => {
  const days = Math.round(
    (new Date().setHours(0, 0, 0, 0) - new Date(time).setHours(0, 0, 0, 0)) / 86_400_000,
  );
  return days <= 0 ? 'Today' : days === 1 ? 'Yesterday' : day.format(time);
};

export function Feed({ entries, brief }: { entries: Entry[]; brief?: boolean }) {
  const [shown, setShown] = useState<string | null>(null);
  const days: [string, Entry[]][] = [];
  for (const e of entries) {
    const name = brief ? '' : dayOf(e.time);
    if (days.at(-1)?.[0] === name) days.at(-1)![1].push(e);
    else days.push([name, [e]]);
  }
  return (
    <div className="feed">
      {days.map(([name, list]) => (
        <section key={name}>
          {name && <h3>{name}</h3>}
          <ul>
            {list.map((e) => {
              const [type, icon] = TYPES[e.kind];
              const on = shown === e.id;
              return (
                <li key={e.id} data-open={on}>
                  <button
                    type="button"
                    aria-expanded={on}
                    onClick={() => setShown(on ? null : e.id)}
                  >
                    <Avatar name={nice(e)} icon={icon ?? undefined} />
                    <span className="feed-who">
                      <b>{nice(e)}</b>
                      <small>
                        {SUB[e.kind] ?? type},{' '}
                        {brief
                          ? dayOf(e.time).replace(/^[TY]/, (c) => c.toLowerCase())
                          : clock.format(e.time)}
                      </small>
                    </span>
                    <span className="tag" data-open={open(e)}>
                      <Icon name={open(e) ? 'eye' : 'lock'} />
                      {open(e) ? 'Public' : 'Encrypted'}
                    </span>
                    <b className="feed-sum" data-in={!away(e) && e.kind !== 'letter'}>
                      {amount(e)}
                    </b>
                  </button>
                  {on && (
                    <div className="feed-more">
                      <dl>
                        <dt>You see</dt>
                        <dd>{type}</dd>
                        <dd>
                          {nice(e)}
                          {e.who && nameOf(e.who) ? `, ${short(e.who)}` : ''}
                        </dd>
                        <dd>{amount(e)}</dd>
                      </dl>
                      <dl>
                        <dt>Others see</dt>
                        <dd>
                          {open(e)
                            ? type
                            : e.kind === 'moved' || e.kind === 'back'
                              ? 'A change'
                              : 'A visit'}
                          , {moment(e.time)}
                        </dd>
                        <dd>
                          {e.seats.length > 1
                            ? `${e.seats.length} addresses, no recipient marked`
                            : 'Your address'}
                        </dd>
                        <dd>{open(e) ? money(e.amount) : 'Amount encrypted'}</dd>
                      </dl>
                      {e.link && (
                        <a href={e.link} target="_blank" rel="noreferrer">
                          Open letter
                        </a>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
