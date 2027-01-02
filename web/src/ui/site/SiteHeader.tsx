import { useEffect, useState } from 'react';
import { useApp, type Look } from '../../state/app';
import { Logo } from './Logo';

export const LOOKS: [Look, string][] = [
  ['vault', '3D'],
  ['simple', 'Simple'],
];
export const PARTS: [id: string, name: string][] = [
  ['how', 'How it works'],
  ['features', 'Features'],
  ['security', 'Security'],
  ['questions', 'Questions'],
];

export function useParts() {
  const { path, go } = useApp();
  return (id: string) => {
    const move = () =>
      document.getElementById(id)?.scrollIntoView({
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      });
    if (path === '/') return move();
    go('/');
    setTimeout(move, 60);
  };
}

function useTone(): string {
  const { path, look } = useApp();
  const [tone, setTone] = useState(path === '/' ? 'sun' : 'white');
  useEffect(() => {
    if (path !== '/') return setTone('white');
    const under = new Set<HTMLElement>();
    const read = () => setTone([...under].at(-1)?.dataset.top ?? 'white');
    const seen = new IntersectionObserver(
      (all) => {
        for (const e of all)
          if (e.isIntersecting) under.add(e.target as HTMLElement);
          else under.delete(e.target as HTMLElement);
        read();
      },
      {
        rootMargin: '-4% 0px -95% 0px',
      },
    );
    document.querySelectorAll('[data-top]').forEach((s) => seen.observe(s));
    window.addEventListener('tone', read);
    return () => {
      seen.disconnect();
      window.removeEventListener('tone', read);
    };
  }, [path, look]);
  return tone;
}

function useGone(): boolean {
  const [gone, setGone] = useState(false);
  useEffect(() => {
    let last = scrollY;
    const read = () => {
      const y = scrollY;
      if (Math.abs(y - last) < 6) return;
      setGone(y > last && y > innerHeight * 0.3);
      last = y;
    };
    window.addEventListener('scroll', read, { passive: true });
    return () => window.removeEventListener('scroll', read);
  }, []);
  return gone;
}

export function LookSwitch() {
  const { look, setLook } = useApp();
  return (
    <div className="look-switch" role="radiogroup" aria-label="Look">
      {LOOKS.map(([id, name]) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={look === id}
          onClick={() => setLook(id)}
        >
          {name}
        </button>
      ))}
    </div>
  );
}

export function SiteHeader() {
  const { go } = useApp();
  const tone = useTone();
  const gone = useGone();
  const part = useParts();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [open]);
  const links = PARTS.map(([id, name]) => (
    <a
      key={id}
      href={`/#${id}`}
      onClick={(e) => {
        e.preventDefault();
        setOpen(false);
        part(id);
      }}
    >
      {name}
    </a>
  ));
  return (
    <header
      className="site-top"
      data-tone={open ? 'white' : tone}
      data-open={open}
      data-gone={gone && !open}
    >
      <a className="skip" href="#content">
        Skip to content
      </a>
      <a
        className="logo"
        href="/"
        aria-label="Innerfold, front page"
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey) return;
          e.preventDefault();
          // Otherwise the next key press outlines the logo.
          if (e.detail) e.currentTarget.blur();
          setOpen(false);
          go('/');
        }}
      >
        <Logo />
      </a>
      <nav className="parts" aria-label="Page">
        {links}
      </nav>
      <div className="right">
        <LookSwitch />
        <button type="button" className="enter" onClick={() => go('/wallet')}>
          Open wallet
        </button>
        <button
          type="button"
          className="burger"
          aria-expanded={open}
          aria-controls="menu"
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen(!open)}
        >
          <i />
          <i />
        </button>
      </div>
      <div className="menu" id="menu" hidden={!open}>
        <nav aria-label="Menu">{links}</nav>
        <div className="menu-look">
          <span>Look</span>
          <LookSwitch />
        </div>
      </div>
    </header>
  );
}
