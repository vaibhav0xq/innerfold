import { short } from '../core/money';
import { useApp } from '../state/app';
import { Icon } from './wallet/Icon';
import { Logo } from './site/Logo';
import { LookSwitch } from './site/SiteHeader';

export function Header() {
  const { go, look, bank, phase, lock, leave, path, doing, theme, setTheme } = useApp();
  const inside = path === '/wallet' && bank;
  return (
    <header className="site-top wallet-top" data-tone={look === 'vault' ? 'night' : 'white'}>
      <a
        className="logo"
        href="/"
        aria-label="Innerfold, front page"
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey) return;
          e.preventDefault();
          go('/');
        }}
      >
        <Logo />
      </a>
      <div className="right">
        {inside ? (
          <span className="who">
            {bank.kind === 'demo' ? 'Demo' : short(bank.me)}
            <button type="button" onClick={leave} disabled={Boolean(doing)}>
              Sign out
            </button>
          </span>
        ) : (
          <button type="button" className="aside" onClick={() => go('/how')}>
            Privacy
          </button>
        )}
        {path !== '/launch' && (
          <button
            type="button"
            className="theme"
            aria-label={theme === 'dark' ? 'Use light mode' : 'Use dark mode'}
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          >
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
          </button>
        )}
        <LookSwitch />
        {inside && phase === 'open' && (
          <button
            type="button"
            className="enter lock"
            onClick={() => lock()}
            disabled={Boolean(doing)}
          >
            Lock
          </button>
        )}
      </div>
    </header>
  );
}
