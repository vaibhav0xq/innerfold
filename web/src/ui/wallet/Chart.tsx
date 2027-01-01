import { useMemo, useState, type PointerEvent } from 'react';
import { money, when } from '../../core/money';
import type { Entry } from '../../core/types';

const H = 100;
const W = 1000;
const DAY = 86_400_000;
const RANGES: [name: string, days: number][] = [
  ['7D', 7],
  ['30D', 30],
  ['All', 0],
];

function steps(entries: Entry[], now: bigint) {
  let sum = 0n;
  const points = [...entries]
    .sort((a, b) => a.time - b.time)
    .flatMap((e) => {
      if (e.kind === 'letter' || e.kind === 'elsewhere') return [];
      sum +=
        e.kind === 'paid' || e.kind === 'out' || e.kind === 'taken' || e.kind === 'moved'
          ? -e.amount
          : e.amount;
      return [{ time: e.time, sum: sum < 0n ? 0n : sum }];
    });
  points.push({ time: Math.max(Date.now(), (points.at(-1)?.time ?? 0) + 1), sum: now });
  return points;
}

export function BalanceChart({ entries, now }: { entries: Entry[]; now: bigint }) {
  const [range, setRange] = useState(2);
  const [at, setAt] = useState<number | null>(null);
  const line = useMemo(() => {
    let points = steps(entries, now);
    if (points.length < 3) return null;
    const to = points.at(-1)!.time;
    // A chart of a few hours says nothing.
    if (to - points[0]!.time < DAY) return null;
    const days = RANGES[range]![1];
    const from = days ? Math.max(to - days * DAY, points[0]!.time) : points[0]!.time;
    const before = points.filter((p) => p.time <= from).at(-1)!;
    points = [{ time: from, sum: before.sum }, ...points.filter((p) => p.time > from)];
    const all = points.map((p) => Number(p.sum) / 1e6);
    const [low, high] = [Math.min(...all), Math.max(...all)];
    const room = Math.max((high - low) * 0.18, high * 0.04, 1);
    const [bottom, top] = [Math.max(0, low - room), high + room];
    const y = (v: number) => H - ((v - bottom) / (top - bottom)) * H;
    const dots = points.map((p, i) => ({
      ...p,
      x: ((p.time - from) / (to - from)) * W,
      y: y(all[i]!),
    }));
    const path = dots
      .map((p, i) =>
        i ? `H${p.x.toFixed(1)}V${p.y.toFixed(1)}` : `M${p.x.toFixed(1)} ${p.y.toFixed(1)}`,
      )
      .join('');
    const label = (v: number) =>
      top >= 10_000 ? `$${Math.round(v / 1000)}K` : `$${Math.round(v).toLocaleString('en-US')}`;
    return {
      dots,
      path,
      from,
      marks: [0.12, 0.5, 0.88].map((k) => ({ y: k * 100, text: label(top - k * (top - bottom)) })),
      grown: now - points[0]!.sum,
    };
  }, [entries, now, range]);
  if (!line) return null;
  const read = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    setAt(
      Math.max(
        0,
        line.dots.findLastIndex((p) => p.x <= x),
      ),
    );
  };
  const end = line.dots.at(-1)!;
  const p = at === null ? null : line.dots[at]!;
  return (
    <figure className="chart">
      <div
        className="plot"
        onPointerMove={read}
        onPointerDown={read}
        onPointerLeave={() => setAt(null)}
        role="img"
        aria-label={`Balance since ${when(line.from)}. It is ${money(now)} now. Every change is listed in Activity.`}
      >
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="under" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--accent)" stopOpacity="0.2" />
              <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {line.marks.map((m) => (
            <path key={m.y} className="mark" d={`M0 ${m.y}H${W}`} />
          ))}
          <path className="area" fill="url(#under)" d={`${line.path}V${H}H0Z`} />
          <path className="line" d={line.path} />
        </svg>
        {!p && <i className="dot" style={{ left: `${end.x / 10}%`, top: `${end.y}%` }} />}
        {p && (
          <>
            <i className="cross" style={{ left: `${p.x / 10}%` }} />
            <i className="dot" style={{ left: `${p.x / 10}%`, top: `${p.y}%` }} />
            <p className="tip" data-left={p.x > 700} style={{ left: `${p.x / 10}%` }}>
              <b>{money(p.sum)}</b>
              {when(p.time)}
            </p>
          </>
        )}
      </div>
      <div className="axis" aria-hidden="true">
        {line.marks.map((m) => (
          <span key={m.y} style={{ top: `${m.y}%` }}>
            {m.text}
          </span>
        ))}
      </div>
      <figcaption>
        <span>{when(line.from).split(',')[0]}</span>
        <span className="ranges" role="group" aria-label="Time range">
          {RANGES.map(([name], i) => (
            <button
              key={name}
              type="button"
              aria-pressed={range === i}
              onClick={() => {
                setRange(i);
                setAt(null);
              }}
            >
              {name}
            </button>
          ))}
        </span>
        <span>Today</span>
      </figcaption>
    </figure>
  );
}
