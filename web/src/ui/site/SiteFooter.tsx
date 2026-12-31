import { place } from '../../core/places';
import { useApp, type Path } from '../../state/app';
import { LookSwitch, PARTS, useParts } from './SiteHeader';

export function SiteFooter({ bare }: { bare?: boolean }) {
  const { go } = useApp();
  const part = useParts();
  const live = Boolean(place().innerfold);
  const to = (path: Path, name: string) => (
    <li>
      <a
        href={path}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey) return;
          e.preventDefault();
          go(path);
        }}
      >
        {name}
      </a>
    </li>
  );
  const out = (url: string, name: string) => (
    <li>
      <a href={url} target="_blank" rel="noreferrer">
        {name}
      </a>
    </li>
  );
  return (
    <footer className="site-end" data-top="ink">
      {!bare && (
        <div className="last">
          <p>
            <span>Try it with </span>
            <span>demo funds</span>
          </p>
          <button type="button" className="btn light" onClick={() => go('/try')}>
            <span>Try the demo</span>
          </button>
        </div>
      )}
      <nav aria-label="Footer">
        <div>
          <h2>Wallet</h2>
          <ul>
            {to('/wallet', 'Open wallet')}
            {to('/try', 'Try the demo')}
          </ul>
        </div>
        <div>
          <h2>Product</h2>
          <ul>
            {PARTS.map(([id, name]) => (
              <li key={id}>
                <a
                  href={`/#${id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    part(id);
                  }}
                >
                  {name}
                </a>
              </li>
            ))}
            {to('/how', 'Privacy')}
          </ul>
        </div>
        <div>
          <h2>Built with</h2>
          <ul>
            {out('https://www.bnbchain.org', 'BNB Chain')}
            {out('https://www.zama.org', 'Zama encryption')}
          </ul>
        </div>
        <div className="state">
          <p>
            {live
              ? 'Innerfold runs on BNB testnet. Funds have no real value.'
              : 'This is a demo. Funds have no real value.'}
          </p>
          <LookSwitch />
        </div>
      </nav>
      <p className="sign-off" aria-hidden="true">
        Innerfold
      </p>
    </footer>
  );
}
