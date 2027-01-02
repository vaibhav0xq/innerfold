import { useEffect, useRef } from 'react';

/** What the light reacts to. It never depends on which PIN was typed. */
export interface Mood {
  digits: number;
  busy: boolean;
  leaving: boolean;
}

const VERTEX = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
const FRAGMENT = `precision highp float;
uniform vec2 uSize, uMouse;
uniform float uTime, uOpen, uOut, uBusy, uNight;

float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float leaves(vec2 p) {
  return noise(p) * .55 + noise(p * 2.3 + 7.1) * .3 + noise(p * 5.1 + 3.7) * .15;
}

void main() {
  vec2 p = (gl_FragCoord.xy - .5 * uSize) / uSize.y + uMouse * .03;
  float t = uTime;

  // Distance across the slats and along them.
  float across = dot(p, vec2(-.40, .917)), along = dot(p, vec2(.917, .40));
  across += .006 * sin(t * .31) + t * .0045;

  // The gap between two slats widens with every digit.
  float gap = .34 + .24 * uOpen + 1.3 * uOut;
  gap += uBusy * .13 * sin(along * 5. - t * 3.2);
  float soft = mix(.05, .2, smoothstep(-.8, .9, along));
  float f = abs(fract(across / .23) - .5) * 2.;
  float light = 1. - smoothstep(gap - soft, gap + soft, f);

  // Branches outside the window move in the wind.
  vec2 wind = vec2(t * .035 + .05 * sin(t * .7), .05 * sin(t * .53 + p.x * 2.));
  float shade = smoothstep(.47, .66, leaves(p * 2.6 + wind));
  light *= 1. - .62 * shade * smoothstep(-.35, .75, p.x + p.y * .6) * (1. - uOut);

  vec3 dark = mix(vec3(.635, .643, .690), vec3(.016, .022, .050), uNight);
  vec3 sun = mix(vec3(.957, .937, .898), vec3(.165, .240, .470), uNight);
  vec3 color = mix(dark, sun, light);
  color += light * (1. - light) * mix(vec3(.10, .035, -.05), vec3(.02, .03, .09), uNight);
  color *= 1. - .16 * dot(p * vec2(.7, 1.), p * vec2(.7, 1.));

  // Plaster grain also hides banding.
  color += (noise(gl_FragCoord.xy * .55) - .5) * .016 + (hash(gl_FragCoord.xy + t) - .5) * .008;
  gl_FragColor = vec4(color, 1.);
}`;

function start(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, depth: false });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.bindAttribLocation(program, 0, 'a');
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const at = (name: string) => gl.getUniformLocation(program, name);
  return {
    gl,
    size: at('uSize'),
    mouse: at('uMouse'),
    time: at('uTime'),
    open: at('uOpen'),
    out: at('uOut'),
    busy: at('uBusy'),
    night: at('uNight'),
  };
}

/** Sunlight through a blind. Falls back to still stripes from CSS without WebGL. */
export function Sunlight({ mood, night }: { mood: Mood; night: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const now = useRef({ mood, night });
  const redraw = useRef(() => {});
  useEffect(() => {
    now.current = { mood, night };
    redraw.current();
  }, [mood, night]);
  useEffect(() => {
    const el = canvas.current!;
    const scene = start(el);
    if (!scene) return;
    const { gl } = scene;
    let calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Slow devices get a smaller picture first and a still one if that is not enough.
    let widest = 1500;
    let late = 0;
    const pointer = { x: 0, y: 0 };
    const is = { x: 0, y: 0, open: 0, out: 0, busy: 0, night: now.current.night ? 1 : 0 };
    let frame = 0;
    let last = 0;
    let time = 20;
    const fit = () => {
      // Shadows are soft, so a smaller picture looks the same.
      const scale = Math.min(1, widest / Math.max(el.clientWidth, el.clientHeight, 1));
      el.width = Math.max(2, Math.round(el.clientWidth * scale));
      el.height = Math.max(2, Math.round(el.clientHeight * scale));
      gl.viewport(0, 0, el.width, el.height);
      if (calm) draw(0);
    };
    const draw = (stamp: number) => {
      // Background light needs no more than 60 frames on fast displays.
      if (!calm) frame = requestAnimationFrame(draw);
      const step = Math.min((stamp - last) / 1000, 0.1);
      if (step < 0.014 && !calm) return;
      last = stamp;
      late = step > 0.034 ? late + 1 : Math.max(0, late - 0.25);
      if (late > 8 && !calm) {
        late = 0;
        if (widest > 500) {
          widest /= 2;
          fit();
        } else {
          calm = true;
          cancelAnimationFrame(frame);
        }
      }
      if (!calm) time += step;
      const want = now.current;
      const toward = (from: number, to: number, speed: number) =>
        calm ? to : from + (to - from) * (1 - Math.exp(-speed * step));
      is.x = toward(is.x, pointer.x, 3);
      is.y = toward(is.y, pointer.y, 3);
      is.open = toward(is.open, want.mood.busy ? 1 : want.mood.digits / 6, 7);
      is.busy = toward(is.busy, want.mood.busy && !want.mood.leaving ? 1 : 0, 3);
      is.out = toward(is.out, want.mood.leaving ? 1 : 0, 5);
      is.night = toward(is.night, want.night ? 1 : 0, 6);
      gl.uniform2f(scene.size, el.width, el.height);
      gl.uniform2f(scene.mouse, is.x, is.y);
      gl.uniform1f(scene.time, time);
      gl.uniform1f(scene.open, is.open);
      gl.uniform1f(scene.out, is.out);
      gl.uniform1f(scene.busy, is.busy);
      gl.uniform1f(scene.night, is.night);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    redraw.current = () => calm && draw(0);
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      pointer.x = e.clientX / innerWidth - 0.5;
      pointer.y = 0.5 - e.clientY / innerHeight;
    };
    const sizes = new ResizeObserver(fit);
    sizes.observe(el);
    fit();
    el.dataset.on = 'true';
    if (!calm) {
      window.addEventListener('pointermove', move, { passive: true });
      frame = requestAnimationFrame(draw);
    }
    return () => {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      window.removeEventListener('pointermove', move);
      redraw.current = () => {};
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, []);
  return <canvas ref={canvas} className="sunlight" aria-hidden="true" />;
}
