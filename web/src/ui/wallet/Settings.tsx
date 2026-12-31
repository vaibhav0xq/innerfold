import { useState, type ReactNode } from 'react';
import { LOCKS, minutes } from '../../core/prefs';
import { place } from '../../core/places';
import { useApp } from '../../state/app';
import { Copy, Toggle } from '../controls';
import { Pins } from './Pins';

type Tab = 'security' | 'appearance' | 'account';
const TABS: [Tab, string][] = [
  ['security', 'Security'],
  ['appearance', 'Appearance'],
  ['account', 'Account'],
];

function OneOf<T extends string | number>({
  label,
  value,
  options,
  onPick,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onPick(next: T): void;
}) {
  return (
    <div className="seg one-of" role="radiogroup" aria-label={label}>
      {options.map(([id, name]) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={value === id}
          onClick={() => onPick(id)}
        >
          {name}
        </button>
      ))}
    </div>
  );
}

function Part({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <section className="part">
      <div className="part-said">
        <h2>{title}</h2>
        <p>{text}</p>
      </div>
      <div className="part-do">{children}</div>
    </section>
  );
}

function AutoLock() {
  const { lockTime, setLockTime } = useApp();
  return (
    <Part title="Auto lock" text="Locks your wallet when you stop using it.">
      <OneOf
        label="Auto lock"
        value={lockTime}
        options={LOCKS.map((m) => [m, minutes(m)] as const)}
        onPick={setLockTime}
      />
    </Part>
  );
}

function Appearance() {
  const { themeChoice, setTheme, look, setLook, hidesBalance, setHidesBalance } = useApp();
  return (
    <>
      <Part title="Theme" text="Colors of your wallet on this device.">
        <OneOf
          label="Theme"
          value={themeChoice}
          options={[
            ['light', 'Light'],
            ['dark', 'Dark'],
            ['device', 'Device'],
          ]}
          onPick={setTheme}
        />
      </Part>
      <Part title="Wallet style" text="3D vault opens a deposit box when you unlock.">
        <OneOf
          label="Wallet style"
          value={look}
          options={[
            ['simple', 'Simple'],
            ['vault', '3D vault'],
          ]}
          onPick={setLook}
        />
      </Part>
      <Part title="Balance" text="Useful when other people can see your screen.">
        <Toggle
          label="Hide balance at start"
          hint="You can show it again with one tap."
          on={hidesBalance}
          onChange={setHidesBalance}
        />
      </Part>
    </>
  );
}

function Account() {
  const { bank, leave, doing } = useApp();
  if (!bank) return null;
  const demo = bank.kind === 'demo';
  return (
    <>
      <Part
        title="Address"
        text={demo ? 'Address of this demo account.' : 'Address of your connected wallet.'}
      >
        <p className="own">{bank.me}</p>
        <Copy text={bank.me}>Copy address</Copy>
      </Part>
      <Part title="Network" text="Where your account lives.">
        <p className="own">{demo ? 'Demo in this browser' : place().chain.name}</p>
      </Part>
      <Part title="Audit" text="Use test funds only.">
        <p className="own">Contract is not audited yet</p>
      </Part>
      <Part
        title="Sign out"
        text="Your account and funds stay safe. You need your PIN again after signing in."
      >
        <div className="links">
          <button type="button" className="text" onClick={leave} disabled={Boolean(doing)}>
            Sign out
          </button>
        </div>
      </Part>
    </>
  );
}

export function Settings() {
  const [tab, setTab] = useState<Tab>('security');
  const { doing, clearError } = useApp();
  const head = (
    <>
      <h1>Settings</h1>
      <div className="chips setting-tabs" role="group" aria-label="Settings">
        {TABS.map(([id, name]) => (
          <button
            key={id}
            type="button"
            aria-pressed={tab === id}
            disabled={Boolean(doing)}
            onClick={() => {
              clearError();
              setTab(id);
            }}
          >
            {name}
          </button>
        ))}
      </div>
    </>
  );
  if (tab === 'security') return <Pins head={head} more={<AutoLock />} />;
  return (
    <div className="sheet pins">
      {head}
      {tab === 'appearance' ? <Appearance /> : <Account />}
    </div>
  );
}
