import { useEffect, useMemo, useRef, useState } from 'react';
import { DemoLedger } from '../core/demo';
import { readAlarm, readLetter } from '../core/chain';
import { readLetterLink, readWatchLink } from '../core/links';
import { money, moment, short } from '../core/money';
import { place } from '../core/places';
import { useApp } from '../state/app';
import { Button } from './controls';

const isDemo = () => new URLSearchParams(location.search).has('demo');
const long = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

export function Letter() {
  const link = useMemo(() => readLetterLink(location.hash), []);
  const [letter, setLetter] = useState<
    { atLeast: bigint; enough: boolean; time: number } | null | 'reading' | 'bad'
  >('reading');
  useEffect(() => {
    if (!link) return setLetter('bad');
    const read = isDemo()
      ? DemoLedger.letter(link.me, link.index, link.secret)
      : readLetter(place(), link.me, link.index, link.secret);
    read.then((l) => setLetter(l ?? 'bad')).catch(() => setLetter('bad'));
  }, [link]);
  if (letter === 'reading')
    return (
      <main className="alone">
        <article className="letterhead" aria-busy="true">
          <p className="lead">Checking letter</p>
        </article>
      </main>
    );
  if (letter === 'bad' || !letter || !link) {
    return (
      <main className="alone">
        <article className="letterhead">
          <h1>Letter unavailable</h1>
          <p className="lead">
            {isDemo()
              ? 'Demo letters only open in the same browser that created them.'
              : 'This link is incomplete or was changed. Ask the sender for the full link.'}
          </p>
        </article>
      </main>
    );
  }
  return (
    <main className="alone">
      <article className="letterhead">
        <header>
          <b className="mark">Innerfold</b>
          <time>{long.format(letter.time)}</time>
        </header>
        <p>To whom it may concern,</p>
        {letter.enough ? (
          <p className="claim">
            The owner of account <code>{short(link.me)}</code> had at least{' '}
            <strong>{money(letter.atLeast)}</strong> on {moment(letter.time)}.
          </p>
        ) : (
          <p className="claim">
            The owner of account <code>{short(link.me)}</code> did <strong>not</strong> have{' '}
            {money(letter.atLeast)} on {moment(letter.time)}.
          </p>
        )}
        <p>
          The exact balance is private and is not included in this letter.{' '}
          {isDemo()
            ? 'This is a demo letter. Funds have no real value.'
            : 'The contract compared both amounts while encrypted. Your browser has just verified the result on BNB Chain.'}
        </p>
        <footer>
          <span className="stamp" data-ok={letter.enough}>
            {letter.enough ? 'Confirmed' : 'Not confirmed'}
          </span>
          <Button tone="line" onClick={() => print()}>
            Print
          </Button>
        </footer>
      </article>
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
              We tested seven cases from the same starting point. Each used 3,082,518 gas and wrote
              107 events.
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
            <li>PINs cannot be recovered or reset.</li>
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
