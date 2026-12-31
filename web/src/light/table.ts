import { fragment, vertex } from './shader';

export interface Shot {
  eye: number[];
  right: number[];
  up: number[];
  back: number[];
  side: number[];
  across: number[];
  tan: number;
  tallest: number;
  frame: [left: number, right: number, bottom: number, top: number];
  screen: [number, number][];
  part: [number, number, number, number];
  tops: [number, number, number, number];
  ends: [side: number, up: number];
}

export interface Room {
  open: number;
  sky: number;
  sun: number;
  swap: number;
  face: [from: number, to: number, mix: number];
  lit: number;
  guest: [number, number, number, number];
  drift: [number, number];
}

export const CALM: Room = {
  open: 0.46,
  sky: 0.56,
  sun: 4.4,
  swap: 0,
  face: [0, 0, 0],
  lit: 1.5,
  guest: [9, 0, 9, 0],
  drift: [0, 0],
};

function toSquare(p: [number, number][]): number[] {
  const [a, b, c, d] = p as [
    [number, number],
    [number, number],
    [number, number],
    [number, number],
  ];
  const sx = a[0] - b[0] + c[0] - d[0];
  const sy = a[1] - b[1] + c[1] - d[1];
  const dx1 = b[0] - c[0];
  const dx2 = d[0] - c[0];
  const dy1 = b[1] - c[1];
  const dy2 = d[1] - c[1];
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / det;
  const h = (dx1 * sy - sx * dy1) / det;
  const m = [
    b[0] - a[0] + g * b[0],
    d[0] - a[0] + h * d[0],
    a[0],
    b[1] - a[1] + g * b[1],
    d[1] - a[1] + h * d[1],
    a[1],
    g,
    h,
    1,
  ] as const;
  const [A, B, C, D, E, F, G, H, I] = m;
  return [
    E * I - F * H,
    F * G - D * I,
    D * H - E * G,
    C * H - B * I,
    A * I - C * G,
    B * G - A * H,
    B * F - C * E,
    C * D - A * F,
    A * E - B * D,
  ];
}

export function person(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 512, 512);
  ctx.filter = 'blur(3px)';
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.moveTo(96, 560);
  ctx.bezierCurveTo(88, 440, 86, 366, 104, 326);
  ctx.bezierCurveTo(122, 292, 172, 282, 214, 262);
  ctx.bezierCurveTo(228, 254, 230, 240, 228, 226);
  ctx.bezierCurveTo(212, 206, 204, 178, 204, 150);
  ctx.bezierCurveTo(204, 112, 226, 84, 258, 84);
  ctx.bezierCurveTo(284, 84, 302, 98, 309, 120);
  ctx.bezierCurveTo(322, 122, 338, 130, 344, 138);
  ctx.bezierCurveTo(336, 144, 322, 146, 312, 146);
  ctx.bezierCurveTo(314, 176, 306, 206, 290, 226);
  ctx.bezierCurveTo(288, 242, 290, 254, 304, 262);
  ctx.bezierCurveTo(346, 282, 398, 290, 416, 326);
  ctx.bezierCurveTo(434, 366, 432, 440, 424, 560);
  ctx.fill();
  return c;
}

const LAYERS = ['fill1', 'fill0', 'sun1', 'sun0', 'high1', 'high0', 'glow'] as const;
const NAMES = [
  'uFill1',
  'uFill0',
  'uSun1',
  'uSun0',
  'uHigh1',
  'uHigh0',
  'uGlow',
  'uFace',
  'uPerson',
] as const;

export class Table {
  readonly room: Room = { ...CALM, face: [0, 0, 0], guest: [9, 0, 9, 0], drift: [0, 0] };
  private readonly gl: WebGL2RenderingContext;
  private readonly at: Record<string, WebGLUniformLocation | null> = {};
  private shot: Shot | null = null;
  private lost = false;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    if (!gl) throw new Error('WebGL is not available');
    this.gl = gl;
    canvas.addEventListener('webglcontextlost', () => {
      this.lost = true;
    });
    const program = gl.createProgram();
    for (const [kind, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(kind)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw new Error(
        gl.getProgramInfoLog(program) ??
          gl.getShaderInfoLog(gl.getAttachedShaders(program)![1]!) ??
          'shader',
      );
    gl.useProgram(program);
    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < count; i++) {
      const name = gl.getActiveUniform(program, i)!.name;
      this.at[name] = gl.getUniformLocation(program, name);
    }
    NAMES.forEach((name, i) => gl.uniform1i(this.at[name] ?? null, i));
    gl.bindVertexArray(gl.createVertexArray());
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    this.put(8, person(), false);
  }

  private put(
    unit: number,
    image: TexImageSource,
    colour: boolean,
    small = false,
    exact = false,
  ): void {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    if (exact) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, image);
    else
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        colour ? gl.SRGB8_ALPHA8 : gl.RGBA8,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        image,
      );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, exact ? gl.NEAREST : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (small) {
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
      if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    } else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, exact ? gl.NEAREST : gl.LINEAR);
  }

  async load(
    address: (layer: string) => string,
    shot: Shot,
    faces: { address: string; count: number },
    signal?: AbortSignal,
  ): Promise<void> {
    const get = async (url: string) =>
      createImageBitmap(await (await fetch(url, { signal })).blob(), {
        colorSpaceConversion: 'none',
        premultiplyAlpha: 'none',
      });
    const waiting = [...LAYERS.map((l) => get(address(l))), get(faces.address)];
    const { gl } = this;
    for (let i = 0; i < waiting.length; i++) {
      const image = await waiting[i]!;
      await new Promise(requestAnimationFrame);
      if (signal?.aborted || this.lost) return;
      this.put(i, image, i < 4 || i > 5, i === 7, i === 4 || i === 5);
      image.close();
    }
    this.shot = shot;
    const v3 = (name: string, v: number[]) =>
      gl.uniform3f(this.at[name] ?? null, v[0]!, v[1]!, v[2]!);
    v3('uEye', shot.eye);
    v3('uRight', shot.right);
    v3('uUp', shot.up);
    v3('uBack', shot.back);
    v3('uSide', shot.side);
    v3('uAcross', shot.across);
    gl.uniform4f(this.at.uFrame ?? null, ...shot.frame);
    gl.uniform4f(this.at.uPart ?? null, ...shot.part);
    gl.uniform4f(this.at.uTops ?? null, ...shot.tops);
    gl.uniform2f(this.at.uEnds ?? null, ...shot.ends);
    gl.uniform1f(this.at.uTall ?? null, shot.tallest);
    gl.uniform1f(this.at.uLens ?? null, shot.tan);
    gl.uniform1f(this.at.uFaces ?? null, faces.count);
    gl.uniformMatrix3fv(this.at.uScreen ?? null, false, toSquare(shot.screen));
    this.fit();
  }

  fit(most = 2): void {
    const { gl, canvas, shot } = this;
    if (!shot) return;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const scale = Math.min(devicePixelRatio, most);
    if (canvas.width !== Math.round(w * scale) || canvas.height !== Math.round(h * scale)) {
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
    const [x0, x1, y0, y1] = shot.frame;
    const wide = x1 - x0 > y1 - y0;
    const unit = Math.max(w / (x1 - x0), h / (y1 - y0), wide ? 0 : Math.min(w / 1.8, h * 0.31));
    const uw = w / unit;
    const uh = h / unit;
    if (wide)
      gl.uniform4f(this.at.uSpan ?? null, x1 - uw, x1, (y0 + y1 - uh) / 2, (y0 + y1 + uh) / 2);
    else gl.uniform4f(this.at.uSpan ?? null, (x0 + x1 - uw) / 2, (x0 + x1 + uw) / 2, y0, y0 + uh);
  }

  draw(): void {
    const { gl, at, room } = this;
    if (!this.shot || this.lost) return;
    gl.uniform1f(at.uOpen ?? null, room.open);
    gl.uniform3f(at.uSky ?? null, room.sky, room.sky, room.sky);
    gl.uniform3f(at.uSunny ?? null, room.sun, room.sun, room.sun);
    gl.uniform1f(at.uSwap ?? null, room.swap);
    gl.uniform3f(at.uFacing ?? null, ...room.face);
    gl.uniform1f(at.uLit ?? null, room.lit);
    gl.uniform1f(at.uGlowing ?? null, room.lit * 0.05);
    gl.uniform4f(at.uGuest ?? null, ...room.guest);
    gl.uniform2f(at.uDrift ?? null, ...room.drift);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  dispose(): void {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
