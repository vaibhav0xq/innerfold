import * as THREE from 'three';
import { cellOf, regionOf, WALL } from '../scene/layout';
import { clamp, mix, part } from '../scene/motion';
import { doorFragment, doorVertex, wallFragment, wallVertex } from '../scene/shaders';
import { digitTexture, noiseTexture, prints } from '../scene/textures';
import { Gobo } from './gobo';
import { Screen } from './screen';
import {
  PHONE,
  TRAY,
  bake,
  change,
  crushed,
  envelope,
  fortune,
  key,
  loot,
  makeMaterials,
  phone,
  plate,
  printed,
  ring,
  sheet,
  tag,
  tray,
} from './models/things';

export type Window = 'story' | 'night' | 'end';
/** What happens on the first screen. `gone`: the robber has left. */
export type Act = 'calm' | 'ask' | 'real' | 'fake' | 'empty' | 'gone';
const BOX = { real: 0, fake: 1, empty: 2 } as const;
export const SCREENS: Record<Window, number> = { story: 11.4, night: 7.2, end: 1.7 };

const TAN = 0.21256;
const S = 0.72;
const BEAM = 6;
const REACH = 26;
const DEG = Math.PI / 180;
const MORNING = new THREE.Vector3(-0.9, 1.05, -0.75).normalize();
const NOON = new THREE.Vector3(-0.36, 0.78, 0.52).normalize();
const PINS = ['258013', '111111', '640275'] as const;
const FACES = { real: 0, ask: 1, fake: 8, count: 9 };

interface Pose {
  at: THREE.Vector3;
  far: number;
  el: number;
  az: number;
  x: number;
  y: number;
}
type Key = [p: number, pose: Pose];

const centre = (pin: string) => {
  const r = regionOf(pin);
  return new THREE.Vector3(r.x + r.w / 2 - WALL.w / 2, WALL.h / 2 - r.y - r.h / 2, 0);
};
const SITES = PINS.map(centre) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
const HOME = SITES[0];
const FLOOR = HOME.y - 0.42;
const DESK = new THREE.Vector3(HOME.x - 1.98 * S, FLOOR, 9);
const onDesk = (x: number, y: number, z: number) =>
  new THREE.Vector3(x, y, z).multiplyScalar(S).add(DESK);
const WHOLE = (0.3 * WALL.h) / TAN;

export class Journey {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(24, 1, 0.1, 6000);
  private readonly sun = new THREE.SpotLight('#ffe6c4', 0, 0, Math.atan(BEAM / REACH), 0.04, 0);
  private readonly alarm = new THREE.PointLight('#ff2a14', 0, 0, 1.4);
  private readonly uniforms: Record<string, THREE.IUniform>;
  private gobo!: Gobo;
  private readonly desk = new THREE.Group();
  private readonly hinge = new THREE.Group();
  private hole!: THREE.Mesh;
  private trays: THREE.Group[] = [];
  private mine!: THREE.Group;
  private friend!: THREE.Group;
  private faces!: THREE.Texture;
  private items: THREE.Group[] = [];
  private spread: THREE.Object3D[] = [];
  private swing: THREE.Object3D[] = [];
  private dust!: THREE.Points;
  private readonly keys: Record<Window, Key[]> = { story: [], night: [], end: [] };

  private place: Window = 'story';
  private want = 0;
  private at = 0;
  private born = -1;
  private last = 0;
  private frame = 0;
  private resting = true;
  private wide = 1;
  private tall = 1;
  private upright = false;
  private scale = 1;
  private slow = 0;
  private act: Act = 'calm';
  private result: keyof typeof BOX = 'real';
  private typed = '';
  private pressed: string | null = null;
  private screen!: Screen;
  private plate!: THREE.Mesh;
  private loot!: THREE.Group;
  /** Robber present, arm on the money instead of the phone, phone raised, money taken. */
  private who = 0;
  private grab = 0;
  private hold = 0;
  private taken = 0;
  /** Box on the table, box that replaces it and how far that is. */
  private box = 0;
  private next = 0;
  private move = 0;
  private readonly ray = new THREE.Raycaster();
  private readonly mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  private readonly was = { x: 0, y: 0, view: 1 };
  private readonly off: (() => void)[] = [];

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.86;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setClearColor('#05060a');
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
      uAcross: { value: new THREE.Vector3(0, 1, 0).addScaledVector(NOON, -NOON.y).normalize() },
      uRegion: { value: new THREE.Vector4(0, 0, WALL.w, WALL.h) },
      uDim: { value: 0 },
      uHole: { value: new Int32Array([-1, -1]) },
      uHoleOn: { value: 0 },
      uGlow: { value: 0 },
      uAround: { value: 1 },
      uSpell: { value: new THREE.Vector2(0, 0) },
      uRed: { value: new THREE.Vector4(0, 0, 0, 0) },
    };
  }

  async start(told: (share: number) => void = () => {}): Promise<void> {
    const breath = () => new Promise<void>((r) => setTimeout(r));
    const load = async (url: string) => {
      const t = await new THREE.TextureLoader().loadAsync(url);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      return t;
    };
    const [paper, faces, red, finger, empty, digits] = await Promise.all([
      prints(),
      load('/table/faces.webp'),
      load('/table/red.webp'),
      load('/table/finger.webp'),
      load('/table/empty.webp'),
      digitTexture(),
    ]);
    await Promise.all(
      [500, 600, 700].flatMap((w) =>
        ['normal', 'condensed', 'semi-condensed'].map((s) =>
          document.fonts.load(`${w} ${s} 40px "Special Gothic Variable"`, 'Innerfold 0123'),
        ),
      ),
    );
    told(0.3);
    this.uniforms.uDigits!.value = digits;
    this.uniforms.uNoise!.value = noiseTexture();
    this.gobo = new Gobo();
    this.scene.environment = this.room();
    await breath();

    const { scene } = this;
    const wall = new THREE.Mesh(
      new THREE.PlaneGeometry(WALL.w, WALL.h),
      new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: wallVertex,
        fragmentShader: wallFragment,
        uniforms: this.uniforms,
      }),
    );
    wall.frustumCulled = false;
    scene.add(wall);

    const m = makeMaterials(
      { enamel: '#1b2b66', felt: '#142a86', sheen: '#5f7fe0', table: '#cfccc6' },
      paper,
    );
    m.table.map!.repeat.set(9, 9);
    m.table.normalMap!.repeat.set(9, 9);
    told(0.45);
    await breath();
    const top = new THREE.Mesh(new THREE.BoxGeometry(40, 0.3, 30), m.table);
    top.position.set(DESK.x, FLOOR - 0.15, 16.9);
    top.receiveShadow = true;
    this.desk.add(top);
    scene.add(this.desk);

    this.trays = PINS.map((pin, i) => {
      const g = new THREE.Group();
      g.add(tray(m, pin));
      if (i === 0) g.add(fortune(m));
      if (i === 1) g.add(change(m));
      const whole = bake(g);
      whole.scale.setScalar(S);
      if (i === 2) whole.add((this.plate = plate()));
      whole.add(this.contact(TRAY.w * 1.5, TRAY.d * 1.4, 0.8));
      scene.add(whole);
      return whole;
    });
    (this.plate.userData.write as (n: string) => void)(PINS[2]);
    this.loot = bake(loot(m));
    this.loot.scale.setScalar(S);
    scene.add(this.loot);
    told(0.65);
    await breath();

    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 1),
      new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: doorVertex,
        fragmentShader: doorFragment,
        uniforms: this.uniforms,
      }),
    );
    face.position.set(0.815, 0, 0.0012);
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(1.63, 0.93, 0.07),
      new THREE.MeshStandardMaterial({
        color: new THREE.Color().setRGB(0.6, 0.42, 0.2),
        metalness: 1,
        roughness: 0.34,
      }),
    );
    slab.position.set(0.815, 0, -0.0365);
    slab.castShadow = true;
    const lock = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.62, 0.06),
      new THREE.MeshStandardMaterial({ color: '#2a2118', metalness: 0.75, roughness: 0.5 }),
    );
    lock.position.set(1.3, 0, -0.1);
    this.hinge.add(face, slab, lock);
    this.hole = new THREE.Mesh(
      new THREE.BoxGeometry(1.63, 0.93, 2.3),
      new THREE.MeshStandardMaterial({
        color: '#1c150d',
        metalness: 0.5,
        roughness: 0.6,
        side: THREE.BackSide,
      }),
    );
    scene.add(this.hinge, this.hole);

    this.faces = faces;
    faces.repeat.set(1 / FACES.count, 1);
    this.screen = new Screen(
      faces.image as HTMLImageElement,
      empty.image as HTMLImageElement,
      FACES,
    );
    this.mine = this.device(faces);
    this.mine.add(this.contact(PHONE.w * 1.5, PHONE.h * 1.25, 0.6));
    this.friend = this.device(red);
    scene.add(this.mine, this.friend);
    this.thingsToShow(m, finger);
    told(0.8);
    await breath();

    this.sun.castShadow = true;
    const fine =
      this.canvas.clientWidth * Math.min(devicePixelRatio, 2) > 1500 &&
      this.renderer.capabilities.maxTextureSize >= 8192;
    this.sun.shadow.mapSize.setScalar(fine ? 4096 : 2048);
    this.sun.shadow.radius = fine ? 2 : 3;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.012;
    this.sun.shadow.camera.near = REACH - 14;
    this.sun.shadow.camera.far = REACH + 14;
    this.sun.map = this.gobo.texture;
    scene.add(this.sun, this.sun.target, this.alarm);
    this.dust = this.motes();
    scene.add(this.dust);

    this.resize();
    await this.renderer.compileAsync(scene, this.camera);
    told(0.92);
    const asked = this.want;
    for (const [w, p] of [
      ['story', 0],
      ['story', 2],
      ['story', 4],
      ['story', 6.4],
      ['story', 7.9],
      ['story', 10.8],
      ['night', 0.6],
      ['night', 2.4],
      ['night', 3.6],
      ['night', 4.8],
      ['night', 6],
      ['end', 1],
    ] as const) {
      this.place = w;
      this.at = this.want = p;
      this.draw(0.016);
      await breath();
    }
    this.place = 'story';
    this.at = this.want = asked;
    const listen = <K extends keyof WindowEventMap>(
      name: K,
      fn: (e: WindowEventMap[K]) => void,
    ) => {
      window.addEventListener(name, fn, { passive: true });
      this.off.push(() => window.removeEventListener(name, fn));
    };
    listen('resize', () => this.resize());
    listen('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      this.mouse.tx = e.clientX / innerWidth - 0.5;
      this.mouse.ty = e.clientY / innerHeight - 0.5;
    });
    told(1);
  }

  go(place: Window, p: number): void {
    this.want = p;
    if (place !== this.place) {
      this.place = place;
      this.at = p;
      this.was.view = 0;
    }
  }

  /** Directs the first screen. */
  direct(act: Act, typed: string, pressed: string | null): void {
    if (act in BOX) {
      this.result = act as keyof typeof BOX;
      if (act === 'empty') (this.plate.userData.write as (n: string) => void)(typed);
    } else if (act !== 'gone') this.result = 'real';
    this.act = act;
    this.typed = typed;
    this.pressed = pressed;
  }

  /** The key of the phone under the pointer. */
  keyAt(x: number, y: number): string | null {
    if (this.act !== 'ask' || this.hold < 0.5 || this.at > 0.3) return null;
    const r = this.canvas.getBoundingClientRect();
    this.ray.setFromCamera(
      new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2),
      this.camera,
    );
    const hit = this.ray.intersectObject(this.mine.userData.screen as THREE.Mesh)[0];
    return hit?.uv ? Screen.keyAt(hit.uv.x, hit.uv.y) : null;
  }

  open(): void {
    this.born = performance.now();
  }

  rest(on: boolean): void {
    if (on === this.resting) return;
    this.resting = on;
    cancelAnimationFrame(this.frame);
    if (on) return;
    this.last = performance.now();
    const loop = (now: number) => {
      this.frame = requestAnimationFrame(loop);
      const real = Math.max(0, (now - this.last) / 1000);
      this.last = now;
      this.draw(Math.min(real, 1 / 20));
      this.adapt(real);
    };
    this.frame = requestAnimationFrame(loop);
  }

  stats() {
    return {
      place: this.place,
      at: this.at,
      resting: this.resting,
      scale: this.scale,
      calls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
    };
  }

  dispose(): void {
    this.rest(true);
    for (const fn of this.off) fn();
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  private adapt(real: number): void {
    if (real > 0.25) return;
    this.slow = this.slow * 0.95 + (real > 1 / 48 ? 0.05 : 0);
    if (this.slow > 0.45 && this.scale > 0.5) {
      this.scale *= 0.85;
      this.slow = 0;
      this.resize();
    }
  }

  private resize(): void {
    this.wide = this.canvas.clientWidth || innerWidth;
    this.tall = this.canvas.clientHeight || innerHeight;
    this.upright = this.wide < 900 || this.wide / this.tall < 1.15;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2) * this.scale);
    this.renderer.setSize(this.wide, this.tall, false);
    this.plan();
  }

  private plan(): void {
    const u = this.upright;
    const share = this.wide / this.tall;
    const pose = (
      at: THREE.Vector3,
      far: number,
      el: number,
      az: number,
      x = u ? 0.5 : 0.66,
      y = u ? 0.66 : 0.5,
    ): Pose => ({ at, far: u ? far * Math.max(1, 0.92 / share) : far, el: el * DEG, az, x, y });
    const wide = 1 - 0.8 / share;
    const hero: Pose = u
      ? {
          at: onDesk(0.62, 0.3, 0.1),
          far: 9 * S * Math.max(0.9 / share, 1.6),
          el: 57 * DEG,
          az: 0,
          x: 0.5,
          y: 1 - Math.min(0.5, 0.5 / Math.max(0.9 / share, 1.6)) + 0.035,
        }
      : { at: onDesk(-0.12, 0.3, 0.12), far: 9 * S, el: 56 * DEG, az: 0, x: wide, y: 0.5 };
    const dock = (z: number, y = 0.1) => new THREE.Vector3(HOME.x, HOME.y + y, z);
    const whole = (side: number): Pose => ({
      at: new THREE.Vector3(-0.2 * WHOLE * 2 * TAN * side, 0, 0),
      far: WHOLE,
      el: -7 * DEG,
      az: -0.5 * side,
      x: 0.5,
      y: 0.5,
    });
    const near = (i: 1 | 2, far: number, el: number, az: number) =>
      pose(SITES[i].clone().add(new THREE.Vector3(0, -0.02, 0.8)), far, el, az);
    this.keys.story = [
      [0, hero],
      [1.15, { ...hero, far: hero.far * 0.93, el: hero.el - 5 * DEG, az: -0.1 }],
      [1.95, pose(onDesk(0.02, 1.62, 1.1), 6.1 * S, 20, 0.16)],
      [2.95, pose(onDesk(0.02, 1.62, 1.1), 5.5 * S, 15, -0.1)],
      [3.45, pose(onDesk(1.98, 0.5, 0.2), 6.4 * S, 38, -0.5)],
      [4.2, pose(dock(3.4), 6.6, 27, 0.42)],
      [4.85, pose(dock(0.4, 0.02), 7, 13, 0.2)],
      [5.25, pose(dock(0, 0), 8, 3, 0.02)],
      [6.35, whole(1)],
      [6.75, whole(1)],
      [7.75, near(1, 6.4, 44, -0.3)],
      [8.6, near(1, 5.9, 49, -0.16)],
      [
        9.35,
        {
          at: SITES[1].clone().lerp(SITES[2], 0.5),
          far: (SITES[1].distanceTo(SITES[2]) * 1.3) / TAN / Math.max(1, share) / 2,
          el: 4 * DEG,
          az: 0.25,
          x: 0.5,
          y: 0.5,
        },
      ],
      [10.2, near(2, 6.8, 33, 0.3)],
      [SCREENS.story, near(2, 6.3, 38, 0.18)],
    ];
    const hall = (x: number, far: number, az: number, el = 3) =>
      pose(new THREE.Vector3(HOME.x + x, HOME.y, 10), far, el, az);
    this.keys.night = [
      [0, hall(0, 9.4, -0.4)],
      [1.4, hall(0, 4.7, -0.1)],
      [2.65, hall(6, 6, 0.16, 8)],
      [3.85, hall(12, 6, -0.12, 4)],
      [5.05, hall(18, 6, 0.14, 8)],
      [6.25, hall(24, 5.6, -0.08, 4)],
      [SCREENS.night, hall(24.6, 5.2, 0.04, 6)],
    ];
    this.keys.end = [
      [0, pose(dock(0, 0), 8, 2, 0.1, 0.5, 0.5)],
      [1.1, { ...whole(-1), at: new THREE.Vector3(0.2 * WHOLE * 2 * TAN, 0, 0), az: 0.5 }],
      [SCREENS.end, { ...whole(-1), az: 0.42 }],
    ];
  }

  private look(keys: Key[], p: number): Pose {
    let i = 0;
    while (i < keys.length - 2 && p > keys[i + 1]![0]) i++;
    const [pa, a] = keys[i]!;
    const [pb, b] = keys[i + 1]!;
    const t = part(p, pa, pb);
    const far = Math.exp(mix(Math.log(a.far), Math.log(b.far), t));
    const ratio = Math.max(a.far / b.far, b.far / a.far);
    const w = ratio > 3 ? (far - a.far) / (b.far - a.far) : t;
    return {
      at: a.at.clone().lerp(b.at, w),
      far,
      el: mix(a.el, b.el, t),
      az: mix(a.az, b.az, t),
      x: mix(a.x, b.x, t),
      y: mix(a.y, b.y, t),
    };
  }

  private robber(come: number, grab: number) {
    const u = this.upright;
    const away = (1 - come) * -6.4;
    const reach = part(come, 0.55, 1);
    const step = Math.sin(come * 11) * (1 - come) * 0.1;
    const to = (a: number, b: number) => mix(a, b, grab);
    const k = u ? 0.78 : 1;
    return {
      x: (u ? -2.1 : -2.75) + away,
      y: (u ? 1.5 : 1.2) + step,
      size: 6 * k,
      ax: (u ? -1.7 : to(-2.5, -2.2)) + away,
      ay: (u ? 0.7 : to(0.85, 0.62)) + step,
      reach: to(2.15, 2.95) * k * mix(0.8, 1, reach),
      angle: mix(-1.5, to(-0.42, -0.1), reach) + Math.sin(performance.now() / 700) * 0.012,
      solid: come > 0 ? 1 : 0,
      gap: mix(0.46, 0.86, part(come, 0, 0.6)),
      dim: mix(1, 0.84, come),
    };
  }

  private draw(dt: number): void {
    const u = this.uniforms;
    this.at += (this.want - this.at) * (1 - Math.exp(-dt * 7.5));
    if (Math.abs(this.want - this.at) < 0.0004) this.at = this.want;
    for (const k of ['x', 'y'] as const)
      this.mouse[k] +=
        (this.mouse[k === 'x' ? 'tx' : 'ty'] - this.mouse[k]) * (1 - Math.exp(-dt * 3));
    u.uTime!.value += dt;
    const now = u.uTime!.value as number;
    const p = this.at;
    const story = this.place === 'story';
    const night = this.place === 'night';
    const sees = this.look(this.keys[this.place], p);

    // The robbery plays on the first screen. Scrolling on continues with the real account.
    const first = story && p < 0.3;
    const act = first ? this.act : 'calm';
    const result = first ? this.result : 'real';
    const near = (now: number, to: number, seconds: number) =>
      now + Math.sign(to - now) * Math.min(Math.abs(to - now), dt / seconds);
    this.who = near(this.who, act === 'calm' || act === 'gone' ? 0 : 1, act === 'gone' ? 1.7 : 1.5);
    this.grab = near(this.grab, act === 'real' ? 1 : 0, 0.9);
    this.hold = near(this.hold, act === 'ask' ? 1 : 0, 0.8);
    this.taken =
      act === 'gone' && result === 'real'
        ? near(this.taken, 1, 1.5)
        : act === 'gone'
          ? this.taken
          : 0;
    if (this.move === 0 && this.box !== BOX[result]) {
      this.next = BOX[result];
      this.move = 0.0001;
    } else if (this.move > 0) {
      this.move = near(this.move, 1, first ? 1.15 : 0.4);
      if (this.move === 1) {
        this.box = this.next;
        this.move = 0;
      }
    }
    const age = this.born < 0 ? 0 : (performance.now() - this.born) / 1000;
    const arrive = 1 - part(age, 0, 3.4);
    const early = story ? 1 - part(p, 0, 0.8) : 0;
    const far = sees.far * (1 + 0.42 * arrive * early);
    const small = clamp(1 - Math.log10(far / 12) * 0.5);
    const az =
      sees.az + this.mouse.x * -0.14 * small + arrive * early * -0.4 + Math.sin(now * 0.22) * 0.008;
    const el =
      sees.el + this.mouse.y * 0.09 * small + arrive * early * 0.2 + Math.cos(now * 0.19) * 0.006;
    const { at } = sees;
    this.camera.position.set(
      at.x + Math.sin(az) * Math.cos(el) * far,
      at.y + Math.sin(el) * far,
      at.z + Math.cos(az) * Math.cos(el) * far,
    );
    this.camera.fov = (2 * Math.atan(TAN)) / DEG;
    this.camera.aspect = this.wide / this.tall;
    this.camera.near = far * 0.05;
    this.camera.far = far * 8 + 30;
    this.camera.lookAt(at);
    this.camera.setViewOffset(
      this.wide,
      this.tall,
      this.wide * (0.5 - sees.x),
      this.tall * (0.5 - sees.y),
      this.wide,
      this.tall,
    );
    this.camera.updateMatrixWorld();

    const turn = story ? part(p, 3.5, 4.8) : 1;
    const from = MORNING.clone().lerp(NOON, turn).normalize();
    const target = story
      ? DESK.clone()
          .add(new THREE.Vector3(1 * S, 0, 0))
          .lerp(p < 7 ? HOME : p < 9.35 ? SITES[1] : SITES[2], p < 7 ? turn : 1)
      : at;
    this.sun.target.position.copy(target);
    this.sun.position.copy(target).addScaledVector(from, REACH);
    this.sun.target.updateMatrixWorld();
    let day = 1;
    if (night) day = 0.015 + 0.8 * part(p, 1.7, 2.5);
    if (this.place === 'end') day = 1 - part(p, 0.75, 1.5);
    if (story) day = this.born < 0 ? 0.12 : 0.12 + 0.88 * part(age, 0.1, 2.6);
    const come = Math.max(
      part(this.who, 0, 1),
      story && !first ? part(p, 0.3, 1.1) * (1 - part(p, 2.95, 3.5)) : 0,
    );
    const r = this.robber(come, part(this.grab, 0, 1));
    const axes = new THREE.Matrix4().lookAt(
      this.sun.position,
      target,
      new THREE.Vector3(0, 1, 0),
    ).elements;
    // Columns of the inverse of: table right and table away, seen from the sun.
    const [a, b, c, d] = [axes[0]!, -axes[2]!, axes[4]!, -axes[6]!];
    const k = 1 / (a * d - b * c);
    this.gobo.set({
      slat: mix(0.5 * S, 0.4, turn),
      gap: mix(r.gap, 0.52, turn) * clamp(day * 1.15 - 0.1),
      half: BEAM,
      side: turn < 0.02 && !this.upright ? 1.9 * S : mix(1.9 * S, 30, part(turn, 0, 0.5)),
      up: this.upright ? mix(-3.4 * S, -30, part(turn, 0, 0.5)) : -30,
      table: new THREE.Matrix2(d * k, -b * k, -c * k, a * k),
      robber: {
        x: r.x * S,
        y: r.y * S,
        size: r.size * S,
        armX: r.ax * S,
        armY: r.ay * S,
        reach: r.reach * S,
        angle: r.angle,
        solid: r.solid,
      },
    });
    this.gobo.draw(this.renderer);
    this.sun.intensity = 10.5 * clamp(day * 1.3);
    this.scene.environmentIntensity = night
      ? mix(0.03, 0.4, part(p, 1.7, 2.5))
      : (0.1 + 0.42 * day) * r.dim;
    u.uDay!.value = day;

    const site = !story || p < 6.5 ? 0 : p < 9.35 ? 1 : 2;
    const spot = SITES[site]!;
    let pull = 0;
    let gate = 0;
    const box = this.trays[0]!;
    this.trays.forEach((t, i) => {
      t.visible = false;
      t.rotation.y = 0;
      if (i) t.position.copy(SITES[i]!).setY(SITES[i]!.y - 0.42);
    });
    if (story && site === 0) {
      const slide = part(p, 3.5, 4.5);
      gate = 1 - part(p, 4.5, 5.05);
      box.visible = gate > 0;
      box.position.set(
        mix(DESK.x + 1.98 * S, HOME.x, slide),
        FLOOR,
        mix(DESK.z - 0.02, -1.0, slide),
      );
      box.rotation.y = -0.36 * (1 - part(p, 3.4, 3.9));
      const now = this.trays[this.box]!;
      const gone = part(this.move, 0, 0.6);
      const come2 = part(this.move, 0.28, 1);
      for (const t of [now, this.trays[this.next]!]) {
        t.position.copy(box.position);
        t.rotation.y = box.rotation.y;
      }
      if (this.box !== 0) box.visible = false;
      now.visible = gate > 0 && gone < 1;
      if (this.move > 0) {
        // The box slides off the table while the one of the other account takes its place.
        const other = this.trays[this.next]!;
        other.visible = come2 > 0;
        other.position.x += (1 - come2) * 7.4 * S;
        other.position.z += (1 - come2) * 1.3 * S;
        other.rotation.y += (1 - come2) * 0.5;
        now.position.x += gone * 7.4 * S;
        now.position.z -= gone * 1.6 * S;
        now.rotation.y -= gone * 0.55;
      }
    } else if (story) {
      const [a, b, c, d] = site === 1 ? [7.25, 7.95, 8.5, 9.0] : [9.75, 10.45, 98, 99];
      gate = part(p, a, a + 0.42) * (1 - part(p, c + 0.2, d));
      pull = part(p, a + 0.18, b) * (1 - part(p, c, c + 0.32));
      const t = this.trays[site]!;
      t.visible = gate > 0;
      t.position.z = -1.0 + 1.92 * pull;
    }
    for (const t of this.trays)
      (t.children.at(-1) as THREE.Mesh).visible = site === 0 && t.position.z > 2.6;
    const took = part(this.taken, 0, 1);
    this.loot.visible = this.taken > 0 && this.taken < 1;
    this.loot.position.copy(
      onDesk(mix(1.9, -6.5, took), 1.05 + Math.sin(took * Math.PI) * 0.35, mix(0.4, -0.5, took)),
    );
    this.loot.rotation.y = 0.2 + took * 0.9;
    this.hinge.visible = this.hole.visible = gate > 0;
    this.hinge.position.set(spot.x - 0.815, spot.y, 0);
    this.hinge.rotation.y = -gate * 1.86;
    this.hole.position.set(spot.x, spot.y, -1.151);
    const [column, row] = cellOf(PINS[site]!);
    (u.uHole!.value as Int32Array).set([column, row]);
    u.uHoleOn!.value = gate > 0 ? 1 : 0;
    u.uKey!.value = clamp(gate * 5);
    u.uLight!.value = 1;
    this.desk.visible = story && p < 5.7;
    this.desk.position.y = -9 * part(p, 4.95, 5.7);

    const lift = story ? part(p, 1.35, 1.95) * (1 - part(p, 2.95, 3.4)) : 0;
    this.mine.visible = story && p < 5;
    const lie = onDesk(0.02, 0, 0.74);
    const held = onDesk(0.02, 1.62, 1.1);
    this.mine.position.copy(lie).lerp(held, lift);
    const hold = part(this.hold, 0, 1);
    this.mine.position.lerp(
      this.upright ? onDesk(0.62, 2.1, 1.75) : onDesk(0.02, 1.5, 0.95),
      hold * (1 - lift),
    );
    const flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.2, 0));
    const raised = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(30 * DEG + this.mouse.y * 0.12, 0.1 + this.mouse.x * 0.16, 0),
    );
    const facing = new THREE.Quaternion()
      .setFromEuler(new THREE.Euler(Math.PI / 2 - 17 * DEG + this.mouse.y * 0.16, 0, 0))
      .premultiply(
        new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(0, 1, 0),
          mix(0.42, -0.34, part(p, 1.9, 2.95)) + this.mouse.x * 0.24,
        ),
      );
    this.mine.quaternion.copy(flat).slerp(raised, hold).slerp(facing, lift);
    (this.mine.children.at(-1) as THREE.Mesh).visible = lift + hold < 0.04;
    const typed = Math.floor(clamp((p - 1.98) / 0.52) * 6.001);
    const live = first && this.act !== 'calm';
    const glass = (this.mine.userData.screen as THREE.Mesh).material as THREE.MeshBasicMaterial;
    glass.map = live ? this.screen.texture : this.faces;
    if (live)
      this.screen.show(
        this.act === 'ask' ? { lock: this.typed.length, key: this.pressed } : this.result,
      );
    const shown = p < 0.3 ? FACES.real : p < 2.56 ? FACES.ask + (p < 1.98 ? 0 : typed) : FACES.fake;
    this.faces.offset.x = shown / FACES.count;

    const ringing = night ? 1 - part(p, 1.55, 2.1) : 0;
    this.friend.visible = ringing > 0;
    this.friend.position.set(
      HOME.x,
      HOME.y - 0.05 + (1 - ringing) * 4 + Math.sin(now * 1.1) * 0.03,
      10,
    );
    this.friend.rotation.set(Math.PI / 2 - 0.05 + this.mouse.y * 0.2, 0, 0);
    this.friend.quaternion.premultiply(
      new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 1, 0),
        mix(-0.75, 0.05, part(p, 0, 1.4)) + this.mouse.x * 0.3,
      ),
    );
    const lit = night ? part(p, 0.22, 0.34) * ringing * (0.82 + 0.18 * Math.sin(now * 5.2)) : 0;
    ((this.friend.userData.screen as THREE.Mesh).material as THREE.MeshBasicMaterial).color.setRGB(
      0.01 + 2 * lit,
      0.01 + 1.05 * lit,
      0.01 + 1.05 * lit,
    );
    this.alarm.position.set(HOME.x, HOME.y, 8);
    this.alarm.intensity = 26 * lit;
    (u.uRed!.value as THREE.Vector4).set(HOME.x + 0.6, HOME.y, 1.6, 0.62 * lit);
    u.uDim!.value = night ? 1 : 0;
    u.uAround!.value = night ? mix(0.55, 0.2, part(p, 1.6, 2.4)) : 1;
    (u.uRegion!.value as THREE.Vector4).set(-9, -9, night ? -8 : WALL.w, night ? -8 : WALL.h);

    this.items.forEach((g, i) => {
      const from2 = 2.1 + i * 1.2;
      const x = p - from2;
      g.visible = night && x > -0.6 && x < 1.75;
      if (!g.visible) return;
      const enter = 1 - part(x, -0.55, 0.3);
      const exit = i === 3 ? 0 : part(x, 0.95, 1.65);
      g.position.set(
        HOME.x + [6, 12, 18, 24][i]! + (i === 2 ? -0.34 : i === 3 && !this.upright ? 0.22 : 0),
        HOME.y - 3.6 * enter + 4 * exit + Math.sin(now * 0.8 + i) * 0.04,
        10,
      );
      const spin = mix(1.5, -0.18, 1 - enter) - exit * 1.3;
      g.rotation.set(
        -0.12 + this.mouse.y * 0.35 + enter * 0.6,
        spin + (x - 0.5) * -0.35 + this.mouse.x * 0.6,
        0.06 - enter * 0.3,
      );
      g.scale.setScalar(this.upright ? 0.74 : i > 1 ? 0.86 : 1);
      if (i === 1)
        this.spread.forEach((e, k) => {
          const o = part(x, 0.05, 0.7);
          e.position.set((k - 1.5) * 0.2 * o, (1.5 - k) * 0.52 * o, k * 0.12 + 0.02);
          e.rotation.z = (k - 1.5) * -0.05 * o;
        });
      if (i === 2)
        this.swing.forEach((e, k) => {
          e.rotation.z = Math.sin(now * 1.6 + k * 1.1) * 0.05 + (k - 1) * 0.42 * part(x, 0, 0.7);
        });
      if (i === 3) this.swing[3]!.rotation.set(now * 0.25, now * 0.18, 0);
    });

    const view = far * TAN * 2;
    const fx = at.x + WALL.w / 2;
    const fy = WALL.h / 2 - at.y;
    (u.uCam!.value as THREE.Vector3).copy(this.camera.position);
    (u.uFocus!.value as THREE.Vector2).set(fx, fy);
    const jump = this.was.view === 0 || Math.abs(Math.log(view / this.was.view)) > 1;
    (u.uVel!.value as THREE.Vector2).set(jump ? 0 : fx - this.was.x, jump ? 0 : fy - this.was.y);
    u.uZoomVel!.value = jump ? 0 : Math.log(view / this.was.view);
    Object.assign(this.was, { x: fx, y: fy, view });
    (u.uSpell!.value as THREE.Vector2).set(
      part(view, 70, 190),
      part(view, 9, 20) * (1 - part(view, 60, 150)),
    );
    const close = part(1 - clamp(Math.log(view / 3) / 2.5), 0, 1);
    (u.uBeam!.value as THREE.Vector4).set(
      mix(at.x, target.x, close),
      mix(at.y, target.y, close),
      0,
      0.4 * mix(Math.max(1, view / 3.2), 1, close),
    );
    this.dust.position.copy(at);
    this.dust.rotation.y = now * 0.012;
    this.dust.visible = view < 12 && this.place === 'night';
    (this.dust.material as THREE.PointsMaterial).opacity = 0.5 * day;

    this.renderer.render(this.scene, this.camera);
  }

  private device(face: THREE.Texture): THREE.Group {
    const p = phone(null, 0);
    const screen = p.getObjectByName('screen') as THREE.Mesh;
    screen.removeFromParent();
    const body = bake(p);
    const lit = new THREE.Mesh(
      screen.geometry,
      new THREE.MeshBasicMaterial({ map: face, toneMapped: false }),
    );
    lit.position.y = PHONE.d + 0.007;
    lit.rotation.x = -Math.PI / 2;
    const g = new THREE.Group();
    g.add(body, lit);
    g.scale.setScalar(S);
    g.userData.screen = lit;
    return g;
  }

  private contact(w: number, d: number, strength: number): THREE.Mesh {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.filter = 'blur(9px)';
    ctx.fillStyle = `rgba(18, 22, 40, ${strength})`;
    ctx.fillRect(26, 24, 76, 80);
    const o = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      new THREE.MeshBasicMaterial({
        map: new THREE.CanvasTexture(c),
        transparent: true,
        depthWrite: false,
      }),
    );
    o.rotation.x = -Math.PI / 2;
    o.position.y = 0.004;
    return o;
  }

  private thingsToShow(m: ReturnType<typeof makeMaterials>, finger: THREE.Texture): void {
    const upright = (o: THREE.Object3D) => {
      const g = new THREE.Group();
      o.rotation.x = Math.PI / 2;
      g.add(o);
      o.traverse((x) => {
        x.castShadow = x.receiveShadow = true;
      });
      return g;
    };
    const show = (...list: THREE.Object3D[]) => {
      const g = new THREE.Group();
      g.add(...list);
      this.items.push(g);
      this.scene.add(g);
    };
    const ink = '#15161c';
    const letter = sheet(
      1.72,
      2.3,
      (ctx) => {
        printed(ctx, 'Innerfold', 0.16, 0.3, 0.14, { weight: 600, colour: ink });
        ctx.fillStyle = ink;
        ctx.fillRect(0.16, 0.4, 1.4, 0.006);
        printed(ctx, 'To whom it may concern', 0.16, 0.62, 0.075, { weight: 450, colour: ink });
        ['The owner of', 'this account had', 'at least $100,000', 'today.'].forEach((l, i) =>
          printed(ctx, l, 0.155, 0.92 + i * 0.185, 0.18, { weight: 500, width: 80, colour: ink }),
        );
        ['The exact amount is private', 'and was not shared.'].forEach((l, i) =>
          printed(ctx, l, 0.16, 1.68 + i * 0.1, 0.072, { weight: 450, colour: '#55565e' }),
        );
        ctx.translate(1.22, 1.98);
        ctx.rotate(-0.16);
        ctx.strokeStyle = 'rgba(27, 42, 150, 0.9)';
        ctx.lineWidth = 0.018;
        ctx.beginPath();
        ctx.arc(0, 0, 0.21, 0, 7);
        ctx.stroke();
        printed(ctx, 'Confirmed', 0, 0.025, 0.078, {
          weight: 650,
          width: 78,
          colour: 'rgba(27, 42, 150, 0.92)',
          align: 'center',
        });
      },
      { px: 620, folds: 0.03, lift: 0.1, curl: 0.12 },
    );
    show(upright(letter));

    this.spread = ['Nina', 'Omar', 'Lena', 'Theo'].map((n, i) => {
      const e = upright(envelope(n, i + 2, ['#efede6', '#e9e6dd', '#f1efe9', '#ebe9e2'][i]));
      e.scale.setScalar(0.86);
      return e;
    });
    show(...this.spread);

    const hung = (
      [
        ['111 111', [0.05, 0.12, 0.07, 0.14]],
        ['258 013', [0.07, 0.13, 0.05, 0.1]],
        ['404 404', [0.12, 0.06, 0.13, 0.05]],
      ] as const
    ).map(([n, cuts], i) => {
      const flat = new THREE.Group();
      const k = key(m, [...cuts]);
      k.position.set(0.42, 0, 0);
      const t = tag(m, n);
      t.position.set(-0.86, 0, 0.02);
      const r = ring(m, 0.2);
      r.position.x = -0.06;
      flat.add(k, t, r);
      const g = upright(bake(flat));
      g.children[0]!.rotation.z = 0;
      const pivot = new THREE.Group();
      g.rotation.z = Math.PI / 2 - Math.PI / 2;
      g.position.set(0, 0.72 - i * 0.72, i * 0.1);
      pivot.add(g);
      return pivot;
    });
    this.swing = [...hung];
    show(...hung);

    const ball = crushed(0.5, 5);
    ball.castShadow = ball.receiveShadow = true;
    ball.geometry.center();
    ball.position.set(0.78, 0.5, 0.1);
    this.swing.push(ball);
    const p = this.device(finger);
    p.rotation.x = Math.PI / 2;
    p.scale.setScalar(1.05);
    p.position.set(-0.5, -0.1, 0);
    show(p, ball);
  }

  private motes(): THREE.Points {
    const n = 170;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) a[i] = (Math.random() - 0.5) * 7;
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(255,240,214,0.9)');
    g.addColorStop(1, 'rgba(255,240,214,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(a, 3));
    const o = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({
        map: new THREE.CanvasTexture(c),
        size: 0.022,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    o.frustumCulled = false;
    return o;
  }

  private room(): THREE.Texture {
    const room = new THREE.Scene();
    room.background = new THREE.Color('#4a5f8c');
    const panel = (
      color: string,
      power: number,
      w: number,
      h: number,
      x: number,
      y: number,
      z: number,
    ) => {
      const o = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(color).multiplyScalar(power),
          side: THREE.DoubleSide,
        }),
      );
      o.position.set(x, y, z);
      o.lookAt(0, 0, 0);
      room.add(o);
    };
    for (let i = 0; i < 5; i++) panel('#e8f0ff', 7, 5, 0.42, -4, 2.2 + i * 0.75, -3);
    panel('#ffe9c6', 5, 6, 1, 1, 5.4, 2);
    panel('#9db8ee', 2.2, 9, 5, 0, 6, 0);
    panel('#ffd9a0', 1.8, 1.4, 5, 6, 1, 2);
    panel('#fff3dc', 2.6, 1.2, 5, 4.6, 1.4, -4);
    panel('#8d7a58', 0.7, 12, 12, 0, -5, 0);
    panel('#ffdcaa', 2.4, 9, 2.4, 0, 2.2, 7);
    const maker = new THREE.PMREMGenerator(this.renderer);
    const map = maker.fromScene(room, 0.03).texture;
    maker.dispose();
    return map;
  }
}
