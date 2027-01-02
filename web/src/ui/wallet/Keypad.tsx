import { memo, useCallback, useEffect, useState } from 'react';

function Key({
  label,
  quiet,
  lit,
  onPress,
}: {
  label: string;
  quiet?: boolean;
  lit?: boolean;
  onPress(): void;
}) {
  return (
    <button
      type="button"
      className={quiet ? 'quiet' : undefined}
      data-lit={lit || undefined}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        if (e.pointerType === 'touch') navigator.vibrate?.(8);
        onPress();
      }}
      onClick={(e) => {
        if (e.detail === 0) onPress();
      }}
    >
      {label}
    </button>
  );
}

const Keys = memo(function Keys({
  lit,
  onDigit,
  onClear,
  onBack,
}: {
  lit: string;
  onDigit(d: string): void;
  onClear(): void;
  onBack(): void;
}) {
  return (
    <div className="keys">
      {[...'123456789'].map((d) => (
        <Key key={d} label={d} lit={lit === d} onPress={() => onDigit(d)} />
      ))}
      <Key label="Clear" quiet onPress={onClear} />
      <Key label="0" lit={lit === '0'} onPress={() => onDigit('0')} />
      <Key label="Back" quiet onPress={onBack} />
    </div>
  );
});

export function Keypad({
  onDigits,
  onDone,
  busy,
  shake,
}: {
  onDigits?(count: number): void;
  onDone(pin: string): void;
  busy?: boolean;
  shake?: number;
}) {
  const [typed, setTyped] = useState('');
  // Key that was pressed on a real keyboard, shown on screen for a moment.
  const [lit, setLit] = useState('');
  useEffect(() => setTyped(''), [shake]);
  useEffect(() => onDigits?.(typed.length), [typed, onDigits]);
  useEffect(() => {
    if (!lit) return;
    const t = setTimeout(() => setLit(''), 130);
    return () => clearTimeout(t);
  }, [lit, typed]);

  const digit = useCallback((d: string) => setTyped((t) => (t.length < 6 ? t + d : t)), []);
  const back = useCallback(() => setTyped((t) => t.slice(0, -1)), []);
  const clear = useCallback(() => setTyped(''), []);

  useEffect(() => {
    if (typed.length !== 6) return;
    const t = setTimeout(() => onDone(typed), 140);
    return () => clearTimeout(t);
  }, [typed, onDone]);

  useEffect(() => {
    if (busy) return;
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest('input')) return;
      if (/^\d$/.test(e.key)) {
        digit(e.key);
        setLit(e.key);
      } else if (e.key === 'Backspace') back();
      else if (e.key === 'Escape') clear();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [busy, digit, back, clear]);

  return (
    <div className="keypad" data-busy={busy}>
      <div
        key={shake}
        className={`dots${shake ? ' shake' : ''}`}
        role="img"
        aria-label={`${typed.length} of 6 digits`}
      >
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <i key={i} data-on={i < typed.length} />
        ))}
      </div>
      <Keys lit={lit} onDigit={digit} onClear={clear} onBack={back} />
    </div>
  );
}
