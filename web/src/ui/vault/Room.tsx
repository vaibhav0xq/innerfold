import { useEffect, useRef, useState } from 'react';
import { useApp } from '../../state/app';
import { Header } from '../Header';
import { Leaf } from '../Leaf';
import { Shell } from '../wallet/Shell';
import { Unlock } from '../wallet/Unlock';
import { Inside, Join } from '../wallet/Wallet';
import { Sample } from './Sample';
import { fly, useScene } from './Stage';

export function Room() {
  const { path, phase, opened, pin, error, clearError, doing, gate } = useApp();
  const { vault } = useScene();
  const [shown, setShown] = useState(false);
  const last = useRef({ pin: '', dollars: -1 });
  const open = path === '/wallet' && phase === 'open' && opened !== null;
  const dollars = opened ? Number(opened.money) / 1e6 : 0;

  useEffect(() => {
    if (!vault || !open) return;
    let timer = 0;
    let stop = () => {};
    vault.onArrive = () => {
      timer = window.setTimeout(() => setShown(true), 1150);
    };
    vault.wait(false);
    if (last.current.pin && last.current.pin !== pin) {
      setShown(false);
      stop = fly(vault, pin, dollars);
    } else {
      vault.type(pin);
      vault.reveal(dollars);
    }
    last.current = { pin, dollars };
    return () => {
      stop();
      clearTimeout(timer);
      vault.onArrive = null;
    };
  }, [vault, open, pin]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open || last.current.dollars === dollars) return;
    last.current.dollars = dollars;
    vault?.swap(dollars);
  }, [vault, open, dollars]);

  useEffect(() => {
    if (open) return;
    setShown(false);
    last.current = { pin: '', dollars: -1 };
  }, [open]);

  const asking = path === '/wallet' && (phase === 'join' || (phase === 'locked' && gate === 'pin'));
  useEffect(() => {
    if (!open && !asking) vault?.type('');
  }, [vault, open, asking]);

  if (path !== '/wallet' || phase === 'checking' || (phase === 'locked' && gate !== 'pin'))
    return (
      <>
        {!vault && <Sample />}
        <Shell />
      </>
    );
  return (
    <>
      <Header />
      {!vault && <Sample />}
      <main className="room">
        {open ? (
          <Leaf wide shown={shown}>
            <Inside />
          </Leaf>
        ) : phase === 'join' ? (
          <Join />
        ) : phase === 'locked' ? (
          <Unlock />
        ) : null}
        {error && !doing && phase === 'join' && (
          <p className="toast" role="alert">
            {error}
            <button type="button" onClick={clearError}>
              OK
            </button>
          </p>
        )}
      </main>
    </>
  );
}
