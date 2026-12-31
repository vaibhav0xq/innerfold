import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Vault } from '../../scene/vault';

interface Scene {
  vault: Vault | null;
  onPick: { current: ((digits: string) => void) | null };
}
const nobody = { current: null };
const Context = createContext<Scene>({ vault: null, onPick: nobody });
export const useScene = (): Scene => useContext(Context);

export function Stage({
  on,
  quiet,
  children,
}: {
  on: boolean;
  quiet?: boolean;
  children: ReactNode;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const onPick = useRef<((digits: string) => void) | null>(null);
  const [vault, setVault] = useState<Vault | null>(null);
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    if (!on) return;
    let mine: Vault | null = null;
    let gone = false;
    void (async () => {
      const [{ Vault: Made }] = await Promise.all([
        import('../../scene/vault'),
        document.fonts.ready,
      ]);
      if (gone || !canvas.current) return;
      mine = new Made(canvas.current);
      if (import.meta.env.DEV || location.search.includes('inspect'))
        Object.assign(window, { __vault: mine });
      await mine.start();
      if (gone) return;
      setVault(mine);
      document.documentElement.dataset.ready = 'yes';
    })().catch((e: unknown) => {
      console.error(e);
      setBroken(true);
    });
    return () => {
      gone = true;
      mine?.dispose();
      setVault(null);
      setBroken(false);
      delete document.documentElement.dataset.ready;
    };
  }, [on]);

  const scene = useMemo<Scene>(() => ({ vault, onPick }), [vault]);
  return (
    <Context value={scene}>
      {on && (
        <canvas
          className="scene"
          ref={canvas}
          data-live={Boolean(vault)}
          aria-hidden="true"
          onClick={(e) => {
            const next = vault?.pick(e.clientX, e.clientY);
            if (next) onPick.current?.(next);
          }}
        />
      )}
      {on && <div className="edge" aria-hidden="true" />}
      {children}
      {on && (
        <div className="cover" data-off={Boolean(vault) || broken || quiet} aria-hidden="true" />
      )}
    </Context>
  );
}

export function fly(
  vault: Vault,
  pin: string,
  amount: number,
  { wait = 650, gap = 150 } = {},
  tell?: (digits: string) => void,
): () => void {
  vault.type('');
  tell?.('');
  const timers = [...pin].map((_, i) =>
    window.setTimeout(
      () => {
        const digits = pin.slice(0, i + 1);
        vault.type(digits);
        tell?.(digits);
        if (digits.length === 6) vault.reveal(amount);
      },
      wait + i * gap,
    ),
  );
  return () => timers.forEach(clearTimeout);
}

export const narrow = (): boolean => innerWidth < 760;
