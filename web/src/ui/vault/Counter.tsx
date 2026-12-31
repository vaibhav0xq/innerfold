import { memo, type CSSProperties } from 'react';

const at = (n: number) => ({ '--n': n }) as CSSProperties;
const six = [0, 1, 2, 3, 4, 5];
const ten = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

export function Counter({ value }: { value: string }) {
  return (
    <div className="counter" aria-hidden="true">
      {six.map((i) => (
        <span key={i} className="drum">
          <span className="strip" style={at(value[i] === undefined ? 0 : Number(value[i]) + 1)}>
            <i />
            {ten.map((n) => (
              <i key={n}>{n}</i>
            ))}
          </span>
        </span>
      ))}
      <span className="shades">
        {six.map((i) => (
          <i key={i} />
        ))}
      </span>
      <span className="ring" data-gone={value.length === 6} style={at(Math.min(value.length, 5))} />
    </div>
  );
}

export const left = [
  '100,000 boxes left',
  '10,000 boxes left',
  '1,000 boxes left',
  '100 boxes left',
  '10 boxes left',
  '1 box left',
];

export function Lines({ lines, at: now }: { lines: readonly string[]; at: number }) {
  return (
    <>
      <div className="count" aria-hidden="true">
        <div className="reel" style={at(now)}>
          {lines.map((line, i) => {
            const number = /^[\d,]+/.exec(line)?.[0];
            return (
              <p key={i}>
                {number ? (
                  <>
                    <b>{number}</b>
                    {line.slice(number.length)}
                  </>
                ) : (
                  line
                )}
              </p>
            );
          })}
        </div>
      </div>
      <p className="tell" aria-live="polite">
        {now > 0 ? lines[now] : ''}
      </p>
    </>
  );
}

function Key({
  label,
  quiet = false,
  onPress,
}: {
  label: string;
  quiet?: boolean;
  onPress(): void;
}) {
  return (
    <button
      type="button"
      className={quiet ? 'quiet' : 'key'}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        if (e.pointerType === 'touch') navigator.vibrate?.(8);
        onPress();
      }}
      onClick={(e) => {
        if (e.detail === 0) onPress();
      }}
    >
      <span>{label}</span>
    </button>
  );
}

export const Pad = memo(function Pad({
  onDigit,
  onClear,
  onBack,
}: {
  onDigit(d: string): void;
  onClear(): void;
  onBack(): void;
}) {
  return (
    <div className="pad">
      {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
        <Key key={d} label={d} onPress={() => onDigit(d)} />
      ))}
      <Key label="Clear" quiet onPress={onClear} />
      <Key label="0" onPress={() => onDigit('0')} />
      <Key label="Back" quiet onPress={onBack} />
    </div>
  );
});
