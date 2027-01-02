import { short } from '../../core/money';
import { place } from '../../core/places';
import { minutes } from '../../core/prefs';
import { useApp, type View } from '../../state/app';
import { Button, TextButton } from '../controls';
import { Logo } from '../site/Logo';
import { ActivityView } from './Activity';
import { Avatar } from './Avatar';
import { Dashboard } from './Dashboard';
import { LockScreen } from './LockScreen';
import { Icon, type IconName } from './Icon';
import { Proof } from './Proof';
import { Rail } from './Rail';
import { Settings } from './Settings';
import { SignIn } from './SignIn';

const MENU: { view: View; name: string; short?: string; icon: IconName }[] = [
  { view: 'home', name: 'Home', icon: 'home' },
  { view: 'activity', name: 'Activity', icon: 'activity' },
  { view: 'proof', name: 'Proof of funds', short: 'Proof', icon: 'proof' },
  { view: 'security', name: 'Settings', icon: 'gear' },
];

function AccountMenu() {
  const { bank, leave, doing, look, setLook, lockTime } = useApp();
  if (!bank) return null;
  const demo = bank.kind === 'demo';
  return (
    <>
      <button type="button" className="chip who" popoverTarget="account" disabled={Boolean(doing)}>
        <Avatar name={demo ? 'Demo' : bank.me} />
        <span>{demo ? 'Demo wallet' : short(bank.me)}</span>
      </button>
      <div className="pop" id="account" popover="auto">
        <p>
          <b>{demo ? 'Demo account' : 'Connected wallet'}</b>
          <small>{bank.me}</small>
        </p>
        <dl>
          <dt>Network</dt>
          <dd>{demo ? 'Demo' : place().chain.name}</dd>
          <dt>Auto lock</dt>
          <dd>{minutes(lockTime)}</dd>
          <dt>Audit</dt>
          <dd>Not audited yet</dd>
        </dl>
        <button
          type="button"
          className="only-small"
          role="switch"
          aria-checked={look === 'vault'}
          onClick={() => setLook(look === 'vault' ? 'simple' : 'vault')}
        >
          <Icon name="cube" />
          3D vault
          <span className="track" aria-hidden="true">
            <i />
          </span>
        </button>
        <button type="button" onClick={() => void navigator.clipboard.writeText(bank.me)}>
          <Icon name="copy" />
          Copy address
        </button>
        <button type="button" onClick={leave} disabled={Boolean(doing)}>
          <Icon name="out" />
          Sign out
        </button>
      </div>
    </>
  );
}

/** Keeps the demo from being mistaken for the visitor's own wallet. */
function DemoBar() {
  const { bank, leave, doing } = useApp();
  if (bank?.kind !== 'demo') return null;
  return (
    <aside className="demo-bar" aria-label="Demo wallet">
      <p>
        <b>Demo wallet</b> Sample money <span>and a sample address. This is not your wallet.</span>
      </p>
      <TextButton onClick={leave} disabled={Boolean(doing)}>
        Connect your wallet
      </TextButton>
    </aside>
  );
}

export function Shell() {
  const {
    path,
    phase,
    view,
    setView,
    lock,
    go,
    doing,
    opened,
    error,
    clearError,
    look,
    setLook,
    theme,
    setTheme,
  } = useApp();
  const out = phase === 'checking';
  const open = phase === 'open';
  const here: View = open && !opened?.empty && MENU.some((m) => m.view === view) ? view : 'home';
  return (
    <div className="shell" data-out={out}>
      <header className="top">
        <a
          className="logo"
          href="/"
          aria-label="Innerfold, front page"
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey) return;
            e.preventDefault();
            // Otherwise the next key press outlines the logo.
            if (e.detail) e.currentTarget.blur();
            go('/');
          }}
        >
          <Logo />
        </a>
        {open && (
          <nav aria-label="Wallet">
            {MENU.map((m) => (
              <button
                key={m.view}
                type="button"
                aria-current={here === m.view ? 'page' : undefined}
                disabled={Boolean(doing) || (opened?.empty && m.view !== 'home')}
                onClick={() => setView(m.view)}
              >
                <Icon name={m.icon} />
                <span data-short={m.short}>{m.name}</span>
              </button>
            ))}
          </nav>
        )}
        <div className="top-end">
          <button
            type="button"
            className="chip vault-chip"
            role="switch"
            aria-checked={look === 'vault'}
            disabled={Boolean(doing)}
            onClick={() => setLook(look === 'vault' ? 'simple' : 'vault')}
          >
            3D vault
            <span className="track" aria-hidden="true">
              <i />
            </span>
          </button>
          <button
            type="button"
            className="chip round"
            aria-label={theme === 'dark' ? 'Use light mode' : 'Use dark mode'}
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          >
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
          </button>
          <AccountMenu />
          {open && (
            <Button tone="line" onClick={() => lock()} disabled={Boolean(doing)}>
              Lock
            </Button>
          )}
        </div>
      </header>
      {out && path === '/wallet' && <SignIn />}
      <DemoBar />
      <main id="content" data-view={open ? here : 'locked'} inert={out}>
        <LockScreen key="lock" />
        {!open ? null : here === 'home' ? (
          <>
            <Dashboard />
            <Rail />
          </>
        ) : (
          <div className="page" key={here}>
            {here === 'activity' ? <ActivityView /> : here === 'proof' ? <Proof /> : <Settings />}
          </div>
        )}
        {error && !doing && here === 'home' && open && view === 'home' && (
          <p className="toast" role="alert">
            {error}
            <button type="button" onClick={clearError}>
              OK
            </button>
          </p>
        )}
      </main>
    </div>
  );
}
