/**
 * The wall is 1000 by 1000 doors. The digits of a number alternate row, column, row, column, row, column, so
 * every pair of digits narrows the view to a block ten times smaller each way. Typing a number is a dive.
 *
 * Wall space has its origin at the top left and y runs down. One unit is the height of a door.
 */
export const DOOR = { w: 1.7, h: 1 } as const;
export const GAP_10 = 0.5;
export const GAP_100 = 5;

export const GROUP = { w: DOOR.w * 10 + GAP_10, h: DOOR.h * 10 + GAP_10 } as const;
export const PANEL = { w: GROUP.w * 10 + GAP_100, h: GROUP.h * 10 + GAP_100 } as const;
export const WALL = { w: PANEL.w * 10, h: PANEL.h * 10 } as const;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function span(
  digits: readonly number[],
  panel: number,
  group: number,
  door: number,
): [start: number, size: number] {
  let start = 0;
  let size = panel * 10;
  if (digits[0] !== undefined) {
    start += digits[0] * panel + GAP_100 / 2;
    size = group * 10;
  }
  if (digits[1] !== undefined) {
    start += digits[1] * group + GAP_10 / 2;
    size = door * 10;
  }
  if (digits[2] !== undefined) {
    start += digits[2] * door;
    size = door;
  }
  return [start, size];
}

export function regionOf(typed: string): Rect {
  const d = [...typed].map(Number);
  const [y, h] = span(
    [d[0], d[2], d[4]].filter((v) => v !== undefined),
    PANEL.h,
    GROUP.h,
    DOOR.h,
  );
  const [x, w] = span(
    [d[1], d[3], d[5]].filter((v) => v !== undefined),
    PANEL.w,
    GROUP.w,
    DOOR.w,
  );
  return { x, y, w, h };
}

export function cellOf(number: string): [column: number, row: number] {
  const d = [...number.padEnd(6, '0')].map(Number) as [
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  return [d[1] * 100 + d[3] * 10 + d[5], d[0] * 100 + d[2] * 10 + d[4]];
}

export function numberAt(x: number, y: number): string | null {
  const axis = (v: number, panel: number, group: number, door: number) => {
    const a = Math.floor(v / panel);
    const inPanel = v - a * panel - GAP_100 / 2;
    const b = Math.floor(inPanel / group);
    const inGroup = inPanel - b * group - GAP_10 / 2;
    const c = Math.floor(inGroup / door);
    return [a, b, c].every((n) => n >= 0 && n <= 9) ? [a, b, c] : null;
  };
  const column = axis(x, PANEL.w, GROUP.w, DOOR.w);
  const row = axis(y, PANEL.h, GROUP.h, DOOR.h);
  return column && row ? `${row[0]}${column[0]}${row[1]}${column[1]}${row[2]}${column[2]}` : null;
}

/**
 * How tall a slice of wall the camera should see for what has been typed. `free` is the share of the screen that
 * no panel covers, so the target always fits in the part you can actually see.
 */
export function viewHeightFor(
  typed: string,
  aspect: number,
  free: { x: number; y: number },
): number {
  const n = typed.length;
  const whole = Math.min(WALL.h, WALL.w / aspect) * 0.985;
  if (n === 0) return whole;
  const last = n >= 6;
  const fit = (r: Rect) =>
    Math.max((r.h * (last ? 1.9 : 1.1)) / free.y, (r.w * (last ? 1.22 : 1.05)) / (aspect * free.x));
  const even = n < 2 ? whole : Math.min(whole, fit(regionOf(typed.slice(0, n - (n % 2)))));
  return n % 2 ? even * 0.62 : even;
}
