import type { ReactNode } from 'react';
import { useApp } from '../../state/app';
import { DrumPad } from '../vault/DrumPad';
import { Keypad } from './Keypad';

export interface PinScreenProps {
  title: string;
  lead: ReactNode;
  bad?: boolean;
  shake: number;
  busy?: boolean;
  progress?: ReactNode;
  extra?: ReactNode;
  linger?: boolean;
  landed?: string;
  onDone(pin: string): void;
}

export function PinScreen(props: PinScreenProps) {
  const { look } = useApp();
  if (look === 'vault') return <DrumPad {...props} />;
  const { title, lead, bad, shake, busy, progress, extra, onDone } = props;
  return (
    <div className="screen pin">
      <h1>{title}</h1>
      <p className="lead" role="status" data-bad={bad}>
        {lead}
      </p>
      {progress || extra || null}
      <Keypad onDone={onDone} busy={busy} shake={shake} />
    </div>
  );
}
