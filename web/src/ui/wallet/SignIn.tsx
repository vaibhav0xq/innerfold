import { useEffect, useState } from 'react';
import { locksmith } from '../../core/fhe';
import { DemoLedger } from '../../core/demo';
import { hasPasskeys, knowsPasskey, passkeyWallet } from '../../core/passkey';
import { place } from '../../core/places';
import { connect } from '../../core/wallets';
import { useApp } from '../../state/app';
import { Arrow, Button, TextButton } from '../controls';
import { Connect } from '../Connect';

export function SignIn() {
  const { run, doing, enter, dropped, error, clearError } = useApp();
  const [picking, setPicking] = useState(false);
  const [known] = useState(knowsPasskey);
  const live = Boolean(place().innerfold);
  const busy = Boolean(doing);
  // Loading keys takes several seconds, so start while the account is being selected.
  useEffect(() => {
    if (live && picking)
      void locksmith(place())
        .load()
        .catch(() => {});
  }, [live, picking]);

  const finger = (fresh: boolean) =>
    run(fresh ? 'new' : 'known', async () => enter(await passkeyWallet(place(), fresh)));
  const demo = () => run('demo', () => enter(new DemoLedger()));

  return (
    <div className="veil">
      <section className="sign-in" aria-labelledby="sign-in">
        <h1 id="sign-in">Sign in</h1>
        <p>
          {live
            ? picking
              ? 'Check the account before you continue.'
              : 'Connect a BNB Chain wallet.'
            : 'Demo wallet includes every feature and uses demo money.'}
        </p>
        {error && (
          <p className="wrong" role="alert">
            {error}
          </p>
        )}
        {live && (
          <Connect
            className="sign-list"
            busy={busy}
            onStep={setPicking}
            onTouch={clearError}
            onUse={(w, me) => run(w.id, async () => enter(await connect(w, me, place(), dropped)))}
            more={
              <li>
                <button type="button" onClick={() => void demo()} disabled={busy}>
                  <span>Demo wallet</span>
                  <small>No real funds</small>
                  <Arrow />
                </button>
              </li>
            }
          />
        )}
        {live && !picking && hasPasskeys() && (
          <div className="finger">
            <p>
              <b>{known ? 'Welcome back' : 'New to crypto wallets?'}</b>{' '}
              {known
                ? 'Sign in to the wallet on this device.'
                : 'Create one with your fingerprint. No seed phrase needed.'}
            </p>
            <Button wide onClick={() => void finger(!known)} disabled={busy}>
              {doing === 'new' || doing === 'known'
                ? 'Waiting for fingerprint'
                : 'Continue with fingerprint'}
            </Button>
            {known ? (
              <TextButton onClick={() => void finger(true)} disabled={busy}>
                Create another wallet
              </TextButton>
            ) : (
              <TextButton onClick={() => void finger(false)} disabled={busy}>
                I already have one
              </TextButton>
            )}
          </div>
        )}
        {!live && (
          <>
            <Button wide onClick={() => void demo()} disabled={busy}>
              Open demo wallet
            </Button>
            <p className="later">You can connect your own wallet after testnet launch.</p>
          </>
        )}
      </section>
    </div>
  );
}
