import { boxes } from './story';

const STILLS = [
  ['box-yours', 'An open deposit box full of money with the number 258 013'],
  ['box-thieves', 'An open deposit box with a few notes and coins and the number 111 111'],
  ['box-empty', 'An open and empty deposit box with the number 640 275'],
] as const;

export function Wall() {
  const [first, ...rest] = boxes;
  return (
    <>
      <section className="vault flat" data-top="night">
        <i className="anchor" id="how" />
        <img
          src="/looks/wall.webp"
          width="1920"
          height="1200"
          alt="A wall of brass doors with numbers on them"
          loading="lazy"
          decoding="async"
        />
        <div className="says still">
          <h2>{first!.title}</h2>
          <p>{first!.text}</p>
        </div>
      </section>
      <section className="trio" data-top="white">
        {rest.map(({ title, text }, i) => (
          <figure key={title}>
            <img
              src={`/looks/${STILLS[i]![0]}.webp`}
              width="1200"
              height="900"
              alt={STILLS[i]![1]}
              loading="lazy"
              decoding="async"
            />
            <figcaption>
              <h2>{title}</h2>
              <p>{text}</p>
            </figcaption>
          </figure>
        ))}
      </section>
    </>
  );
}
