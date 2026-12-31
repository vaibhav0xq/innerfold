import * as THREE from 'three';
import { OpenBox } from './box';
import { cellOf, numberAt, regionOf, viewHeightFor, WALL } from './layout';
import { clamp, mix, part, Spring } from './motion';
import { wallFragment, wallVertex } from './shaders';
import { digitTexture, noiseTexture, prints, slatTexture } from './textures';

const FOV = 28;
const HALF = Math.tan((FOV * Math.PI) / 360);
const STAND = 0.66;
const SUN = new THREE.Vector3(-0.36, 0.78, 0.52).normalize();
const SLAT = 0.4;
const REACH = 26;
const BEAM = 3.6;

export class Vault {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 6000);
  private readonly uniforms: Record<string, THREE.IUniform>;
  private readonly lamp = new THREE.SpotLight('#ffe9c8', 0, 0, Math.atan(BEAM / REACH), 0.1, 0);
  private box: OpenBox | null = null;
  private wall: THREE.Mesh | null = null;

  onArrive: (() => void) | null = null;

  private typed = '';
  private placed = '';
  private trying = false;
  private pull = 1;
  private next: number | null = null;
  private wantOpen = false;
  private arrived = false;
  private open = 0;
  private aspect = 1;

  /* The camera is a slice of the wall: a centre and a height. Diving in, the centre springs to the target in units of
     the view, so the target never leaves the screen. Pulling back, the centre follows the height along a straight line
     (the slopes), so every slice on the way out lies inside the wall and you never look past its edge. */
  private readonly height = new Spring(Math.log(WALL.h), 0.24);
  private readonly offX = new Spring(0, 0.2);
  private readonly offY = new Spring(0, 0.2);
  private slopeX = 0;
  private slopeY = 0;
  private aimX: number = WALL.w / 2;
  private aimY: number = WALL.h / 2;
  private view: number = WALL.h;
  private atX: number = WALL.w / 2;
  private atY: number = WALL.h / 2;
  private viewRate = 0;
  private rateX = 0;
  private rateY = 0;
  private readonly yaw = new Spring(0, 0.22);
  private readonly pitch = new Spring(0, 0.22);
  private readonly dim = new Spring(0, 0.16);
  private readonly glow = new Spring(0, 0.2);
  private readonly stand = new Spring(1, 0.26);
  private readonly spellBig = new Spring(1, 0.13);
  private readonly spellSmall = new Spring(0, 0.13);
  private readonly right = new Spring(0, 0.2);
  private readonly bottom = new Spring(0, 0.2);
  private wide = 1;
  private tall = 1;

  private readonly day = new Spring(1, 0.34);

  private last = 0;
  private clock = 0;
  private frame = 0;
  private slow = 0;
  private resting = false;
  private scale = 1;
  private readonly calm: boolean;
  private readonly off: (() => void)[] = [];

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.setClearColor('#2a1d0d');
    this.uniforms = {
      uDigits: { value: null },
      uNoise: { value: null },
      uCam: { value: new THREE.Vector3() },
      uTime: { value: 0 },
      uKey: { value: 0 },
      uLight: { value: 1 },
      uFocus: { value: new THREE.Vector2() },
      uVel: { value: new THREE.Vector2() },
      uZoomVel: { value: 0 },
      uDay: { value: 1 },
      uBeam: { value: new THREE.Vector4(0, 0, 0, 1) },
      uAcross: { value: new THREE.Vector3(0, 1, 0).addScaledVector(SUN, -SUN.y).normalize() },
      uRegion: { value: new THREE.Vector4(0, 0, WALL.w, WALL.h) },
      uDim: { value: 0 },
      uHole: { value: new Int32Array([-1, -1]) },
      uHoleOn: { value: 0 },
      uGlow: { value: 0 },
      uAround: { value: 0.34 },
      uSpell: { value: new THREE.Vector2(1, 0) },
    };
  }

  async start(): Promise<void> {
    this.uniforms.uNoise!.value = noiseTexture();
    this.uniforms.uDigits!.value = await digitTexture();
    this.scene.environment = this.room();
    this.scene.environmentIntensity = 0.48;

    const material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: wallVertex,
      fragmentShader: wallFragment,
      uniforms: this.uniforms,
    });
    this.wall = new THREE.Mesh(new THREE.PlaneGeometry(WALL.w, WALL.h), material);
    this.wall.frustumCulled = false;
    this.box = new OpenBox(this.uniforms, await prints());
    this.lamp.castShadow = true;
    this.lamp.map = slatTexture((BEAM * 2) / SLAT);
    this.lamp.shadow.mapSize.set(1024, 1024);
    this.lamp.shadow.radius = 5;
    this.lamp.shadow.bias = -0.0004;
    this.lamp.shadow.normalBias = 0.012;
    this.scene.add(this.wall, this.box.group, this.lamp, this.lamp.target);

    this.resize();
    this.settle();

    this.place('500000');
    this.lamp.intensity = 1;
    this.box.pose(1);
    this.box.group.visible = true;
    const at = this.box.group.position;
    this.camera.position.set(at.x - 1, at.y + 3, 5);
    this.camera.lookAt(at.x, at.y, 0.8);
    this.camera.updateMatrixWorld();
    for (const amount of [184_300, 48, 0]) {
      this.box.fill(amount);
      if (amount === 184_300) await this.renderer.compileAsync(this.scene, this.camera);
      this.renderer.shadowMap.needsUpdate = true;
      this.renderer.render(this.scene, this.camera);
    }
    this.box.pose(0);
    this.box.group.visible = false;

    for (const digits of ['2', '25', '258', '2580', '25801', '258013', '']) {
      this.type(digits);
      for (let i = 0; i < 3; i++) this.draw(1 / 30);
    }
    this.jump('', null);
    this.clock = 0;
    this.draw(0);

    const listen = <K extends keyof WindowEventMap>(
      name: K,
      fn: (e: WindowEventMap[K]) => void,
      options?: AddEventListenerOptions,
    ) => {
      window.addEventListener(name, fn, options);
      this.off.push(() => window.removeEventListener(name, fn));
    };
    listen('resize', () => this.resize());
    listen(
      'pointermove',
      (e) => {
        if (e.pointerType === 'touch' || this.calm) return;
        this.yaw.target = (e.clientX / innerWidth - 0.5) * -0.13;
        this.pitch.target = (e.clientY / innerHeight - 0.5) * 0.11;
      },
      { passive: true },
    );
    const onHide = () =>
      document.hidden ? cancelAnimationFrame(this.frame) : this.resting || this.wake();
    document.addEventListener('visibilitychange', onHide);
    this.off.push(() => document.removeEventListener('visibilitychange', onHide));
    if (!this.resting) this.wake();
  }

  rest(on: boolean): void {
    if (on === this.resting) return;
    this.resting = on;
    if (on) cancelAnimationFrame(this.frame);
    else this.wake();
  }

  type(digits: string): void {
    if (digits === this.typed) return;
    if (this.wantOpen || this.open > 0) this.close();
    this.typed = digits;
    this.arrived = false;
    this.aim();
  }

  shine(on: boolean): void {
    this.day.target = on ? 1 : 0;
    if (this.calm) this.day.snap();
  }

  reveal(amount: number): void {
    this.wantOpen = true;
    this.box?.fill(amount);
  }

  wait(on: boolean): void {
    this.trying = on;
  }

  swap(amount: number): void {
    if (!this.wantOpen) return;
    if (this.calm || this.open < 1) this.box?.fill(amount);
    else this.next = amount;
  }

  close(): void {
    this.wantOpen = false;
  }

  inset(right: number, bottom: number): void {
    this.right.target = right;
    this.bottom.target = bottom;
    if (this.calm) {
      this.right.snap();
      this.bottom.snap();
    }
    this.steer();
  }

  pick(clientX: number, clientY: number): string | null {
    if (this.wantOpen) return null;
    const box = this.canvas.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(
      new THREE.Vector2(
        ((clientX - box.left) / box.width) * 2 - 1,
        1 - ((clientY - box.top) / box.height) * 2,
      ),
      this.camera,
    );
    const hit = new THREE.Vector3();
    if (!ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), hit)) return null;
    const number = numberAt(hit.x + WALL.w / 2, WALL.h / 2 - hit.y);
    return number
      ? number.slice(0, Math.min(6, (Math.floor(this.typed.length / 2) + 1) * 2))
      : null;
  }

  jump(digits: string, amount: number | null): void {
    this.typed = digits;
    if (amount === null) {
      this.wantOpen = this.arrived = false;
      this.open = 0;
    }
    this.aim();
    for (const spring of [this.dim, this.spellBig, this.spellSmall, this.right, this.bottom])
      spring.snap();
    this.settle();
    if (amount !== null) {
      this.reveal(amount);
      this.open = 1;
      this.arrived = true;
      this.place(digits);
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  stats(): { scale: number; pixels: number; open: number; calls: number; resting: boolean } {
    const s = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    return {
      scale: this.scale,
      pixels: s.x * s.y,
      open: this.open,
      calls: this.renderer.info.render.calls,
      resting: this.resting,
    };
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    for (const fn of this.off) fn();
    this.box?.dispose();
    (this.wall?.material as THREE.Material | undefined)?.dispose();
    this.wall?.geometry.dispose();
    (this.uniforms.uDigits!.value as THREE.Texture | null)?.dispose();
    (this.uniforms.uNoise!.value as THREE.Texture | null)?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  private free(): { x: number; y: number } {
    return {
      x: clamp(1 - this.right.target / this.wide, 0.3),
      y: clamp(1 - this.bottom.target / this.tall, 0.3),
    };
  }

  private aim(): void {
    const region = regionOf(this.typed);
    const whole = regionOf(this.typed.slice(0, this.typed.length - (this.typed.length % 2)));
    this.dim.target = this.typed ? 1 : 0;
    this.stand.target = this.typed ? 0 : 1;
    this.spellBig.target = this.typed.length < 2 ? 1 : 0;
    this.spellSmall.target = this.typed.length === 2 || this.typed.length === 3 ? 1 : 0;
    const r = this.uniforms.uRegion!.value as THREE.Vector4;
    if (this.typed) r.set(region.x, region.y, region.x + region.w, region.y + region.h);
    this.aimX = whole.x + whole.w / 2;
    this.aimY = region.y + region.h / 2;
    this.steer();
  }

  private goal(): number {
    return Math.exp(this.height.target) * mix(1, STAND, this.stand.target);
  }

  private steer(): void {
    const free = this.free();
    this.height.target = Math.log(viewHeightFor(this.typed, this.aspect, free));
    if (this.calm) return this.settle();
    const goal = this.goal();
    const back = goal > this.view * 1.5;
    const plan = (off: Spring, at: number, rate: number, aim: number): number => {
      const slope = back ? (at - aim) / (this.view - goal) : 0;
      off.value = (at - aim - slope * (this.view - goal)) / this.view;
      off.velocity = (rate - (slope + off.value) * this.viewRate) / this.view;
      return slope;
    };
    this.slopeX = plan(this.offX, this.atX, this.rateX, this.aimX);
    this.slopeY = plan(this.offY, this.atY, this.rateY, this.aimY);
  }

  private settle(): void {
    this.height.snap();
    this.stand.snap();
    this.offX.snap(0);
    this.offY.snap(0);
    this.slopeX = this.slopeY = 0;
    this.atX = this.aimX;
    this.atY = this.aimY;
    this.view = this.goal();
    this.viewRate = this.rateX = this.rateY = 0;
  }

  private place(number: string): void {
    this.placed = number;
    const [column, row] = cellOf(number);
    const r = regionOf(number);
    const x = r.x + r.w / 2 - WALL.w / 2;
    const y = WALL.h / 2 - (r.y + r.h / 2);
    (this.uniforms.uHole!.value as Int32Array).set([column, row]);
    this.box?.group.position.set(x, y, 0);
    this.lamp.target.position.set(x, y, 0);
    this.lamp.position.copy(this.lamp.target.position).addScaledVector(SUN, REACH);
    this.lamp.target.updateMatrixWorld();
    this.lamp.shadow.camera.near = REACH - 6;
    this.lamp.shadow.camera.far = REACH + 5;
  }

  private wake(): void {
    cancelAnimationFrame(this.frame);
    this.last = performance.now();
    const loop = (now: number) => {
      this.frame = requestAnimationFrame(loop);
      const real = Math.max(0, (now - this.last) / 1000);
      this.last = now;
      this.draw(Math.min(real, 1 / 24));
      this.adapt(real);
    };
    this.frame = requestAnimationFrame(loop);
  }

  private adapt(real: number): void {
    if (real > 0.25) return;
    this.slow = this.slow * 0.94 + (real > 1 / 50 ? 1 : 0) * 0.06;
    if (this.slow > 0.45 && this.scale > 0.55) {
      this.scale = Math.max(0.55, this.scale * 0.86);
      this.slow = 0;
      this.resize();
    }
  }

  private resize(): void {
    const w = this.canvas.clientWidth || innerWidth;
    const h = this.canvas.clientHeight || innerHeight;
    this.aspect = w / h;
    this.wide = w;
    this.tall = h;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2) * this.scale);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = this.aspect;
    this.steer();
  }

  private draw(dt: number): void {
    const u = this.uniforms;
    this.clock += dt;
    this.yaw.step(dt);
    this.pitch.step(dt);

    const near =
      this.typed.length === 6 &&
      Math.abs(this.height.value - this.height.target) < 0.05 &&
      Math.hypot(this.atX - this.aimX, this.atY - this.aimY) < 0.02 * this.view;
    if (near && this.wantOpen && !this.arrived) {
      this.arrived = true;
      this.place(this.typed);
      this.onArrive?.();
    }
    const before = this.open;
    this.open = this.calm
      ? this.arrived && this.wantOpen
        ? 1
        : 0
      : clamp(this.open + (this.arrived && this.wantOpen ? dt / 2.15 : -dt / 0.95));
    if (near && this.trying && !this.wantOpen && this.open === 0 && this.placed !== this.typed)
      this.place(this.typed);
    const pulled = this.pull;
    if (this.open === 0) {
      this.pull = 1;
      this.next = null;
    } else if (this.next !== null) {
      this.pull = clamp(this.pull - dt / 0.4);
      if (this.pull === 0) {
        this.box?.fill(this.next);
        this.next = null;
      }
    } else this.pull = clamp(this.pull + dt / 0.65);
    if (this.box) {
      this.box.group.visible = this.open > 0;
      const moved = this.open !== before || this.pull !== pulled;
      if (moved || this.open > 0.999) this.box.pose(this.open, this.pull);
      if (moved) this.renderer.shadowMap.needsUpdate = true;
    }
    const o = part(this.open, 0.36, 1);
    const day = this.day.step(dt);
    u.uDay!.value = day;
    this.lamp.intensity = 9.5 * day;
    this.scene.environmentIntensity = 0.14 + 0.34 * day;
    u.uHoleOn!.value = this.open > 0 ? 1 : 0;
    const jiggle =
      this.trying && this.placed === this.typed && !this.calm
        ? Math.max(0, Math.sin(this.clock * 8)) * 0.1
        : 0;
    u.uKey!.value = this.open > 0 ? part(this.open, 0, 0.24) : jiggle;
    u.uGlow!.value = this.glow.step(dt);
    this.glow.target = this.typed.length === 6 ? 1 : 0;
    u.uLight!.value = mix(1, 0.94, o);
    u.uAround!.value = mix(0.34, 0.52, o);

    const go = !this.wantOpen && this.open > 0.55 ? 0 : dt;
    const h = Math.exp(this.height.step(go));
    const s = this.stand.step(go);
    const lean = s;
    const right = this.right.step(dt);
    const bottom = this.bottom.step(dt);
    const openHeight = Math.max(
      2.95 / clamp(1 - bottom / this.tall, 0.3),
      2.7 / (this.aspect * clamp(1 - right / this.wide, 0.3)),
    );
    const view = Math.exp(mix(Math.log(h * mix(1, STAND, s)), Math.log(openHeight), o));
    const past = view - this.goal();
    const x = this.aimX + this.slopeX * past + this.offX.step(go) * view;
    const y = this.aimY + this.slopeY * past + this.offY.step(go) * view;
    const sway = this.calm ? 0 : 1;
    const bankX = clamp(this.offX.velocity * 0.1, -0.12, 0.12);
    const bankY = clamp(this.offY.velocity * 0.08, -0.1, 0.1);
    const yaw = mix(
      lean * -0.52 + this.yaw.value + Math.sin(this.clock * 0.23) * 0.014 * sway + bankX,
      -0.3 + this.yaw.value * 0.8,
      o,
    );
    const pitch = mix(
      s * -0.13 + this.pitch.value + Math.cos(this.clock * 0.19) * 0.012 * sway - bankY,
      0.66 + this.pitch.value * 0.6,
      o,
    );
    const dist = view / (2 * HALF);
    const tx = x - WALL.w / 2 + 0.02 * o - lean * view * 0.258;
    const ty = WALL.h / 2 - y - 0.06 * o;
    const tz = 0.82 * o;
    this.camera.position.set(
      tx + Math.sin(yaw) * Math.cos(pitch) * dist,
      ty + Math.sin(pitch) * dist,
      tz + Math.cos(yaw) * Math.cos(pitch) * dist,
    );
    this.camera.near = dist * 0.04;
    this.camera.far = dist * 9 + 4;
    this.camera.up.set(Math.sin(lean * 0.035), Math.cos(lean * 0.035), 0);
    this.camera.lookAt(tx, ty, tz);
    this.camera.setViewOffset(
      this.wide,
      this.tall,
      (right / 2) * (1 - s),
      (bottom / 2) * (1 - s),
      this.wide,
      this.tall,
    );

    (u.uCam!.value as THREE.Vector3).copy(this.camera.position);
    (u.uFocus!.value as THREE.Vector2).set(x, y);
    (u.uVel!.value as THREE.Vector2).set(x - this.atX, y - this.atY);
    u.uZoomVel!.value = Math.log(view / this.view);
    if (dt > 0) {
      this.rateX = (x - this.atX) / dt;
      this.rateY = (y - this.atY) / dt;
      this.viewRate = (view - this.view) / dt;
    }
    this.atX = x;
    this.atY = y;
    this.view = view;
    const [bx, by] = this.placed
      ? [this.box!.group.position.x, this.box!.group.position.y]
      : [tx, ty];
    (u.uBeam!.value as THREE.Vector4).set(
      mix(tx, bx, o),
      mix(ty, by, o),
      0,
      SLAT * mix(view / 3.2, 1, o),
    );
    u.uDim!.value = this.dim.step(dt);
    (u.uSpell!.value as THREE.Vector2).set(this.spellBig.step(dt), this.spellSmall.step(dt));
    u.uTime!.value = this.clock;

    this.renderer.render(this.scene, this.camera);
  }

  private room(): THREE.Texture {
    const room = new THREE.Scene();
    room.background = new THREE.Color('#38332b');
    const panel = (
      color: string,
      power: number,
      w: number,
      h: number,
      x: number,
      y: number,
      z: number,
    ) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(color).multiplyScalar(power),
          side: THREE.DoubleSide,
        }),
      );
      m.position.set(x, y, z);
      m.lookAt(0, 0, 0);
      room.add(m);
    };
    panel('#ffeccb', 9, 7, 1.1, 0, 5, 3);
    panel('#ffeccb', 6, 7, 0.8, 0, 5.4, -1.5);
    panel('#ffe9c2', 1.25, 8, 2.4, 0, 4.4, -5);
    panel('#dbe9ff', 4.5, 1.8, 6, -6, 1.5, 2);
    panel('#ffd9a0', 2.2, 1.4, 5, 6, 0.6, 2);
    panel('#d8bb84', 1.5, 14, 9, 0, 0, -7);
    panel('#8d7a58', 1.0, 12, 12, 0, -5, 0);
    panel('#fff3dc', 3.2, 1.2, 5, 4.6, 1.2, -4);
    const maker = new THREE.PMREMGenerator(this.renderer);
    const map = maker.fromScene(room, 0.03).texture;
    maker.dispose();
    room.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    });
    return map;
  }
}
