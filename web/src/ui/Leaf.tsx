import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { useApp } from '../state/app';
import { narrow, useScene } from './vault/Stage';

export function Leaf({
  children,
  shown = true,
  wide,
}: {
  children: ReactNode;
  shown?: boolean;
  wide?: boolean;
}) {
  const { look } = useApp();
  const { vault } = useScene();
  const measure = () => (wide ? Math.round(Math.min(860, Math.max(456, innerWidth * 0.48))) : 456);
  const [width, setWidth] = useState(measure);
  useEffect(() => {
    const read = () => setWidth(measure());
    window.addEventListener('resize', read);
    return () => window.removeEventListener('resize', read);
  }, [wide]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    vault?.inset(narrow() ? 0 : width, narrow() ? innerHeight * 0.58 : 0);
  }, [vault, width]);
  if (look !== 'vault') return children;
  return (
    <div
      className="book"
      data-shown={shown}
      inert={!shown}
      style={{ '--sheet': `${width}px` } as CSSProperties}
    >
      <div className="leaf">{children}</div>
    </div>
  );
}
