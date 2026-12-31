import { useApp } from '../../state/app';
import { Button } from '../controls';
import { useParts } from '../site/SiteHeader';
import { film, intro } from './story';

const TALL = '(max-aspect-ratio: 23/20), (max-width: 899px)';

export function Ways({ how = true }: { how?: boolean }) {
  const { go } = useApp();
  const part = useParts();
  return (
    <div className="ways">
      <Button onClick={() => go('/try')}>Try the demo</Button>
      {how && (
        <Button tone="plain" onClick={() => part('how')}>
          See how it works
        </Button>
      )}
    </div>
  );
}

export function Title() {
  return (
    <>
      <h1 id="title">
        <span>The wallet </span>
        <span>with a </span>
        <span>fake PIN</span>
      </h1>
      <p>{intro.text}</p>
      <Ways />
    </>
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

export function Pictures() {
  return (
    <>
      <section className="film flat" aria-labelledby="title" data-top="sun">
        <div className="set">
          <Still name="table" alt={TABLE} first />
          <div className="says">
            <div className="say first" data-on>
              <Title />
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
