export class Spring {
  value: number;
  velocity = 0;
  target: number;
  halfLife: number;

  constructor(value: number, halfLife: number) {
    this.value = value;
    this.target = value;
    this.halfLife = halfLife;
  }

  step(dt: number): number {
    const y = (2 * Math.LN2) / Math.max(this.halfLife, 1e-4);
    const offset = this.value - this.target;
    const pull = this.velocity + offset * y;
    const decay = Math.exp(-y * dt);
    this.value = decay * (offset + pull * dt) + this.target;
    this.velocity = decay * (this.velocity - pull * y * dt);
    return this.value;
  }

  snap(value: number = this.target): void {
    this.value = value;
    this.target = value;
    this.velocity = 0;
  }
}

export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function part(t: number, from: number, to: number): number {
  const x = clamp((t - from) / (to - from));
  return x * x * x * (x * (x * 6 - 15) + 10);
}
