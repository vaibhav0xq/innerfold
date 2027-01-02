import { useEffect, useRef, useState } from 'react';
import { DEMO_FAKE, DEMO_PIN } from '../../core/demo';

const PINS = [
  { decoy: false, name: 'Real PIN', pin: DEMO_PIN, shows: '$184,300' },
  { decoy: true, name: 'Fake PIN', pin: DEMO_FAKE, shows: '$48' },
] as const;

/** Two PINs to try on the first screen. Shows the fake one once by itself. */
export function PinPlay({ on, onPlay }: { on: boolean; onPlay(decoy: boolean): void }) {
  const [decoy, setDecoy] = useState(false);
  const touched = useRef(false);
  const pick = (next: boolean) => {
    setDecoy(next);
    onPlay(next);
  };
  useEffect(() => {
    if (on) return;
    setDecoy(false);
    onPlay(false);
  }, [on, onPlay]);
  useEffect(() => {
    if (!on || touched.current || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const show = (next: boolean) => {
      if (touched.current) return;
      setDecoy(next);
      onPlay(next);
    };
    const there = window.setTimeout(() => show(true), 4200);
    const back = window.setTimeout(() => {
      show(false);
      touched.current = true;
    }, 8600);
    return () => {
      clearTimeout(there);
      clearTimeout(back);
    };
  }, [on, onPlay]);
  return (
    <div className="pin-play" role="group" aria-label="Try both PINs">
      {PINS.map((x) => (
        <button
          key={x.name}
          type="button"
          aria-pressed={decoy === x.decoy}
          onClick={() => {
            touched.current = true;
            pick(x.decoy);
          }}
        >
          <small>{x.name}</small>
          <b>{x.pin}</b>
          <span>{x.shows}</span>
        </button>
      ))}
    </div>
  );
}
