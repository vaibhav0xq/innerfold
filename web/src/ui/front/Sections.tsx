import { useEffect, useRef, useState, type PointerEvent as Pressed } from 'react';
import { place } from '../../core/places';
import { useApp } from '../../state/app';
import { Button, TextButton } from '../controls';
import { Words } from './Words';
import { useLookHere } from '../site/useLookHere';
import { LOOKS } from '../site/SiteHeader';
import { Still } from './Pictures';
import { Ways } from './Ways';
import { attacks, facts, marks, more, questions, statement, steps } from './story';

function useSeen<T extends Element>(ratio = 0.5) {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!ref.current) return;
    const eye = new IntersectionObserver(
      ([e]) => {
        if (e?.isIntersecting) {
          setSeen(true);
          eye.disconnect();
        }
      },
      { threshold: ratio },
    );
    eye.observe(ref.current);
    return () => eye.disconnect();
  }, [ratio]);
  return [ref, seen] as const;
}

export function Cases() {
  return (
    <section className="cases" data-top="white">
      <div className="parcel">
        <img
          src="/pictures/parcel.webp"
          width="1500"
          height="2060"
          alt="A parcel on a doorstep. The shadow of the person who brought it falls over it."
          loading="lazy"
          decoding="async"
        />
      </div>
      <div className="told">
        <Words text={attacks.title} />
        <p className="opening">
          {attacks.text}{' '}
          <a href={attacks.source} target="_blank" rel="noreferrer">
            Read the report
          </a>
        </p>
        <ul>
          {attacks.cases.map((c) => (
            <li key={c.place}>
              <h3>
                {c.place}
                <span>{c.time}</span>
              </h3>
              <p>
                {c.text}{' '}
                <a href={c.link} target="_blank" rel="noreferrer">
                  {c.paper}
                </a>
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Receipt({ name, side }: { name: string; side: 'real' | 'fake' }) {
  return (
    <div className="receipt">
      <p className="head">
        <b>{name}</b>
        <span>BNB Chain</span>
      </p>
      <dl>
        {marks.map((m) => (
          <div key={m.what} data-seal={!m.both}>
            <dt>{m.what}</dt>
            <dd>{m.both ?? m[side]}</dd>
          </div>
        ))}
      </dl>
      <p className="end">Public record</p>
    </div>
  );
}

export function Receipts() {
  const [ref, seen] = useSeen<HTMLDivElement>(0.6);
  const [on, setOn] = useState(false);
  const pull = useRef<HTMLDivElement>(null);
  const grip = useRef<{ x: number; from: number; far: number } | null>(null);
  useEffect(() => {
    if (!seen) return;
    const timer = window.setTimeout(() => setOn(true), 900);
    return () => clearTimeout(timer);
  }, [seen]);

  const far = () => {
    const [a, b] = [...(ref.current?.querySelectorAll<HTMLElement>('.spot') ?? [])];
    return a && b
      ? { x: a.offsetLeft - b.offsetLeft, y: a.offsetTop - b.offsetTop }
      : { x: 0, y: 0 };
  };
  useEffect(() => {
    const el = pull.current;
    if (!el) return;
    const lay = () => {
      const { x, y } = far();
      el.style.transform = on ? `translate3d(${x}px, ${y}px, 0)` : '';
    };
    lay();
    window.addEventListener('resize', lay);
    return () => window.removeEventListener('resize', lay);
  }, [on]); // eslint-disable-line react-hooks/exhaustive-deps
  const take = (e: Pressed<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    grip.current = { x: e.clientX, from: on ? far().x : 0, far: far().x };
    e.currentTarget.dataset.held = 'yes';
  };
  const move = (e: Pressed<HTMLDivElement>) => {
    const g = grip.current;
    if (!g || !g.far) return;
    const share = Math.min(1.05, Math.max(-0.05, (g.from + e.clientX - g.x) / g.far));
    const { x, y } = far();
    e.currentTarget.style.transform = `translate3d(${share * x}px, ${share * y}px, 0)`;
  };
  const drop = (e: Pressed<HTMLDivElement>) => {
    const g = grip.current;
    grip.current = null;
    delete e.currentTarget.dataset.held;
    if (!g || !g.far) return;
    const share = (g.from + e.clientX - g.x) / g.far;
    const next = share > 0.5;
    setOn(next);
    if (next === on) {
      const { x, y } = far();
      e.currentTarget.style.transform = on ? `translate3d(${x}px, ${y}px, 0)` : '';
    }
  };
  return (
    <section className="receipts" data-top="shade">
      <div className="said">
        <Words text="Both PINs look identical on the blockchain" />
        <p>
          Every unlock creates a public record. We compared a real PIN with a fake one. Both used
          the same gas and wrote the same number of events. Only the encrypted data differs.
        </p>
        <TextButton onClick={() => setOn(!on)}>
          {on ? 'Separate records' : 'Overlay records'}
        </TextButton>
      </div>
      <div className="slips" ref={ref} data-on={on}>
        <div className="spot">
          <Receipt name="Real PIN" side="real" />
        </div>
        <div className="spot">
          <p className="zero" aria-hidden={!on}>
            <b>0</b>
            <span>
              differences in gas
              <br />
              and events
            </span>
          </p>
          <div
            className="over"
            ref={pull}
            onPointerDown={take}
            onPointerMove={move}
            onPointerUp={drop}
            onPointerCancel={drop}
          >
            <Receipt name="Fake PIN" side="fake" />
          </div>
        </div>
        <p className="source">Measured in our own contract tests.</p>
      </div>
    </section>
  );
}

export function Alarm() {
  const [ref, seen] = useSeen<HTMLElement>(0.55);
  const [red, setRed] = useState(false);
  useEffect(() => {
    if (!seen) return;
    const timer = window.setTimeout(() => setRed(true), 700);
    return () => clearTimeout(timer);
  }, [seen]);
  return (
    <section className="alarm" ref={ref} id="alarm" data-top="night" data-red={red}>
      <Still
        name="night"
        alt="A bedside table at night. The phone on it lights up red and says: call them now."
      />
      <div className="lit" aria-hidden="true">
        <Still name="night-red" alt="" />
      </div>
      <div className="says still">
        <h2>Alert someone you trust</h2>
        <p>
          Share a private alert page with one contact. If your fake PIN is used with silent alarm
          on, their page tells them to call you. Your real account appears empty for 24 hours.
        </p>
        <TextButton onClick={() => setRed(!red)}>
          {red ? 'Reset alert' : 'Preview alert'}
        </TextButton>
      </div>
    </section>
  );
}

export function More() {
  return (
    <section className="more" id="features" data-top="white">
      {more.map((m) => (
        <figure key={m.id} className={m.id}>
          <img
            src={`/pictures/${m.id}.webp`}
            width={m.size[0]}
            height={m.size[1]}
            alt={m.alt}
            loading="lazy"
            decoding="async"
          />
          <figcaption>
            <h2>{m.title}</h2>
            <p>{m.text}</p>
          </figcaption>
        </figure>
      ))}
    </section>
  );
}

export function Product() {
  const [fake, setFake] = useState(false);
  const shot = (name: string, alt: string, on: boolean) => (
    <picture data-on={on} aria-hidden={!on}>
      <source media="(max-width: 760px)" srcSet={`/pictures/app-${name}-phone.webp`} />
      <img
        src={`/pictures/app-${name}.webp`}
        width="1600"
        height="1000"
        alt={alt}
        loading="lazy"
        decoding="async"
      />
    </picture>
  );
  return (
    <section className="product" id="wallet" data-top="sun">
      <div className="product-said">
        <Words text="One wallet, two accounts" />
        <div>
          <p>
            Send, receive and prove your funds from one page. Switch the PIN to see what each one
            opens.
          </p>
          <div className="which" role="radiogroup" aria-label="PIN">
            <button type="button" role="radio" aria-checked={!fake} onClick={() => setFake(false)}>
              Real PIN
            </button>
            <button type="button" role="radio" aria-checked={fake} onClick={() => setFake(true)}>
              Fake PIN
            </button>
          </div>
        </div>
      </div>
      <div className="product-shot">
        {shot(
          'real',
          'The wallet after the real PIN: a balance of $184,300 with a chart, activity and a form to send money',
          !fake,
        )}
        {shot(
          'fake',
          'The wallet after the fake PIN: a balance of $48 with small payments of its own',
          fake,
        )}
      </div>
    </section>
  );
}

export function Setup() {
  return (
    <section className="setup" data-top="white">
      <ol>
        {steps.map((s) => (
          <li key={s.title}>
            <Words text={s.title} />
            <p>{s.text}</p>
          </li>
        ))}
      </ol>
      <Ways />
    </section>
  );
}

export function Statement() {
  const { go } = useApp();
  const [mine, setMine] = useState(false);
  return (
    <section className="statement" id="security" data-top="blue">
      <div className="said">
        <Words text="What the blockchain shows" />
        <p>
          PINs and payment amounts are encrypted on your device before they are sent. Deposits from
          regular wallets and withdrawals to them stay public.
        </p>
        <Button tone="light" aria-pressed={mine} onClick={() => setMine(!mine)}>
          {mine ? 'View as public' : 'View as owner'}
        </Button>
        <a
          className="onward"
          href="/how"
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey) return;
            e.preventDefault();
            go('/how');
          }}
        >
          Read about privacy
        </a>
      </div>
      <div className="paper" data-mine={mine}>
        <p className="head">
          <b>Innerfold</b>
          <span>{mine ? 'Owner view' : 'Public view'}</span>
        </p>
        <dl>
          {statement.map((l) => (
            <div key={l.what}>
              <dt>{l.what}</dt>
              <dd>
                {l.open ? (
                  (mine && l.seen) || l.open
                ) : (
                  <span className="bar">
                    <span aria-hidden={!mine}>{l.seen}</span>
                    <i aria-hidden="true" />
                    {!mine && <span className="tell">hidden</span>}
                  </span>
                )}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="facts">
        {facts.map((f) => (
          <div key={f.title}>
            <h3>{f.title}</h3>
            <p>{f.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

export function Looks() {
  const { box, look, pick } = useLookHere<HTMLElement>();
  return (
    <section className="looks-part" id="looks" ref={box} data-top="sun">
      <Still
        name="looks"
        alt="Two phones on a table in the sun. The left one shows the wallet in 3D and the right one the simple wallet."
      />
      <div className="says still">
        <Words text="Choose 3D or Simple" />
        <p>
          Use your wallet in an animated vault or in a clean standard layout. Both have the same
          features. You can switch at any time.
        </p>
        <div className="pick" role="radiogroup" aria-label="How your wallet looks">
          {LOOKS.map(([id, name]) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={look === id}
              onClick={() => pick(id)}
            >
              <b>{name}</b>
              <span>{look === id ? 'Selected' : 'Select'}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Questions() {
  return (
    <section className="questions" id="questions" data-top="white">
      <Words text="Frequently asked questions" />
      <div>
        {questions(Boolean(place().innerfold)).map(([q, a]) => (
          <details key={q}>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
