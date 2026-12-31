import { useEffect } from 'react';
import { DemoLedger } from './core/demo';
import { AppProvider, useApp } from './state/app';
import { Desk } from './ui/Desk';
import { Room } from './ui/vault/Room';
import { Stage } from './ui/vault/Stage';
import { SiteFooter } from './ui/site/SiteFooter';
import { SiteHeader } from './ui/site/SiteHeader';
import { Front } from './ui/front/Front';
import { How, Letter, Watch } from './ui/Links';
import { Launch } from './ui/Launch';
import { Pay } from './ui/Pay';

export function App() {
  return (
    <AppProvider>
      <Pages />
    </AppProvider>
  );
}

function Pages() {
  const { path, look, enter, go, phase, gate } = useApp();
  useEffect(() => {
    if (path !== '/try') return;
    void enter(new DemoLedger()).then(() => go('/wallet', { keep: true }));
  }, [path, enter, go]);
  if (path === '/letter') return <Letter />;
  if (path === '/watch') return <Watch />;
  if (path === '/pay') return <Pay />;
  if (path === '/launch') return <Launch />;
  if (path === '/how')
    return (
      <>
        <SiteHeader />
        <How />
        <SiteFooter />
      </>
    );
  const front = path === '/';
  const plain =
    path === '/try' ||
    (path === '/wallet' && (phase === 'checking' || (phase === 'locked' && gate !== 'pin')));
  return (
    <Stage on={look === 'vault' && !front} quiet={plain}>
      {front ? <Front /> : look === 'vault' ? <Room /> : <Desk />}
    </Stage>
  );
}
