import { useLayoutEffect, useRef } from 'react';
import { useApp, type Look } from '../../state/app';

let was: number | null = null;

export function useLookHere<T extends HTMLElement>() {
  const { look, setLook, path } = useApp();
  const box = useRef<T>(null);
  useLayoutEffect(() => {
    if (was === null || !box.current) return;
    scrollBy({ top: box.current.getBoundingClientRect().top - was, behavior: 'instant' });
    was = null;
  }, [look]);
  return {
    box,
    look,
    pick: (next: Look) => {
      was = box.current?.getBoundingClientRect().top ?? null;
      setLook(next, path === '/');
    },
  };
}
