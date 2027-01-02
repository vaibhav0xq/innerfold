import { useCallback, useEffect, useRef, useState } from 'react';
import type { Act } from '../../journey/journey';
import { DEMO_FAKE, DEMO_PIN } from '../../core/demo';
import { Button } from '../controls';
import { useApp } from '../../state/app';
import { Ways } from './Ways';
import { endings, intro } from './story';
import { Words } from './Words';

export interface Stage {
  direct(act: Act, typed: string, pressed: string | null): void;
  keyAt(x: number, y: number): string | null;
}

type Ending = 'real' | 'fake' | 'empty';
const PINS = [
  { name: 'Fake PIN', pin: DEMO_FAKE },
  { name: 'Real PIN', pin: DEMO_PIN },
  { name: 'Any other PIN', pin: '640275' },
] as const;
const endingOf = (pin: string): Ending =>
  pin === DEMO_PIN ? 'real' : pin === DEMO_FAKE ? 'fake' : 'empty';

/** The first screen: someone forces you to open the wallet and your PIN decides how it ends. */
export function Holdup({ stage, on, ready }: { stage: Stage | null; on: boolean; ready: boolean }) {
  const { go } = useApp();
  const [act, setAct] = useState<Act>('calm');
  const [end, setEnd] = useState<Ending | null>(null);
  const [typed, setTyped] = useState('');
  const [pressed, setPressed] = useState<string | null>(null);
  const timers = useRef<number[]>([]);
  const later = useCallback((ms: number, fn: () => void) => {
    timers.current.push(window.setTimeout(fn, ms));
  }, []);
  const stop = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, []);

  useEffect(() => stage?.direct(act, typed, pressed), [stage, act, typed, pressed]);

  const again = useCallback(() => {
    stop();
    setEnd(null);
    setTyped('');
    setPressed(null);
    setAct('ask');
  }, [stop]);

  // The robber arrives shortly after the page opens and again when the visitor returns to the top.
  useEffect(() => {
    if (!on || !ready) return;
    const t = window.setTimeout(() => setAct('ask'), 1500);
    return () => {
      clearTimeout(t);
      stop();
      setAct('calm');
      setEnd(null);
      setTyped('');
      setPressed(null);
    };
  }, [on, ready, stop]);

  const finish = useCallback(
    (pin: string) => {
      const ending = endingOf(pin);
      later(260, () => {
        setPressed(null);
        setAct(ending);
      });
      later(900, () => setEnd(ending));
      later(ending === 'real' ? 2600 : 3000, () => setAct('gone'));
    },
    [later],
  );

  const press = useCallback(
    (key: string) => {
      if (act !== 'ask' || typed.length === 6) return;
      setPressed(key);
      const next =
        key === 'Clear' ? '' : key === 'Back' ? typed.slice(0, -1) : `${typed}${key}`.slice(0, 6);
      setTyped(next);
      if (next.length === 6) finish(next);
      else later(140, () => setPressed(null));
    },
    [act, typed, finish, later],
  );

  const fill = (pin: string) => {
    stop();
    setAct('ask');
    [...pin].forEach((c, i) =>
      later(110 * i, () => {
        setPressed(c);
        setTyped(pin.slice(0, i + 1));
      }),
    );
    later(110 * 6, () => finish(pin));
  };

  // Keys of the phone in the picture and of the keyboard.
  useEffect(() => {
    if (!on || !stage) return;
    const free = (e: Event) =>
      !(e.target as HTMLElement).closest?.('a, button, input, textarea, select, dialog');
    const down = (e: PointerEvent) => {
      const key = free(e) && stage.keyAt(e.clientX, e.clientY);
      if (key) press(key);
    };
    const over = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      document.documentElement.toggleAttribute(
        'data-key',
        Boolean(free(e) && stage.keyAt(e.clientX, e.clientY)),
      );
    };
    const type = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('Back');
    };
    window.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', over, { passive: true });
    window.addEventListener('keydown', type);
    return () => {
      window.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', over);
      window.removeEventListener('keydown', type);
      document.documentElement.removeAttribute('data-key');
    };
  }, [on, stage, press]);

  const asks = on && act === 'ask';
  const shown = end && endings[end];
  return (
    <>
      <p className="robber-says" data-on={asks} aria-hidden={!asks}>
        “Open your wallet.”
      </p>
      <div className="say first" data-on={on && !end} data-light={!ready} inert={!on || !!end}>
        <Words as="h1" id="title" text={intro.title} on={on && !end} />
        <p>
          {intro.text} <span className="wide-only">{intro.more}</span>
        </p>
        <div className="plates" role="group" aria-label="Enter a PIN">
          {PINS.map((x) => (
            <button key={x.pin} type="button" onClick={() => fill(x.pin)}>
              <b>{x.pin.replace(/(\d{3})/, '$1 ')}</b>
              <small>{x.name}</small>
            </button>
          ))}
        </div>
        <Ways />
      </div>
      <div className="say first ending" data-on={on && !!end} inert={!on || !end} role="status">
        {shown && (
          <>
            <Words text={shown.title} on />
            <p>{shown.text}</p>
            <div className="ways">
              <button type="button" className="again" onClick={again}>
                Try another PIN
              </button>
              <Button tone="plain" onClick={() => go('/try')}>
                Try the demo
              </Button>
            </div>
          </>
        )}
      </div>
    </>
  );
}
