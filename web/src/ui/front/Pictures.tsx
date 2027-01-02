import { useState } from 'react';
import { useApp } from '../../state/app';
import { Button } from '../controls';
import { PinPlay } from './PinPlay';
import { film, intro } from './story';

const TALL = '(max-aspect-ratio: 23/20), (max-width: 899px)';

export function Ways() {
  const { go } = useApp();
  return (
    <div className="ways">
      <Button onClick={() => go('/wallet')}>Open wallet</Button>
      <Button tone="plain" onClick={() => go('/try')}>
        Try the demo
      </Button>
    </div>
  );
}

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

const TABLE =
  'A table in the sun that falls through a window blind. On it a phone that shows $184,300 and a deposit box full of money with the number 258 013.';

const STILLS = [
  ['shadow', 'The shadow of a person falls over the phone and the box'],
  ['typing', 'The phone asks for a PIN and six digits are typed'],
  ['small', 'The phone shows $48 and the box holds two notes and a few coins'],
] as const;

const DECOY =
  'The same table. The phone shows $48 and the box with the number 111 111 holds two notes and a few coins.';

export function Pictures() {
  const [decoy, setDecoy] = useState(false);
  return (
    <>
      <section className="film flat play" aria-labelledby="title" data-top="sun">
        <div className="set">
          <Still name="hero-real" alt={decoy ? '' : TABLE} first />
          <div className="other" data-on={decoy} aria-hidden={!decoy}>
            <Still name="hero-fake" alt={DECOY} first />
          </div>
          <div className="says">
            <div className="say first" data-on>
              <h1 id="title">
                <span>The wallet </span>
                <span>with a </span>
                <span>fake PIN</span>
              </h1>
              <p>
                {intro.text} <span className="wide-only">{intro.more}</span>
              </p>
              <PinPlay on onPlay={setDecoy} />
              <Ways />
            </div>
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
