import * as THREE from 'three';
import places from './keys.json';

const W = 390;
const H = 844;
const SCALE = 2;
type Box = number[];
const KEYS = places.keys as Record<string, Box>;
const [dotsX, dotsY, dotsW, dotsH] = places.dots as [number, number, number, number];

export type Shows = { lock: number; key: string | null } | 'real' | 'fake' | 'empty';

/** The phone in the scene, with keys that can be pressed. */
export class Screen {
  readonly texture: THREE.CanvasTexture;
  private readonly ctx: CanvasRenderingContext2D;
  private said = '';

  constructor(
    private readonly faces: CanvasImageSource & { width: number; height: number },
    private readonly empty: CanvasImageSource,
    private readonly frames: { real: number; ask: number; fake: number; count: number },
  ) {
    const c = document.createElement('canvas');
    c.width = W * SCALE;
    c.height = H * SCALE;
    this.ctx = c.getContext('2d')!;
    this.ctx.scale(SCALE, SCALE);
    this.texture = new THREE.CanvasTexture(c);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
  }

  private frame(i: number, x = 0, y = 0, w = W, h = H): void {
    const k = this.faces.height / H;
    const left = (i * this.faces.width) / this.frames.count;
    this.ctx.drawImage(this.faces, left + x * k, y * k, w * k, h * k, x, y, w, h);
  }

  show(s: Shows): void {
    const said = typeof s === 'string' ? s : `${s.lock} ${s.key}`;
    if (said === this.said) return;
    this.said = said;
    const { ctx } = this;
    if (s === 'empty') ctx.drawImage(this.empty, 0, 0, W, H);
    else if (typeof s === 'string') this.frame(this.frames[s]);
    else {
      this.frame(this.frames.ask);
      if (s.lock) this.frame(this.frames.ask + s.lock, dotsX, dotsY, dotsW, dotsH);
      const key = s.key ? KEYS[s.key] : undefined;
      if (key) {
        const [x, y, w, h] = key as [number, number, number, number];
        ctx.fillStyle = '#1b2c98';
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 10);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = '500 24px "Special Gothic Variable"';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(s.key!, x + w / 2, y + h / 2 + 1);
      }
    }
    this.texture.needsUpdate = true;
  }

  /** The key at a place on the screen, with a little room around each one. */
  static keyAt(u: number, v: number): string | null {
    const x = u * W;
    const y = (1 - v) * H;
    for (const [name, [kx, ky, w, h]] of Object.entries(KEYS) as [
      string,
      [number, number, number, number],
    ][])
      if (x > kx - 4 && x < kx + w + 4 && y > ky - 4 && y < ky + h + 4) return name;
    return null;
  }
}
