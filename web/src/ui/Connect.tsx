import { useEffect, useRef, useState, type ReactNode } from 'react';
import { formatEther, type Address } from 'viem';
import { short } from '../core/money';
import { place } from '../core/places';
import { ask, askOther, shared, watchAccounts, type Found } from '../core/wallets';
import { Arrow, Button, TextButton } from './controls';
import { useWallets } from './useWallets';

const Face = ({ w }: { w: Found }) =>
  w.icon ? (
    <img src={w.icon} alt="" width="28" height="28" />
  ) : (
    <i className="no-icon" aria-hidden="true">
      {w.name.slice(0, 1)}
    </i>
  );

export function Connect({
  className,
  busy,
  onUse,
  onStep,
  onTouch,
  more,
  none,
}: {
  className: string;
  busy: boolean;
  onUse(w: Found, me: Address): Promise<unknown>;
  onStep?(on: boolean): void;
  onTouch?(): void;
  more?: ReactNode;
  none?: string;
}) {
  const wallets = useWallets();
  const [picked, setPicked] = useState<{ w: Found; me: Address } | null>(null);
  const [waiting, setWaiting] = useState<string | null>(null);
  const [say, setSay] = useState('');
  const [coins, setCoins] = useState<string | null>(null);
  const round = useRef(0);
  useEffect(
    () => () => {
      round.current++;
    },
    [],
  );
  useEffect(() => {
    onStep?.(picked !== null);
  }, [picked !== null]); // eslint-disable-line react-hooks/exhaustive-deps

  const w = picked?.w;
  useEffect(
    () =>
      w
        ? watchAccounts(w, ([first]) => {
            setSay('');
            setPicked(first ? { w, me: first } : null);
          })
        : undefined,
    [w],
  );

  const me = picked?.me;
  useEffect(() => {
    setCoins(null);
    if (!me) return;
    let gone = false;
    void place()
      .client.getBalance({ address: me })
      .then((b) => {
        if (!gone)
          setCoins(Number(formatEther(b)).toLocaleString('en-US', { maximumFractionDigits: 4 }));
      })
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, [me]);

  const wait = async (name: string, work: () => Promise<void>) => {
    const mine = ++round.current;
    onTouch?.();
    setSay('');
    setWaiting(name);
    try {
      await work();
    } catch (e) {
      if (round.current === mine) setSay(e instanceof Error ? e.message : String(e));
    } finally {
      if (round.current === mine) setWaiting(null);
    }
  };
  const open = (next: Found) =>
    wait(next.id, async () => {
      const mine = round.current;
      const first = (await shared(next))[0] ?? (await ask(next));
      if (round.current === mine) setPicked({ w: next, me: first });
    });
  const other = () =>
    wait('other', async () => {
      if (!picked) return;
      const mine = round.current;
      const next = await askOther(picked.w);
      if (round.current !== mine) return;
      if (next) setPicked({ w: picked.w, me: next });
      else setSay(`Open ${picked.w.name} and pick another account there. It will show up here.`);
    });
  const stop = () => {
    round.current++;
    setWaiting(null);
    setSay('');
  };
  const back = () => {
    stop();
    onTouch?.();
    setPicked(null);
  };

  if (picked) {
    return (
      <div className="picked">
        <p className="picked-who">
          <Face w={picked.w} />
          <span>
            <b>{short(picked.me)}</b>
            <small>
              {picked.w.name}
              {coins !== null ? `, ${coins} test BNB` : ''}
            </small>
          </span>
        </p>
        {say && (
          <p className="picked-say" role="status">
            {say}
          </p>
        )}
        <Button
          wide
          onClick={() => void onUse(picked.w, picked.me)}
          disabled={busy || waiting !== null}
        >
          {busy ? `Open ${picked.w.name} to confirm` : `Continue with ${short(picked.me)}`}
        </Button>
        <div className="picked-more">
          {waiting ? (
            <>
              <span>Pick an account in {picked.w.name}</span>
              <TextButton onClick={stop}>Cancel</TextButton>
            </>
          ) : (
            <>
              <TextButton onClick={() => void other()} disabled={busy}>
                Use another account
              </TextButton>
              <TextButton onClick={back} disabled={busy}>
                Back
              </TextButton>
            </>
          )}
        </div>
      </div>
    );
  }
  return (
    <>
      <ul className={className}>
        {wallets?.map((x) => (
          <li key={x.id}>
            <button type="button" onClick={() => void open(x)} disabled={busy || waiting !== null}>
              <Face w={x} />
              <span>{waiting === x.id ? `Open ${x.name} to continue` : x.name}</span>
              <Arrow />
            </button>
          </li>
        ))}
        {wallets?.length === 0 &&
          (none ? (
            <li className="none">
              <p>{none}</p>
            </li>
          ) : (
            <>
              <li className="none">
                <p>No wallet found in this browser.</p>
              </li>
              <li>
                <a href="https://metamask.io/download/" target="_blank" rel="noreferrer">
                  <span>Get MetaMask</span>
                  <Arrow />
                </a>
              </li>
              <li>
                <a href="https://trustwallet.com/download" target="_blank" rel="noreferrer">
                  <span>Get Trust Wallet</span>
                  <Arrow />
                </a>
              </li>
            </>
          ))}
        {more}
      </ul>
      {waiting && (
        <p className="picked-say">
          Nothing happening? Click the {wallets?.find((x) => x.id === waiting)?.name} icon in your
          browser. <TextButton onClick={stop}>Cancel</TextButton>
        </p>
      )}
      {say && (
        <p className="bad" role="alert">
          {say}
        </p>
      )}
    </>
  );
}
