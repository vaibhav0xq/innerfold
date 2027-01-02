import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Journey, Window } from '../../journey/journey';
import { Ways } from './Pictures';
import { PinPlay } from './PinPlay';
import { closing, intro, night, story, type Line } from './story';
import { Words } from './Words';

const SCREENS: Record<Window, number> = { story: 11.4, night: 7.2, end: 1.7 };
interface Now {
  play(decoy: boolean): void;
  open: boolean;
  share: number;
  at: Record<Window, number>;
}
const Context = createContext<Now>({
  play: () => {},
  open: false,
  share: 0,
  at: { story: 0, night: -1, end: -1 },
});

const lineAt = (lines: Line[], p: number) => lines.findIndex((l) => p >= l.from && p < l.to);

function rehearse(): () => void {
  const first = document.querySelector<HTMLElement>('.say.first');
  if (!first) return () => {};
  const copy = first.cloneNode(true) as HTMLElement;
  for (const e of [copy, ...copy.querySelectorAll('[id]')]) e.removeAttribute('id');
  copy.inert = true;
  copy.setAttribute('aria-hidden', 'true');
  copy.style.cssText = 'opacity: 0.03; transition: opacity 260ms linear; pointer-events: none';
  const title = copy.querySelector<HTMLElement>('.words')!;
  first.after(copy);
  let n = 0;
  const timer = setInterval(() => {
    copy.style.opacity = n % 2 ? '0.03' : '0.004';
    title.dataset.on = String(n % 2 === 1);
    if (++n > 5) stop();
  }, 330);
  const stop = () => {
    clearInterval(timer);
    copy.remove();
  };
  return stop;
}

export function World({ children }: { children: ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<Journey | null>(null);
  const play = useCallback((decoy: boolean) => scene.current?.play(decoy), []);
  const [open, setOpen] = useState(false);
  const [share, setShare] = useState(0);
  const [at, setAt] = useState<Now['at']>({ story: 0, night: -1, end: -1 });
  useEffect(() => {
    let journey: Journey | null = null;
    let gone = false;
    let asked = 0;
    let said = '';
    const stop = rehearse();
    const read = () => {
      asked = 0;
      let seen = false;
      const next: Now['at'] = { story: -1, night: -1, end: -1 };
      for (const el of document.querySelectorAll<HTMLElement>('[data-window]')) {
        const r = el.getBoundingClientRect();
        const name = el.dataset.window as Window;
        const p = -r.top / innerHeight;
        next[name] = p;
        if (r.top < innerHeight && r.bottom > 0) {
          seen = true;
          journey?.go(name, Math.min(SCREENS[name], Math.max(0, p)));
        }
      }
      journey?.rest(!seen);
      const lines = `${lineAt(story, next.story)} ${lineAt(night, next.night)} ${next.end > -0.4} ${next.story > 3.9} ${next.story < 0.02}`;
      if (lines !== said) {
        said = lines;
        setAt(next);
      }
    };
    const scrolled = () => {
      asked ||= requestAnimationFrame(read);
    };
    const hidden = () => {
      if (document.hidden) journey?.rest(true);
      else read();
    };
    void (async () => {
      const [{ Journey: Made }] = await Promise.all([
        import('../../journey/journey'),
        document.fonts.ready,
      ]);
      if (gone || !canvas.current) return;
      const made = new Made(canvas.current);
      if (import.meta.env.DEV || location.search.includes('inspect'))
        Object.assign(window, { __journey: made });
      await made.start((s) => {
        if (!gone) setShare(s);
      });
      if (gone) return made.dispose();
      journey = scene.current = made;
      read();
      made.open();
      setOpen(true);
      document.documentElement.dataset.ready = 'yes';
    })().catch((e: unknown) => {
      console.error(e);
      setOpen(true);
    });
    read();
    window.addEventListener('scroll', scrolled, { passive: true });
    window.addEventListener('resize', scrolled);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      gone = true;
      stop();
      cancelAnimationFrame(asked);
      window.removeEventListener('scroll', scrolled);
      window.removeEventListener('resize', scrolled);
      document.removeEventListener('visibilitychange', hidden);
      journey?.dispose();
      scene.current = null;
      delete document.documentElement.dataset.ready;
    };
  }, []);
  return (
    <Context value={{ play, open, share, at }}>
      <canvas className="world" ref={canvas} data-open={open} aria-hidden="true" />
      {children}
    </Context>
  );
}

function useTop(tone: string) {
  useEffect(() => {
    window.dispatchEvent(new Event('tone'));
  }, [tone]);
  return tone;
}

const Says = ({ lines, now }: { lines: Line[]; now: number }) => (
  <>
    {lines.map((l, i) => (
      <div
        key={l.title}
        className="say"
        data-on={now === i}
        data-light={l.light}
        data-wall={l.from > 1.7}
      >
        <Words text={l.title} on={now === i} />
        <p>{l.text}</p>
      </div>
    ))}
  </>
);

export function Story() {
  const { play, open, share, at } = useContext(Context);
  const now = lineAt(story, at.story);
  const first = at.story < 0.55;
  const dark = !open || at.story > 3.9;
  const tone = useTop(dark ? 'night' : 'sun');
  return (
    <section
      className="window story"
      data-window="story"
      data-top={tone}
      aria-labelledby="title"
      style={{ height: `${(SCREENS.story + 1) * 100}svh` }}
    >
      <i className="anchor" id="how" style={{ top: '350svh' }} />
      <div className="set" data-shade={at.story > 5} data-wall={at.story > 1.6}>
        <div className="says">
          <div className="say first" data-on={first} data-light={!open} inert={!first}>
            <Words as="h1" id="title" text={intro.title} on={first} />
            <p>
              {intro.text} <span className="wide-only">{intro.more}</span>
            </p>
            <PinPlay on={open && at.story < 0.3} onPlay={play} />
            <Ways />
          </div>
          <Says lines={story} now={now} />
        </div>
        <i className="load" data-done={open} style={{ transform: `scaleX(${share})` }} />
        <p className="hint-down" data-on={open && at.story < 0.02} aria-hidden="true">
          Scroll
        </p>
      </div>
    </section>
  );
}

export function Night() {
  const { at } = useContext(Context);
  return (
    <section
      className="window night"
      data-window="night"
      data-top="night"
      style={{ height: `${(SCREENS.night + 1) * 100}svh` }}
    >
      <i className="anchor" id="features" style={{ top: '40svh' }} />
      <div className="set" data-shade>
        <div className="says">
          <Says lines={night} now={lineAt(night, at.night)} />
        </div>
      </div>
    </section>
  );
}

export function End() {
  const { at } = useContext(Context);
  return (
    <section
      className="window finale"
      data-window="end"
      data-top="night"
      style={{ height: `${(SCREENS.end + 1) * 100}svh` }}
    >
      <div className="set" data-shade>
        <div className="says">
          <div className="say" data-on={at.end > -0.4} data-light>
            <Words text={closing} on={at.end > -0.4} />
            <Ways />
          </div>
        </div>
      </div>
    </section>
  );
}
