import { CALM, type Room } from './table';

export const FACES = { real: 0, ask: 1, fake: 8, count: 9 } as const;

const between = (p: number, from: number, to: number) =>
  Math.min(1, Math.max(0, (p - from) / (to - from)));
const soft = (x: number) => x * x * (3 - 2 * x);

const WALK = {
  wide: { from: -7.4, stop: 0.4, to: 9.2, up: -3, size: 7.7 },
  tall: { from: -8.2, stop: -1.8, to: 5, up: -2.2, size: 5.2 },
} as const;

export const LENGTH = 4.35;

/**
 * The film on the table, told by the scroll bar: `p` counts screens. Someone walks in front of the window, you type
 * the fake PIN, the box turns into the small one, they walk on.
 */
export function roomAt(p: number, room: Room, tall = false): void {
  const walk = WALK[tall ? 'tall' : 'wide'];
  const come = soft(between(p, 0.28, 1.05));
  const go = soft(between(p, 2.95, 3.65));
  room.guest[0] = walk.from + come * (walk.stop - walk.from) + go * (walk.to - walk.stop);
  room.guest[1] =
    walk.up + (Math.sin(come * Math.PI * 3) * (1 - come) + Math.sin(go * Math.PI * 3)) * 0.07;
  room.guest[2] = walk.size;
  room.guest[3] = p > 0.2 && p < 3.75 ? 1 : 0;
  const near = come * (1 - go);
  room.sky = CALM.sky * (1 - 0.16 * near);
  room.swap = soft(between(p, 2.06, 2.34)) * (1 - soft(between(p, 3.4, 3.72)));

  const typed = Math.floor(between(p, 1.3, 1.96) * 6.001);
  if (p < 1.12) face(room, FACES.real, FACES.real, 0);
  else if (p < 1.2) face(room, FACES.real, FACES.ask, between(p, 1.12, 1.2));
  else if (p < 2.02) face(room, FACES.ask + typed, FACES.ask + typed, 0);
  else if (p < 2.12) face(room, FACES.ask + 6, FACES.fake, between(p, 2.02, 2.12));
  else if (p < 3.4) face(room, FACES.fake, FACES.fake, 0);
  else face(room, FACES.fake, FACES.real, between(p, 3.4, 3.5));
}

function face(room: Room, a: number, b: number, mix: number): void {
  room.face[0] = a;
  room.face[1] = b;
  room.face[2] = mix;
}

export function lineAt(p: number): number {
  if (p < 0.4) return 0;
  if (p < 0.5) return -1;
  if (p < 1.14) return 1;
  if (p < 2.04) return 2;
  if (p < 3.0) return 3;
  return p < 3.14 ? -1 : 4;
}
