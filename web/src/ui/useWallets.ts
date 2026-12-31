import { useEffect, useState } from 'react';
import { watchWallets, type Found } from '../core/wallets';

export function useWallets(): Found[] | null {
  const [wallets, setWallets] = useState<Found[] | null>(null);
  useEffect(() => {
    const stop = watchWallets(setWallets);
    const t = setTimeout(() => setWallets((w) => w ?? []), 500);
    return () => {
      stop();
      clearTimeout(t);
    };
  }, []);
  return wallets;
}
