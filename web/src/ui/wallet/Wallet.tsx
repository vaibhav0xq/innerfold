import type { ReactNode } from 'react';
import { useApp, type View } from '../../state/app';
import { ActivityView } from './Activity';
import { Join } from './Join';
import { Overview } from './Overview';
import { Add, Receive, Send, TakeOut } from './Moves';
import { Settings } from './Settings';
import { Proof } from './Proof';

export function Screen({ home }: { home: ReactNode }) {
  const { opened, view, setView } = useApp();
  const back = () => setView('home');
  const now = opened?.empty ? 'home' : view;
  const screens: Record<View, ReactNode> = {
    home,
    activity: <ActivityView />,
    add: <Add onBack={back} />,
    send: <Send onBack={back} onOut={() => setView('out')} />,
    receive: <Receive onBack={back} />,
    out: <TakeOut onBack={back} />,
    security: <Settings />,
    proof: <Proof />,
  };
  return (
    <div className="page" key={now}>
      {screens[now]}
    </div>
  );
}

const TABS: [View, string][] = [
  ['home', 'Home'],
  ['activity', 'Activity'],
  ['proof', 'Proof of funds'],
  ['security', 'Settings'],
];

export function Inside() {
  const { opened, doing, view, setView } = useApp();
  if (!opened) return null;
  const tab = TABS.some(([id]) => id === view) ? view : 'home';
  return (
    <div className="inside">
      {!opened.empty && (
        <nav className="tabs" aria-label="Wallet">
          {TABS.map(([id, name]) => (
            <button
              key={id}
              type="button"
              aria-current={tab === id ? 'page' : undefined}
              disabled={Boolean(doing)}
              onClick={() => setView(id)}
            >
              {name}
            </button>
          ))}
        </nav>
      )}
      <Screen home={<Overview go={setView} />} />
    </div>
  );
}

export { Join };
