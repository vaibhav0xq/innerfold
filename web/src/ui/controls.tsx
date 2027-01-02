import {
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';
import { encode } from 'uqr';
import type { Stage } from '../core/types';

export function Button({
  children,
  wide,
  tone = 'felt',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  wide?: boolean;
  tone?: 'felt' | 'line' | 'plain' | 'light';
}) {
  return (
    <button type="button" className={`btn ${tone}${wide ? ' wide' : ''}`} {...rest}>
      <span>{children}</span>
    </button>
  );
}

export function TextButton({ children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className="text" {...rest}>
      {children}
    </button>
  );
}

export function Field({
  label,
  hint,
  big,
  prefix,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: ReactNode;
  big?: boolean;
  prefix?: string;
}) {
  const id = useId();
  return (
    <div className={`field${big ? ' big' : ''}`}>
      <label htmlFor={id}>{label}</label>
      <div className="slot">
        {prefix && <span aria-hidden="true">{prefix}</span>}
        <input
          id={id}
          autoComplete="off"
          spellCheck={false}
          aria-describedby={hint ? `${id}h` : undefined}
          {...rest}
        />
      </div>
      {hint && (
        <p id={`${id}h`} className="hint">
          {hint}
        </p>
      )}
    </div>
  );
}

export function Toggle({
  label,
  hint,
  on,
  disabled,
  onChange,
}: {
  label: string;
  hint: ReactNode;
  on: boolean;
  disabled?: boolean;
  onChange(on: boolean): void;
}) {
  return (
    <button
      type="button"
      className="toggle"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={() => onChange(!on)}
    >
      <span className="what">
        <b>{label}</b>
        <small>{hint}</small>
      </span>
      <span className="track" aria-hidden="true">
        <i />
      </span>
    </button>
  );
}

const says: Record<Stage, string> = {
  seal: 'Encrypting on your device',
  sign: 'Sending transaction',
  chain: 'Waiting for BNB Chain',
  read: 'Decrypting result',
};
export const stageText = (stage: Stage | null, asks: boolean, wallet: string): string =>
  stage === 'sign' && asks ? `Confirm in ${wallet}` : stage ? says[stage] : 'Preparing';

const order: Stage[] = ['seal', 'sign', 'chain', 'read'];
export function Progress({
  stage,
  asks,
  wallet,
}: {
  stage: Stage | null;
  asks: boolean;
  wallet: string;
}) {
  const at = stage ? order.indexOf(stage) : 0;
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    if (stage !== 'read') return;
    const timer = window.setTimeout(() => setSlow(true), 3000);
    return () => clearTimeout(timer);
  }, [stage]);
  return (
    <div className="progress" role="status">
      <p>
        {slow ? 'Zama is computing your result' : stageText(stage, asks, wallet)}
        <small>
          Step {at + 1} of {order.length}
        </small>
      </p>
      <div className="steps" aria-hidden="true">
        {order.map((name, i) => (
          <i key={name} data-name={name} data-state={i < at ? 'done' : i === at ? 'now' : 'next'} />
        ))}
      </div>
      {slow && <small>Usually takes 10 to 20 seconds on testnet.</small>}
    </div>
  );
}

export function Copy({
  text,
  main = false,
  children = 'Copy',
}: {
  text: string;
  main?: boolean;
  children?: ReactNode;
}) {
  const [done, setDone] = useState<'Copied' | 'Select the text to copy it' | null>(null);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <Button
      tone={main ? undefined : 'line'}
      onClick={async () => {
        const ok = await navigator.clipboard.writeText(text).then(
          () => true,
          () => false,
        );
        setDone(ok ? 'Copied' : 'Select the text to copy it');
        clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setDone(null), ok ? 1600 : 4000);
      }}
    >
      {done ?? children}
    </Button>
  );
}

export function Qr({ text, label = 'QR code of the address' }: { text: string; label?: string }) {
  const { data, size } = encode(text, { ecc: 'M', border: 0 });
  const path = data
    .flatMap((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : '')))
    .join('');
  return (
    <svg
      className="qr"
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
    >
      <path d={path} fill="currentColor" />
    </svg>
  );
}

export const Arrow = () => (
  <svg
    className="arrow"
    width="18"
    height="14"
    viewBox="0 0 18 14"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    aria-hidden="true"
  >
    <path d="M0 7h16M10 1l6 6-6 6" />
  </svg>
);
export const Back = () => (
  <svg
    width="18"
    height="14"
    viewBox="0 0 18 14"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    aria-hidden="true"
  >
    <path d="M18 7H2M8 1L2 7l6 6" />
  </svg>
);
