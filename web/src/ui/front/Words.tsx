import { useEffect, useRef, useState, type CSSProperties } from 'react';

export function Words({
  text,
  on,
  as: Tag = 'h2',
  id,
}: {
  text: string;
  on?: boolean;
  as?: 'h1' | 'h2';
  id?: string;
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (on !== undefined || !ref.current) return;
    const eye = new IntersectionObserver(
      ([e]) => {
        if (e?.isIntersecting) {
          setSeen(true);
          eye.disconnect();
        }
      },
      { rootMargin: '0px 0px -12% 0px' },
    );
    eye.observe(ref.current);
    return () => eye.disconnect();
  }, [on]);
  return (
    <Tag className="words" ref={ref} id={id} data-on={on ?? seen} aria-label={text}>
      {text.split(' ').map((w, i) => (
        <span key={i} aria-hidden="true">
          <i style={{ '--i': i } as CSSProperties}>{w}</i>{' '}
        </span>
      ))}
    </Tag>
  );
}
