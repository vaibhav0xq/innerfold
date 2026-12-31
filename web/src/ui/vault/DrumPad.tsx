import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../../state/app';
import { stageText } from '../controls';
import type { PinScreenProps } from '../wallet/PinScreen';
import { Counter, Lines, Pad, left } from './Counter';
import { narrow, useScene } from './Stage';

const STAGES = ['seal', 'sign', 'chain', 'read'] as const;

export function DrumPad({
  title,
  lead,
  bad,
  shake,
  busy,
  extra,
  linger,
  landed,
  onDone,
}: PinScreenProps) {
  const { vault, onPick } = useScene();
  const { stage, bank } = useApp();
  const [typed, setTyped] = useState('');
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => setTyped(''), [shake]);
  useEffect(() => vault?.type(typed), [vault, typed]);
  useEffect(() => vault?.inset(0, narrow() ? innerHeight * 0.46 : 0), [vault]);
  useEffect(() => {
    vault?.wait(Boolean(busy));
    return () => vault?.wait(false);
  }, [vault, busy]);

  const digit = useCallback((d: string) => setTyped((t) => (t.length < 6 ? t + d : t)), []);
  const back = useCallback(() => setTyped((t) => t.slice(0, -1)), []);
  const clear = useCallback(() => setTyped(''), []);

  useEffect(() => {
    if (typed.length !== 6) return;
    const t = setTimeout(() => done.current(typed), linger ? 1750 : 60);
    return () => clearTimeout(t);
  }, [typed, linger]);

  useEffect(() => {
    if (busy || !vault) return;
    onPick.current = setTyped;
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest('input')) return;
      if (/^\d$/.test(e.key)) digit(e.key);
      else if (e.key === 'Backspace') back();
      else if (e.key === 'Escape') clear();
    };
    window.addEventListener('keydown', key);
    return () => {
      onPick.current = null;
      window.removeEventListener('keydown', key);
    };
  }, [busy, vault, onPick, digit, back, clear]);

  const wallet = bank?.walletName ?? 'your wallet';
  const lines = [
    '1,000,000 boxes',
    ...left.slice(0, 5),
    landed ?? '1 box left',
    ...STAGES.map((s) => stageText(s, bank?.asks ?? false, wallet)),
  ];
  const at = busy ? 7 + Math.max(0, stage ? STAGES.indexOf(stage) : 0) : typed.length;
  return (
    <div className="signs">
      <div className="sign title">
        <h1>{title}</h1>
        <p className="lead" role="status" data-bad={bad}>
          {lead}
        </p>
        {!busy && extra}
      </div>
      <div className="sign plate" data-busy={busy}>
        <Counter value={typed} />
        <Lines lines={lines} at={at} />
        <Pad onDigit={digit} onClear={clear} onBack={back} />
      </div>
    </div>
  );
}
