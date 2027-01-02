import { useState } from 'react';
import { START_LIMIT } from '../../core/types';
import { money, usd } from '../../core/money';
import { Words } from './Words';

const ALL = usd(184_300);
/** A robbery can touch one more calendar day than its length, because the limit resets at 00:00. */
const STAYS = [
  { name: '1 hour', days: 1n },
  { name: '1 day', days: 2n },
  { name: '2 days', days: 3n },
] as const;

/** Compares what an attacker with the real PIN can take from two wallets. */
export function Robbery() {
  const [at, setAt] = useState(0);
  const taken = START_LIMIT * STAYS[at]!.days;
  const rows = [
    { name: 'Ordinary wallet', left: 0n, taken: ALL },
    { name: 'Innerfold', left: ALL - taken, taken },
  ];
  return (
    <section className="robbery" data-top="ink" aria-labelledby="robbery">
      <div className="robbery-said">
        <Words id="robbery" text="Even your real PIN cannot empty it" />
        <p>
          A robber who forces out your real PIN can only take your daily limit. Raising it takes 3
          days and you can cancel it at any time, even if they changed your PIN.
        </p>
      </div>
      <div className="robbery-play">
        <div className="stay" role="radiogroup" aria-label="How long the robber stays">
          <p>The robber stays for</p>
          <div>
            {STAYS.map((s, i) => (
              <button
                key={s.name}
                type="button"
                role="radio"
                aria-checked={at === i}
                onClick={() => setAt(i)}
              >
                {s.name}
              </button>
            ))}
          </div>
        </div>
        {rows.map((r) => (
          <div key={r.name} className="left-over" data-safe={r.left > 0n}>
            <h3>{r.name}</h3>
            <p className="left-sum">
              <b>{money(r.left)}</b> left
            </p>
            <i aria-hidden="true">
              <i style={{ transform: `scaleX(${Number((r.left * 1000n) / ALL) / 1000})` }} />
            </i>
            <small>Robber takes {r.left === 0n ? 'everything' : `at most ${money(r.taken)}`}</small>
          </div>
        ))}
        <p className="robbery-note">
          Example with a balance of {money(ALL)} and a daily limit of {money(START_LIMIT)}, which is
          the default. You can lower it to $0.
        </p>
      </div>
    </section>
  );
}
