import { Still } from './Pictures';
import { tries } from './story';
import { Words } from './Words';

/** What an attacker can try and what each attempt leads to. */
export function Tries() {
  return (
    <section className="tries" data-top="sun" aria-labelledby="tries">
      <div className="tries-picture">
        <Still name="hand" alt="The shadow of a hand reaches for a locked phone on a table" />
      </div>
      <div className="tries-said">
        <Words id="tries" text={tries.title} />
        <dl>
          {tries.list.map((t) => (
            <div key={t.try}>
              <dt>{t.try}</dt>
              <dd>{t.get}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
