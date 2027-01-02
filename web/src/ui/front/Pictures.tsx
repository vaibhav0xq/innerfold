import { useEffect, useRef, useState } from 'react';
import type { Act } from '../../journey/journey';
import { Holdup, type Stage } from './Holdup';
import { film } from './story';

const TALL = '(max-aspect-ratio: 23/20), (max-width: 899px)';

export function Still({ name, alt, first }: { name: string; alt: string; first?: boolean }) {
  return (
    <picture>
      <source media={TALL} srcSet={`/pictures/${name}-tall.webp`} />
      <img
        src={`/pictures/${name}-wide.webp`}
        alt={alt}
        decoding="async"
        {...(first ? { fetchPriority: 'high' as const } : { loading: 'lazy' as const })}
      />
    </picture>
  );
}

const SCENES: Record<Act, string> = {
  calm: 'A table in the sun that falls through a window blind. On it a phone that shows $184,300 and a deposit box full of money with the number 258 013.',
  ask: 'The shadow of a man in a cap falls over the table. The phone asks for a PIN.',
  fake: 'The phone shows $48. The box with the number 111 111 holds two notes and a few coins.',
  real: 'The shadow of an arm reaches for the full box. The phone shows $184,300.',
  empty: 'The phone shows an empty account and the box is empty.',
  gone: '',
};

const STILLS = [
  ['shadow', 'The shadow of a person falls over the phone and the box'],
  ['typing', 'The phone asks for a PIN and six digits are typed'],
  ['small', 'The phone shows $48 and the box holds two notes and a few coins'],
] as const;

export function Pictures() {
  const [act, setAct] = useState<Act>('calm');
  const [stage] = useState<Stage>(() => ({
    direct: (next) => setAct((now) => (next === 'gone' ? now : next)),
    keyAt: () => null,
  }));
  const top = useRef<HTMLElement>(null);
  const [seen, setSeen] = useState(true);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    const eye = new IntersectionObserver(([e]) => setSeen(e!.isIntersecting), { threshold: 0.4 });
    eye.observe(top.current!);
    const t = setTimeout(() => setLoaded(true), 700);
    return () => {
      eye.disconnect();
      clearTimeout(t);
    };
  }, []);
  return (
    <>
      <section className="film flat play" ref={top} aria-labelledby="title" data-top="sun">
        <div className="set">
          <Still name="hero-calm" alt={SCENES.calm} first />
          {loaded &&
            (['ask', 'fake', 'real', 'empty'] as const).map((a) => (
              <div key={a} className="other" data-on={act === a} aria-hidden={act !== a}>
                <Still name={`hero-${a}`} alt={SCENES[a]} first />
              </div>
            ))}
          <div className="says">
            <Holdup stage={stage} on={seen} ready={loaded} />
          </div>
        </div>
      </section>
      <section className="trio" id="story" data-top="white">
        {STILLS.map(([name, alt], i) => (
          <figure key={name}>
            <img
              src={`/pictures/${name}.webp`}
              width="1500"
              height="1125"
              alt={alt}
              loading="lazy"
              decoding="async"
            />
            <figcaption>
              <h2>{film[i]!.title}</h2>
              <p>{film[i]!.text}</p>
            </figcaption>
          </figure>
        ))}
      </section>
    </>
  );
}
