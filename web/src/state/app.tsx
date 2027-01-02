import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { InnerfoldBank } from '../core/bank';
import { plain } from '../core/chain';
import {
  hidesFirst,
  keepHidesFirst,
  keepLockAfter,
  lockAfter,
  type LockAfter,
} from '../core/prefs';
import {
  deviceDark,
  firstTheme,
  hasTheme,
  keepTheme,
  type Theme,
  type ThemeChoice,
} from '../core/theme';
import type { Ledger } from '../core/ledger';
import { Plain, type OnStage, type Opened, type Stage } from '../core/types';

export type Look = 'vault' | 'simple';
export type View = 'home' | 'activity' | 'proof' | 'security' | 'add' | 'send' | 'receive' | 'out';
export type Gate = 'home' | 'pin';
export type Phase = 'checking' | 'join' | 'locked' | 'open';
export type Path = '/' | '/pay' | '/wallet' | '/try' | '/letter' | '/watch' | '/how' | '/launch';

const PATHS: Path[] = ['/', '/pay', '/wallet', '/try', '/letter', '/watch', '/how', '/launch'];
const LOOK = 'innerfold.look';
/** Website and wallet store their look separately. */
const WALLET = 'innerfold.wallet';
const site = (p: Path) => p === '/' || p === '/how';
const MINUTE = 60_000;

interface App {
  path: Path;
  go(path: Path, options?: { keep?: boolean }): void;
  look: Look;
  /** Sets the look for the current area or for both. */
  setLook(look: Look, everywhere?: boolean): void;
  theme: Theme;
  themeChoice: ThemeChoice;
  setTheme(theme: ThemeChoice): void;
  lockTime: LockAfter;
  setLockTime(minutes: LockAfter): void;
  hidden: boolean;
  setHidden(on: boolean): void;
  hidesBalance: boolean;
  setHidesBalance(on: boolean): void;
  bank: InnerfoldBank | null;
  enter(ledger: Ledger): Promise<void>;
  leave(): void;
  /** Ends the session with a reason shown on the sign-in screen. */
  dropped(why: string): void;
  phase: Phase;
  opened: Opened | null;
  pin: string;
  doing: string | null;
  stage: Stage | null;
  error: string | null;
  clearError(): void;
  /** Runs one action at a time and tracks progress and errors. */
  run<T>(name: string, work: (on: OnStage) => Promise<T>): Promise<T | undefined>;
  show(opened: Opened, pin?: string): void;
  joined(): void;
  /** Locks the account and shows the given gate. */
  lock(at?: Gate): void;
  gate: Gate;
  /** `next` is the view opened after unlocking. */
  setGate(at: Gate, next?: View): void;
  view: View;
  setView(view: View): void;
}

const Context = createContext<App | null>(null);
export const useApp = (): App => {
  const app = useContext(Context);
  if (!app) throw new Error('outside the app');
  return app;
};

const here = (): Path => {
  // Redirect the former start page.
  if (/^\/start\/*$/.test(location.pathname))
    history.replaceState(null, '', `/wallet${location.search}${location.hash}`);
  const p = (location.pathname.replace(/\/+$/, '') || '/') as Path;
  if (PATHS.includes(p)) return p;
  history.replaceState(null, '', '/');
  return '/';
};

function firstWalletLook(): Look {
  const asked = new URLSearchParams(location.search).get('look');
  if (!site(here()) && (asked === 'simple' || asked === 'vault')) return asked;
  try {
    return localStorage.getItem(WALLET) === 'vault' ? 'vault' : 'simple';
  } catch {
    return 'simple';
  }
}

function firstLook(): Look {
  const asked = new URLSearchParams(location.search).get('look');
  if (asked === 'simple' || asked === 'vault') return asked;
  try {
    const saved = localStorage.getItem(LOOK);
    if (saved === 'simple' || saved === 'vault') return saved;
  } catch {}
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean };
  };
  const weak =
    (nav.deviceMemory ?? 8) <= 2 ||
    (nav.hardwareConcurrency ?? 8) <= 2 ||
    nav.connection?.saveData === true;
  if (weak || matchMedia('(prefers-reduced-motion: reduce)').matches) return 'simple';
  return document.createElement('canvas').getContext('webgl2') ? 'vault' : 'simple';
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [path, setPath] = useState<Path>(here);
  const [siteLook, setSiteLook] = useState<Look>(firstLook);
  const [walletLook, setWalletLook] = useState<Look>(firstWalletLook);
  const look = site(path) ? siteLook : walletLook;
  const [themeChoice, setThemeNow] = useState<ThemeChoice>(firstTheme);
  const [night, setNight] = useState(() => deviceDark().matches);
  const theme: Theme = themeChoice === 'device' ? (night ? 'dark' : 'light') : themeChoice;
  const [lockTime, setLockNow] = useState<LockAfter>(lockAfter);
  const [hidesBalance, setHidesNow] = useState(hidesFirst);
  const [hidden, setHidden] = useState(hidesFirst);
  const setLockTime = useCallback((m: LockAfter) => {
    keepLockAfter(m);
    setLockNow(m);
  }, []);
  const setHidesBalance = useCallback((on: boolean) => {
    keepHidesFirst(on);
    setHidesNow(on);
  }, []);
  useEffect(() => {
    const device = deviceDark();
    const change = () => setNight(device.matches);
    change();
    device.addEventListener('change', change);
    return () => device.removeEventListener('change', change);
  }, []);
  const [bank, setBank] = useState<InnerfoldBank | null>(null);
  const [phase, setPhase] = useState<Phase>('checking');
  const [opened, setOpened] = useState<Opened | null>(null);
  const [doing, setDoing] = useState<string | null>(null);
  const [stage, setStage] = useState<Stage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pin, setPin] = useState('');
  const [gate, setGateNow] = useState<Gate>('home');
  const [view, setViewNow] = useState<View>('home');
  const setView = useCallback((next: View) => {
    setViewNow(next);
    setError(null);
    scrollTo(0, 0);
  }, []);
  const setGate = useCallback(
    (at: Gate, next: View = 'home') => {
      setGateNow(at);
      setView(next);
    },
    [setView],
  );
  const busy = useRef(false);
  const inside = useRef<InnerfoldBank | null>(null);
  /** Id of the running action. Results of outdated actions are ignored. */
  const job = useRef(0);
  /** Incremented on sign-in and sign-out to discard late results. */
  const turn = useRef({ now: 0, asked: 0 });

  useEffect(() => {
    const back = () => setPath(here());
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, []);

  useLayoutEffect(() => {
    if (theme === 'dark' && hasTheme(path)) document.documentElement.dataset.theme = 'dark';
    else delete document.documentElement.dataset.theme;
  }, [theme, path]);
  // Keep the fake PIN out of the tab title inside the wallet.
  useEffect(() => {
    if (path !== '/watch')
      document.title =
        path === '/'
          ? 'Innerfold: the wallet with a fake PIN'
          : path === '/how'
            ? 'Privacy and security'
            : path === '/letter'
              ? 'Proof of funds'
              : path === '/pay'
                ? 'Pay with Innerfold'
                : 'Innerfold';
  }, [path]);
  const setTheme = useCallback((next: ThemeChoice) => {
    keepTheme(next);
    setThemeNow(next);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.look = look;
  }, [look]);

  const go = useCallback((to: Path, options?: { keep?: boolean }) => {
    const chain = new URLSearchParams(location.search).get('chain');
    const url = to + (chain ? `?chain=${chain}` : '');
    if (options?.keep) history.replaceState(null, '', url);
    else history.pushState(null, '', url);
    setPath(to);
    setError(null);
    scrollTo(0, 0);
  }, []);

  const setLook = useCallback(
    (next: Look, everywhere = false) => {
      const onSite = site(path);
      try {
        if (onSite || everywhere) localStorage.setItem(LOOK, next);
        if (!onSite || everywhere) localStorage.setItem(WALLET, next);
      } catch {}
      if (onSite || everywhere) setSiteLook(next);
      if (!onSite || everywhere) setWalletLook(next);
    },
    [path],
  );

  const lock = useCallback(
    (at: Gate = 'home') => {
      setGate(at);
      setHidden(hidesFirst());
      setOpened(null);
      setPin('');
      setError(null);
      setPhase((p) => (p === 'open' ? 'locked' : p));
      bank?.forget();
    },
    [bank, setGate],
  );

  const end = useCallback((forget: boolean, why: string | null) => {
    turn.current.now++;
    job.current++;
    busy.current = false;
    setDoing(null);
    setStage(null);
    inside.current?.close(forget);
    inside.current = null;
    setBank(null);
    setOpened(null);
    setPin('');
    setPhase('checking');
    setError(why);
  }, []);
  const leave = useCallback(() => end(true, null), [end]);
  const dropped = useCallback((why: string) => end(false, why), [end]);

  const enter = useCallback(
    async (ledger: Ledger) => {
      turn.current.now++;
      const next = new InnerfoldBank(ledger);
      const mine = turn.current.now;
      if (inside.current) inside.current.close(false);
      inside.current = next;
      setOpened(null);
      setPin('');
      setPhase('checking');
      setGate('home');
      setHidden(hidesFirst());
      setBank(next);
      next.warm();
      try {
        const joined = await next.joined();
        if (turn.current.now === mine) setPhase(joined ? 'locked' : 'join');
      } catch (e) {
        // Roll back when the account cannot be loaded.
        if (turn.current.now === mine) {
          next.close(false);
          inside.current = null;
          setBank(null);
        }
        throw e;
      }
    },
    [setGate],
  );

  const run = useCallback(
    async <T,>(name: string, work: (on: OnStage) => Promise<T>): Promise<T | undefined> => {
      if (busy.current) return undefined;
      busy.current = true;
      const mine = ++job.current;
      turn.current.asked = turn.current.now;
      setDoing(name);
      setStage(null);
      setError(null);
      try {
        return await work((s) => {
          if (job.current === mine) setStage(s);
        });
      } catch (e) {
        if (job.current !== mine) return undefined;
        const said = plain(e);
        if (!(said instanceof Plain)) console.error(e);
        setError(
          said instanceof Plain
            ? said.message
            : 'Something went wrong. Check your activity, then try again.',
        );
        return undefined;
      } finally {
        if (job.current === mine) {
          busy.current = false;
          setDoing(null);
          setStage(null);
        }
      }
    },
    [],
  );

  const show = useCallback((next: Opened, typed?: string) => {
    if (turn.current.asked !== turn.current.now) return;
    setOpened(next);
    if (typed !== undefined) setPin(typed);
    setPhase('open');
  }, []);

  useEffect(() => {
    if (phase !== 'open') return;
    const limit = lockTime * MINUTE;
    let last = Date.now();
    let timer = 0;
    // Compares clock times, because timers stop while a computer sleeps.
    const check = () => {
      clearTimeout(timer);
      // A pending transaction counts as use.
      if (busy.current) last = Date.now();
      const left = last + limit - Date.now();
      if (left <= 0) lock();
      else timer = window.setTimeout(check, busy.current ? Math.min(left, 1000) : left);
    };
    const touch = () => {
      // After sleep the first movement must not extend an expired session.
      if (Date.now() - last >= limit) check();
      else last = Date.now();
    };
    check();
    const uses = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchmove'];
    for (const e of uses) window.addEventListener(e, touch, { passive: true, capture: true });
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearTimeout(timer);
      for (const e of uses) window.removeEventListener(e, touch, { capture: true });
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [phase, lock, lockTime]);

  const app = useMemo<App>(
    () => ({
      path,
      go,
      look,
      setLook,
      theme,
      themeChoice,
      setTheme,
      lockTime,
      setLockTime,
      hidden,
      setHidden,
      hidesBalance,
      setHidesBalance,
      bank,
      enter,
      leave,
      dropped,
      phase,
      opened,
      pin,
      doing,
      stage,
      error,
      run,
      show,
      lock,
      gate,
      setGate,
      view,
      setView,
      clearError: () => setError(null),
      joined: () => setPhase('locked'),
    }),
    [
      path,
      go,
      look,
      setLook,
      theme,
      themeChoice,
      setTheme,
      lockTime,
      setLockTime,
      hidden,
      setHidden,
      hidesBalance,
      setHidesBalance,
      bank,
      enter,
      leave,
      dropped,
      phase,
      opened,
      pin,
      doing,
      stage,
      error,
      run,
      show,
      lock,
      gate,
      setGate,
      view,
      setView,
    ],
  );
  return <Context value={app}>{children}</Context>;
}
