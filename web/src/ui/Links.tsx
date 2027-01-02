import { useEffect, useMemo, useRef, useState } from 'react';
import { DemoLedger } from '../core/demo';
import { findVisit, readAlarm, readLetter } from '../core/chain';
import { readLetterLink, readWatchLink } from '../core/links';
import { moment } from '../core/money';
import { place } from '../core/places';
import type { Hex } from '../core/types';
import { useApp } from '../state/app';
import { Button } from './controls';
import { LetterPaper } from './LetterPaper';

const isDemo = () => new URLSearchParams(location.search).has('demo');

type Checked = { atLeast: bigint; enough: boolean; time: number; checked: number };

export function Letter() {
  const link = useMemo(() => readLetterLink(location.hash), []);
  const [letter, setLetter] = useState<Checked | 'reading' | 'bad' | 'failed'>('reading');
  const [tx, setTx] = useState<Hex | null>(null);
  const [round, setRound] = useState(0);
  const demo = isDemo();
  useEffect(() => {
    if (!link) return setLetter('bad');
    let gone = false;
    setLetter('reading');
    const read = demo
      ? DemoLedger.letter(link.me, link.index, link.secret)
      : readLetter(place(), link.me, link.index, link.secret);
    read
      .then((l) => {
        if (gone) return;
        setLetter(l ? { ...l, checked: Date.now() } : 'bad');
        if (l && !demo)
          findVisit(place(), link.me, l.time)
            .then((hash) => !gone && setTx(hash))
            .catch(() => {});
      })
      .catch(() => !gone && setLetter('failed'));
    return () => {
      gone = true;
    };
  }, [link, round, demo]);
  if (letter === 'reading')
    return (
      <main className="alone">
        <article className="letterhead" aria-busy="true">
          <p className="lead" role="status">
            {demo ? 'Checking letter' : 'Checking letter on BNB Chain. This takes a few seconds.'}
          </p>
        </article>
      </main>
    );
  if (typeof letter === 'string' || !link)
    return (
      <main className="alone">
        <article className="letterhead">
          <h1>{letter === 'failed' ? 'Letter not verified' : 'Letter unavailable'}</h1>
          <p className="lead">
            {letter === 'failed'
              ? 'The network did not confirm this letter. The link may be changed or your connection is down.'
              : demo
                ? 'Demo letters only open in the same browser that created them.'
                : 'This link is incomplete or was changed. Ask the sender for the full link.'}
          </p>
          {letter === 'failed' && (
            <Button tone="line" onClick={() => setRound(round + 1)}>
              Try again
            </Button>
          )}
        </article>
      </main>
    );
  return (
    <main className="alone">
      <LetterPaper
        me={link.me}
        amount={letter.atLeast}
        time={letter.time}
        demo={demo}
        result={{ enough: letter.enough, checked: letter.checked, link: location.href, tx }}
      />
      <div className="letter-tools">
        <Button tone="line" onClick={() => setRound(round + 1)}>
          Check again
        </Button>
        <Button tone="line" onClick={() => print()}>
          Print or save PDF
        </Button>
      </div>
    </main>
  );
}

export function Watch() {
  const link = useMemo(() => readWatchLink(location.hash), []);
  const [at, setAt] = useState<number | null | 'reading' | 'bad'>('reading');
  const [checked, setChecked] = useState(0);
  const [bell, setBell] = useState(
    typeof Notification !== 'undefined' && Notification.permission === 'granted',
  );
  const told = useRef(0);
  const [lost, setLost] = useState(false);
  useEffect(() => {
    if (!link) return setAt('bad');
    let stop = false;
    let timer = 0;
    const look = async () => {
      try {
        const now = isDemo()
          ? await DemoLedger.alarm(link.me, link.secret)
          : await readAlarm(place(), link.me, link.secret);
        if (stop) return;
        setAt(now === null ? 'bad' : now);
        setChecked(Date.now());
        setLost(false);
      } catch {
        if (!stop) setLost(true);
      }
      if (!stop) timer = window.setTimeout(look, isDemo() ? 1500 : 20_000);
    };
    void look();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [link]);
  const red = typeof at === 'number' && at > 0;
  useEffect(() => {
    document.title = red
      ? 'Call them now'
      : at === 'bad'
        ? 'Link not active'
        : at === 'reading'
          ? 'Checking for alerts'
          : lost
            ? 'Connection lost'
            : 'No alerts';
    if (red && at !== told.current) {
      told.current = at as number;
      navigator.vibrate?.([400, 200, 400]);
      try {
        if (bell)
          new Notification('Call them now', {
            body: 'Their fake PIN was just used.',
            requireInteraction: true,
          });
      } catch {}
    }
  }, [red, at, bell, lost]);
  if (at === 'reading')
    return (
      <main className="watch" aria-busy="true">
        <p>{lost ? 'Cannot connect. Trying again.' : 'Checking for alerts'}</p>
      </main>
    );
  if (at === 'bad')
    return (
      <main className="watch">
        <h1>This link is no longer active</h1>
        <p>
          {isDemo()
            ? 'Demo alerts only work in the same browser that created the link.'
            : 'Ask your contact for a new link.'}
        </p>
      </main>
    );
  return (
    <main className="watch" data-red={red} role="status">
      <h1>{red ? 'Call them now' : lost ? 'Connection lost' : 'No alerts'}</h1>
      {red ? (
        <p>
          Their fake PIN was used on {moment(at as number)}. Someone may be forcing them to unlock
          their wallet. Do not mention this page when you call.
        </p>
      ) : lost ? (
        <p>
          This page cannot check for alerts right now. It keeps trying. Check your internet
          connection.
        </p>
      ) : (
        <p>
          You are someone's alert contact. This page warns you if they are forced to unlock their
          wallet. Keep it open to receive alerts.
        </p>
      )}
      {!red && !bell && typeof Notification !== 'undefined' && (
        <Button
          tone="line"
          onClick={() =>
            void Notification.requestPermission().then((p) => setBell(p === 'granted'))
          }
        >
          Turn on notifications
        </Button>
      )}
      <small>
        Last checked{' '}
        {new Intl.DateTimeFormat('en-GB', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }).format(checked)}
      </small>
    </main>
  );
}

export function How() {
  const { go } = useApp();
  return (
    <main className="alone" id="content">
      <article className="how">
        <h1>Privacy and security</h1>
        <div className="two">
          <section>
            <h2>Private</h2>
            <ul>
              <li>Your balance</li>
              <li>Amounts you send to other Innerfold users</li>
              <li>Who receives a payment. Each one lists four possible recipients</li>
              <li>Which PIN you entered</li>
              <li>Whether you use a fake PIN</li>
              <li>Whether silent alarm was triggered</li>
            </ul>
          </section>
          <section>
            <h2>Public</h2>
            <ul>
              <li>That your address has an Innerfold account</li>
              <li>When you use your account</li>
              <li>Amounts you deposit or withdraw</li>
            </ul>
          </section>
        </div>
        <section className="topic">
          <h2>How fake PINs stay private</h2>
          <div>
            <p>
              Your PIN is encrypted on your device. The contract compares it with all three account
              slots without decrypting it, then runs the same steps for each slot. Real, fake and
              unknown PINs all produce the same kind of record.
            </p>
            <p>
              We tested seven cases from the same starting point. Each used 3,705,165 gas and wrote
              135 events.
            </p>
          </div>
        </section>
        <section className="topic">
          <h2>How your balance is decrypted</h2>
          <p>
            Permission to read an encrypted value cannot be taken back. For that reason your wallet
            address never receives it. Each unlock creates a temporary key on your device and
            deletes it when you lock. Someone who takes your device later cannot use it to read past
            balances.
          </p>
        </section>
        <section className="topic">
          <h2>Known limits</h2>
          <ul>
            <li>
              A daily limit protects your real account only if you keep it low. Someone who knows
              your PIN can take that amount every day until you move your funds.
            </li>
            <li>
              A new PIN can be requested with your wallet alone. It applies after 7 days unless your
              current PIN is entered, so open your account at least once a week.
            </li>
            <li>The contract has not been audited. Use test funds only.</li>
            <li>
              Encryption keys are held by a network run by Zama and its partners. If enough of them
              worked together, they could decrypt balances.
            </li>
            <li>
              A decoy account does not show payments above $20 from other people. Someone who sends
              you more and then makes you unlock could notice.
            </li>
            <li>
              Someone with technical skills and your unlocked device could find out that an account
              is a decoy.
            </li>
            <li>Never give two accounts the same PIN. Your real account would open first.</li>
            <li>
              A fake PIN cannot guarantee your safety. In a robbery, protect yourself before your
              funds.
            </li>
          </ul>
        </section>
        <Button onClick={() => go('/wallet')}>Open wallet</Button>
      </article>
    </main>
  );
}
