import * as THREE from 'three';
import { canvas, clouds, heightOf, normalMap, random, setType, texture } from './kit.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  PHONE,
  blind,
  change,
  crushed,
  envelope,
  fortune,
  glass,
  key,
  makeMaterials,
  phone,
  printed,
  ring,
  sheet,
  tag,
  tray,
} from './things.js';

const palettes = {
  green: { enamel: '#1d4a38', felt: '#0e3a2a', sheen: '#4f9474', table: '#cfc9bd' },
  blue: { enamel: '#1b2b55', felt: '#142a78', sheen: '#5f7fe0', table: '#d3d4d2' },
  red: { enamel: '#3a1512', felt: '#7a1410', sheen: '#d9604a', table: '#d6d3cc' },
  ink: { enamel: '#191a1c', felt: '#1c1d20', sheen: '#74767c', table: '#d2d0ca' },
  plum: { enamel: '#33203f', felt: '#3f1d55', sheen: '#9b6fc0', table: '#cfcac4' },
  orange: { enamel: '#26282b', felt: '#c23d08', sheen: '#ff9a55', table: '#d4d2cd' },
};

export function room({ sky = [0.62, 0.72, 0.9], wall = [0.5, 0.47, 0.43], strength = 1 }) {
  const w = 512;
  const h = 256;
  const data = new Float32Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = 1 - y / h;
      const u = x / w;
      const up = Math.max(0, v - 0.5) * 2;
      const k = 0.35 + 0.65 * up;
      let r = wall[0] * k;
      let g = wall[1] * k;
      let b = wall[2] * k;
      const wx = Math.abs(((u - 0.62 + 1.5) % 1) - 0.5) < 0.11;
      if (wx && v > 0.6 && v < 0.93) {
        const slat = Math.sin(v * 260) > -0.35 ? 1 : 0.15;
        r = sky[0] * 5 * slat;
        g = sky[1] * 5 * slat;
        b = sky[2] * 5 * slat;
      }
      const wx2 = Math.abs(((u - 0.12 + 1.5) % 1) - 0.5) < 0.2;
      if (wx2 && v > 0.7) {
        r += 0.7;
        g += 0.68;
        b += 0.64;
      }
      const i = (y * w + x) * 4;
      data[i] = r * strength;
      data[i + 1] = g * strength;
      data[i + 2] = b * strength;
      data[i + 3] = 1;
    }
  }
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.FloatType);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.LinearSRGBColorSpace;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = THREE.RepeatWrapping;
  t.flipY = true;
  t.needsUpdate = true;
  return t;
}

export function sun(scene, { from, at = [0, 0, 0], power = 9, color = '#ffe2b8', size = 0.35 }) {
  const dir = new THREE.Vector3(...from).normalize();
  const far = 70;
  const light = new THREE.SpotLight(color, power * far * far, 0, 0.2, 0, 2);
  light.position
    .copy(dir)
    .multiplyScalar(far)
    .add(new THREE.Vector3(...at));
  light.target.position.set(...at);
  light.radius = size;
  scene.add(light, light.target);
  return dir;
}

export function blindAt(scene, dir, { distance = 3.2, at = [0, 0, 0], roll = 0, ...rest }) {
  const b = blind(rest);
  const holder = new THREE.Group();
  holder.add(b);
  holder.position
    .copy(dir)
    .multiplyScalar(distance)
    .add(new THREE.Vector3(...at));
  holder.lookAt(
    dir
      .clone()
      .multiplyScalar(70)
      .add(new THREE.Vector3(...at)),
  );
  b.rotation.z = roll;
  scene.add(holder);
  return holder;
}

export function draftScreen(amount, rows) {
  const [c, ctx] = canvas(828, 1760);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 828, 1760);
  ctx.fillStyle = '#111';
  setType(ctx, 40, { weight: 600 });
  ctx.fillText('9:41', 74, 84);
  setType(ctx, 36, { weight: 500 });
  ctx.fillStyle = '#6b6a66';
  ctx.fillText('Balance', 56, 270);
  ctx.fillStyle = '#111';
  setType(ctx, 178, { weight: 500, spacing: -5 });
  ctx.fillText(amount, 46, 430);
  setType(ctx, 40, { weight: 500 });
  ctx.fillStyle = '#111';
  ctx.fillRect(56, 520, 716, 118);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.fillText('Send', 414, 594);
  ctx.textAlign = 'left';
  let y = 780;
  for (const [a, b, d] of rows) {
    ctx.fillStyle = '#111';
    setType(ctx, 42, { weight: 500 });
    ctx.fillText(a, 56, y);
    ctx.textAlign = 'right';
    ctx.fillText(b, 772, y);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#7c7a74';
    setType(ctx, 32, { weight: 400 });
    ctx.fillText(d, 56, y + 48);
    ctx.fillStyle = '#e6e4df';
    ctx.fillRect(56, y + 90, 716, 2);
    y += 166;
  }
  return texture(c);
}

const real = () =>
  draftScreen('$184,300', [
    ['Nina', '+$2,500', 'Yesterday'],
    ['Laptop', '-$940', '17 Dec'],
    ['From your wallet', '+$50,000', '12 Dec'],
    ['Studio Nine', '+$14,000', '9 Dec'],
    ['Rent', '-$1,200', '1 Dec'],
  ]);
const fake = () =>
  draftScreen('$48', [
    ['Lunch', '-$8', '21 Dec'],
    ['Coffee', '-$4', '15 Dec'],
    ['Paid', '-$50,000', '12 Dec'],
    ['From your wallet', '+$60', '28 Nov'],
  ]);

const SUN = { from: [-0.9, 1.05, -0.75], roll: 0.1 };

const LAYERS = {
  all: { sky: 1, sun: 1, blind: 1, screen: 1 },
  fill: { sky: 1 },
  sun: { sun: 1 },
  glow: { screen: 1 },
  height: {},
};

const VIEWS = {
  plain: {
    fov: 24,
    far: 9,
    el: 56,
    at: [-0.12, 0.3, 0.12],
    phone: [0.02, 0.74, 0.2],
    box: [1.98, -0.02, -0.36],
    frame: [-1.6, 1.6, -1, 1],
  },
  wide: {
    fov: 24,
    far: 9,
    el: 56,
    at: [-0.12, 0.3, 0.12],
    phone: [0.02, 0.74, 0.2],
    box: [1.98, -0.02, -0.36],
    frame: [-3.2, 1.6, -1, 1],
  },
  tall: {
    fov: 24,
    far: 9,
    el: 57,
    at: [0.62, 0.3, 0.1],
    phone: [-0.24, 0.72, 0.18],
    box: [1.5, 0.05, -0.34],
    frame: [-1.5, 1.5, -1, 2.9],
  },
};

const load = (url) =>
  new Promise((done) =>
    new THREE.TextureLoader().load(
      url,
      (t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        done(t);
      },
      undefined,
      () => done(null),
    ),
  );

function atTheTable(
  { scene, camera, get, W, H },
  {
    el = 58,
    far = 8,
    fov = 24,
    at = [0, 0, 0],
    yaw = 0,
    tilt = 0.3,
    roll = 0.1,
    shift = 1,
    sunny = 14,
    sky = 0.42,
    from = SUN.from,
    warm = 'ffe2b8',
    table,
    bokeh = 0,
    focus,
  },
) {
  const base = palettes.blue;
  const m = makeMaterials({ ...base, table: table ?? base.table });
  const top = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), m.table);
  top.rotation.x = -Math.PI / 2;
  scene.add(top);
  const dir = sun(scene, { from, power: get('sun', sunny), color: `#${get('warm', warm)}` });
  if (get('blind', tilt === null ? 0 : 1))
    blindAt(scene, dir, {
      distance: get('bd', 8),
      width: 18,
      count: 40,
      roll: get('roll', roll),
      tilt: get('tilt', tilt),
      at: [get('shift', shift), 0, 0],
    });
  scene.environment = room({ strength: get('sky', sky), wall: [0.36, 0.43, 0.56] });
  scene.background = new THREE.Color('#000');
  const e = get('el', el) * (Math.PI / 180);
  const d = get('far', far);
  const y = get('yaw', yaw);
  const c = new THREE.Vector3(get('cx', at[0]), at[1], get('cz', at[2]));
  camera.fov = get('fov', fov);
  camera.aspect = W / H;
  camera.position.set(
    c.x + Math.sin(y) * Math.cos(e) * d,
    c.y + Math.sin(e) * d,
    c.z + Math.cos(y) * Math.cos(e) * d,
  );
  camera.lookAt(c);
  camera.focusDistance = focus ?? d;
  camera.bokehSize = get('bokeh', bokeh);
  camera.updateProjectionMatrix();
  return m;
}
const put = (scene, o, x, z, turn = 0, y = 0) => {
  const g = new THREE.Group();
  g.add(o);
  g.position.set(x, y, z);
  g.rotation.y = turn;
  scene.add(g);
  return g;
};

export const scenes = {
  hero({ scene, camera, get, W, H }) {
    const base = palettes[get('palette', 'blue')];
    const hex = (k) => (get(k, '') ? `#${get(k, '')}` : base[k]);
    const m = makeMaterials({
      ...base,
      table: hex('table'),
      felt: hex('felt'),
      enamel: hex('enamel'),
    });
    const layer = get('layer', 'all');
    const on = LAYERS[layer];
    const view = VIEWS[get('view', 'plain')];
    const rich = get('rich', 1);
    const table = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), m.table);
    table.rotation.x = -Math.PI / 2;
    scene.add(table);
    const set = new THREE.Group();
    set.add(tray(m, rich ? '258013' : '111111'), rich ? fortune(m) : change(m));
    set.position.set(get('bx', view.box[0]), 0, get('bz', view.box[1]));
    set.rotation.y = get('turn', view.box[2]);
    scene.add(set);
    const p = phone(
      on.screen && layer === 'all' ? (rich ? real() : fake()) : null,
      on.screen ? get('glow', layer === 'glow' ? 1 : 1.6) : 0,
    );
    p.position.set(get('px', view.phone[0]), 0, get('pz', view.phone[1]));
    p.rotation.y = get('pturn', view.phone[2]);
    scene.add(p);

    const from = new THREE.Vector3(...SUN.from).normalize();
    if (on.sun)
      sun(scene, {
        from: SUN.from,
        power: get('sun', layer === 'all' ? 14 : 1),
        color: `#${get('warm', 'ffe2b8')}`,
      });
    if (on.blind)
      blindAt(scene, from, {
        distance: 3.6,
        roll: SUN.roll,
        tilt: get('tilt', 0.32),
        at: [1, 0, 0],
      });
    if (on.sky)
      scene.environment = room({
        strength: get('sky', layer === 'all' ? 0.42 : 1),
        wall: [0.36, 0.43, 0.56],
      });
    scene.background = new THREE.Color('#000');

    const el = get('el', view.el) * (Math.PI / 180);
    const far = get('far', view.far);
    camera.fov = get('fov', view.fov);
    const [x0, x1, y0, y1] = view.frame;
    const reach = Math.max(-x0, x1);
    const high = Math.max(-y0, y1);
    const px = H / (y1 - y0);
    const lens = Math.tan((camera.fov * Math.PI) / 360);
    camera.fov = (Math.atan(lens * high) * 360) / Math.PI;
    camera.aspect = reach / high;
    camera.setViewOffset(
      reach * 2 * px,
      high * 2 * px,
      (reach + x0) * px,
      (high - y1) * px,
      (x1 - x0) * px,
      (y1 - y0) * px,
    );
    const at = new THREE.Vector3(get('cx', view.at[0]), view.at[1], get('cz', view.at[2]));
    camera.position.set(at.x, at.y + Math.sin(el) * far, at.z + Math.cos(el) * far);
    camera.lookAt(at);
    camera.bokehSize = 0;
    camera.fStop = 1e4;

    camera.updateMatrixWorld(true);
    scene.updateMatrixWorld(true);
    const axis = (i) => new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, i).toArray();
    const holder = new THREE.Object3D();
    holder.position.copy(from);
    holder.lookAt(from.clone().multiplyScalar(2));
    holder.rotateZ(SUN.roll);
    holder.updateMatrixWorld(true);
    const shown = p.getObjectByName('screen');
    camera.updateProjectionMatrix();
    const box = new THREE.Box3().setFromBufferAttribute(shown.geometry.getAttribute('position'));
    const corner = (x, y) =>
      new THREE.Vector3(x, y, 0)
        .applyMatrix4(shown.matrixWorld)
        .project(camera)
        .toArray()
        .slice(0, 2)
        .map((v, i) => (i ? 0.5 - v / 2 : v / 2 + 0.5));
    window.meta = {
      eye: camera.position.toArray(),
      right: axis(0),
      up: axis(1),
      back: axis(2),
      tan: lens,
      frame: view.frame,
      side: new THREE.Vector3().setFromMatrixColumn(holder.matrixWorld, 0).toArray(),
      across: new THREE.Vector3().setFromMatrixColumn(holder.matrixWorld, 1).toArray(),
      screen: [
        corner(box.min.x, box.max.y),
        corner(box.max.x, box.max.y),
        corner(box.max.x, box.min.y),
        corner(box.min.x, box.min.y),
      ],
      tallest: 1.25,
    };
    window.layer = layer;
  },

  letter(o) {
    atTheTable(o, { at: [0, 0, 0.1], far: 7.4, el: 60, tilt: 0.3, shift: 0.2, bokeh: 3 });
    const page = sheet(
      2.1,
      2.97,
      (ctx) => {
        const ink = '#15161c';
        printed(ctx, 'Innerfold', 0.22, 0.36, 0.15, { weight: 600, colour: ink });
        printed(ctx, '24 December 2026', 1.88, 0.35, 0.078, {
          weight: 450,
          colour: ink,
          align: 'right',
        });
        ctx.fillStyle = ink;
        ctx.fillRect(0.22, 0.46, 1.66, 0.006);
        printed(ctx, 'To whom it may concern', 0.22, 0.78, 0.088, { weight: 450, colour: ink });
        ['The owner of this', 'account had at least', '$100,000 on', '24 December 2026.'].forEach(
          (l, i) =>
            printed(ctx, l, 0.215, 1.08 + i * 0.205, 0.2, {
              weight: 500,
              width: 88,
              colour: ink,
              spacing: -0.003,
            }),
        );
        ['The exact amount is private', 'and was not shared with you.'].forEach((l, i) =>
          printed(ctx, l, 0.22, 2.04 + i * 0.12, 0.088, { weight: 450, colour: '#55565e' }),
        );
        printed(ctx, 'Checked on BNB Chain', 0.22, 2.72, 0.078, { weight: 450, colour: '#55565e' });
        ctx.save();
        ctx.translate(1.5, 2.48);
        ctx.rotate(-0.16);
        ctx.strokeStyle = 'rgba(27, 42, 150, 0.9)';
        ctx.lineWidth = 0.02;
        ctx.beginPath();
        ctx.arc(0, 0, 0.27, 0, 7);
        ctx.stroke();
        ctx.lineWidth = 0.007;
        ctx.beginPath();
        ctx.arc(0, 0, 0.232, 0, 7);
        ctx.stroke();
        printed(ctx, 'Confirmed', 0, 0.03, 0.095, {
          weight: 650,
          width: 78,
          colour: 'rgba(27, 42, 150, 0.92)',
          align: 'center',
        });
        ctx.restore();
      },
      { folds: 0.02, lift: 0.05, curl: 0.05 },
    );
    put(o.scene, page, 0, 0, 0.16);
  },

  envelopes(o) {
    atTheTable(o, { at: [0.0, 0, 0.02], far: 7.2, el: 60, tilt: 0.3, shift: 0.6, bokeh: 3 });
    ['Nina', 'Omar', 'Lena', 'Theo'].forEach((n, i) =>
      put(
        o.scene,
        envelope(n, i + 2, ['#efede6', '#e9e6dd', '#f1efe9', '#ebe9e2'][i]),
        -0.34 + i * 0.24,
        -0.92 + i * 0.6,
        0.13 - i * 0.035 + (i % 2) * 0.05,
        i * 0.03,
      ),
    );
  },

  tags(o) {
    const m = atTheTable(o, {
      at: [0.05, 0, 0.05],
      far: 8.4,
      el: 60,
      tilt: 0.3,
      shift: 0.4,
      bokeh: 3,
    });
    [
      ['111 111', [0.05, 0.12, 0.07, 0.14]],
      ['404 404', [0.12, 0.06, 0.13, 0.05]],
      ['258 013', [0.07, 0.13, 0.05, 0.1]],
    ].forEach(([n, cuts], i) => {
      const g = new THREE.Group();
      const k = key(m, cuts);
      k.rotation.y = 0.16 - i * 0.1;
      k.position.set(0.12, 0.012, 0.02);
      const t = tag(m, n);
      t.position.set(-1.0, 0, 0.09);
      t.rotation.y = 0.1 - i * 0.07;
      g.add(
        k,
        t,
        (() => {
          const r = ring(m, 0.2);
          r.position.set(-0.3, 0.06, 0.06);
          return r;
        })(),
      );
      put(o.scene, g, 0.35 + (i - 1) * 0.12, (i - 1) * 0.92, 0.14 - i * 0.12);
    });
  },

  async words(o) {
    const { get } = o;
    atTheTable(o, { at: [0.02, 0.12, -0.08], far: 7.5, el: 55, tilt: 0.3, shift: 0.5, bokeh: 3 });
    const p = phone(await load('/faces/finger.png'), 1.6);
    put(o.scene, p, -0.46, 0.42, 0.14);
    put(o.scene, crushed(0.56, get('ball', 5)), 0.62, -0.74, 0.6);
  },

  async looks(o) {
    const tall = o.W < o.H;
    atTheTable(
      o,
      tall
        ? { at: [0, 0, -1.05], far: 10.4, el: 62, tilt: 0.34, shift: 0.4, roll: -0.22 }
        : { at: [-0.8, 0, -0.16], far: 6.7, el: 62, tilt: 0.34, shift: 0.2, roll: -0.22, bokeh: 2 },
    );
    put(
      o.scene,
      phone(await load('/faces/deep.png'), 1.6),
      tall ? -0.5 : 0.02,
      tall ? 0.1 : 0.05,
      0.12,
    );
    put(
      o.scene,
      phone(await load('/faces/real.png'), 1.6),
      tall ? 0.5 : 1.06,
      tall ? -0.06 : -0.11,
      0.12,
    );
  },

  async night(o) {
    const { scene, camera, get, W, H } = o;
    const m = makeMaterials({ ...palettes.blue, table: '#8b8f98' });
    const red = get('red', 1);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(40, 24), m.table);
    wall.position.set(0, 8, -2.2);
    scene.add(wall);
    const [wc, wx] = canvas(2048, 512);
    wx.fillStyle = '#2a1a12';
    wx.fillRect(0, 0, 2048, 512);
    for (let i = 0; i < 900; i++) {
      const y = Math.random() * 512;
      wx.strokeStyle = `rgba(${Math.random() > 0.5 ? '92, 60, 38' : '12, 6, 3'}, ${0.08 + Math.random() * 0.22})`;
      wx.lineWidth = 0.6 + Math.random() * 2.4;
      wx.beginPath();
      wx.moveTo(0, y);
      for (let x = 0; x <= 2048; x += 64)
        wx.lineTo(x, y + Math.sin(x / 260 + y / 40) * 7 + Math.sin(x / 90 + i) * 1.4);
      wx.stroke();
    }
    const wood = new THREE.MeshPhysicalMaterial({
      map: texture(wc),
      roughness: 0.38,
      clearcoat: 0.5,
      clearcoatRoughness: 0.22,
    });
    const top = new THREE.Mesh(new RoundedBoxGeometry(13, 0.3, 4.4, 5, 0.05), wood);
    top.position.set(3.4, -0.15, 0);
    scene.add(top);
    const front = new THREE.Mesh(new RoundedBoxGeometry(12.6, 3, 4.1, 4, 0.03), wood);
    front.position.set(3.4, -1.82, -0.05);
    scene.add(front);
    const p = phone(red ? await load('/faces/red.png') : null, red ? get('glow', 3.4) : 0);
    p.children[0].rotation.x = -0.24;
    p.children[0].position.set(0, (PHONE.h / 2) * Math.cos(0.24) + 0.05, 0);
    put(scene, p, 1.35, 0.55, -0.2);
    const rest = new THREE.Mesh(
      new RoundedBoxGeometry(0.62, 0.1, 0.66, 5, 0.04),
      new THREE.MeshPhysicalMaterial({ color: '#17181b', roughness: 0.4 }),
    );
    put(scene, rest, 1.33, 0.4, -0.2, 0.05);
    const back = new THREE.Mesh(
      new RoundedBoxGeometry(0.4, 0.9, 0.05, 5, 0.02),
      new THREE.MeshPhysicalMaterial({ color: '#17181b', roughness: 0.4 }),
    );
    back.rotation.x = -0.24;
    put(scene, back, 1.36, 0.36, -0.2, 0.5);
    put(scene, glass(0.4, 1.12), 2.72, 0.28);
    const book = new THREE.Group();
    [
      ['#1b2a78', 2.1, 0.26, 1.5],
      ['#d9d5ca', 1.9, 0.2, 1.4],
    ].reduce((y, [c, w, h, d], i) => {
      const b = new THREE.Mesh(
        new RoundedBoxGeometry(w, h, d, 3, 0.02),
        new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.75 }),
      );
      b.position.y = y + h / 2;
      b.rotation.y = i * 0.14;
      book.add(b);
      return y + h;
    }, 0);
    put(scene, book, 4.7, -0.25, 0.12);
    const dir = sun(scene, {
      from: [-0.75, 0.62, 0.9],
      power: get('moon', 4),
      color: '#9db7ff',
      size: 0.2,
    });
    blindAt(scene, dir, {
      distance: 16,
      width: 26,
      count: 40,
      roll: 0.02,
      tilt: get('tilt', 0.42),
      pitch: 0.62,
      slat: 0.68,
      at: [0, 1.4, 0],
    });
    scene.environment = room({
      strength: get('sky', 0.07),
      wall: [0.4, 0.5, 0.8],
      sky: [0.05, 0.07, 0.14],
    });
    scene.background = new THREE.Color('#000');
    camera.fov = get('fov', 26);
    camera.aspect = W / H;
    const upright = W < H;
    const at = new THREE.Vector3(
      get('cx', upright ? 1.75 : 0.35),
      get('cy', upright ? 2.15 : 1.0),
      0,
    );
    const e = get('el', upright ? 8 : 11) * (Math.PI / 180);
    const d = get('far', upright ? 13.2 : 9.4);
    camera.position.set(at.x + 0.6, at.y + Math.sin(e) * d, Math.cos(e) * d);
    camera.lookAt(at);
    camera.focusDistance = d - 0.6;
    camera.bokehSize = get('bokeh', 6);
    camera.updateProjectionMatrix();
  },

  parcel(o) {
    const { scene, get } = o;
    atTheTable(o, {
      tilt: null,
      at: [-0.75, 0.2, -0.35],
      far: 16.5,
      el: 54,
      fov: 30,
      table: '#c9c3b7',
      bokeh: 2,
      sky: 0.36,
      sunny: 13,
    });
    const next = random(77);
    const [c, x] = canvas(1600, 1100);
    x.fillStyle = '#b98d5c';
    x.fillRect(0, 0, 1600, 1100);
    for (let i = 0; i < 5200; i++) {
      x.fillStyle = next() > 0.5 ? 'rgba(255, 226, 180, 0.07)' : 'rgba(70, 40, 10, 0.08)';
      x.fillRect(next() * 1600, next() * 1100, 8 + next() * 60, 1 + next() * 2);
    }
    const side = new THREE.MeshPhysicalMaterial({ map: texture(c), roughness: 0.86 });
    const [t, y] = canvas(1600, 1100);
    y.drawImage(c, 0, 0);
    y.fillStyle = 'rgba(60, 36, 12, 0.7)';
    y.fillRect(0, 547, 1600, 6);
    y.fillStyle = 'rgba(214, 176, 122, 0.82)';
    y.fillRect(0, 478, 1600, 144);
    y.fillStyle = 'rgba(255, 240, 214, 0.25)';
    for (let i = 0; i < 40; i++) y.fillRect(next() * 1600, 480, 2 + next() * 5, 140);
    y.save();
    y.translate(1120, 700);
    y.rotate(0.05);
    y.fillStyle = '#f5f3ec';
    y.fillRect(0, 0, 400, 300);
    y.fillStyle = '#17181c';
    setType(y, 54, { weight: 600, width: 84 });
    y.fillText('To your door', 26, 72);
    setType(y, 25, { weight: 450 });
    y.fillText('Sign on delivery', 26, 112);
    for (let i = 0, at = 26; at < 370; i++) {
      const w = 3 + Math.floor(next() * 4) * 3;
      if (i % 2) y.fillRect(at, 168, w, 100);
      at += w;
    }
    y.restore();
    const lid = new THREE.MeshPhysicalMaterial({ map: texture(t), roughness: 0.7 });
    const box = new THREE.Mesh(new RoundedBoxGeometry(3.2, 1.7, 2.2, 4, 0.035), side);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(3.14, 2.14), lid);
    top.rotation.x = -Math.PI / 2;
    top.position.y = 0.8515;
    const parcel = new THREE.Group();
    parcel.add(box, top);
    put(scene, parcel, get('px', 0.35), get('pz', 1.0), -0.34, 0.85);
    const [mc, mx] = canvas(1024, 512);
    mx.fillStyle = '#23242a';
    mx.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 60000; i++) {
      const v = 20 + next() * 60;
      mx.fillStyle = `rgba(${v}, ${v}, ${v + 6}, 0.6)`;
      mx.fillRect(next() * 1024, next() * 512, 2, 2 + next() * 4);
    }
    const mat = new THREE.Mesh(
      new RoundedBoxGeometry(9.4, 0.14, 4.7, 3, 0.05),
      new THREE.MeshPhysicalMaterial({
        map: texture(mc),
        normalMap: normalMap(heightOf(mc), 1024, 512, 8),
        roughness: 1,
      }),
    );
    put(scene, mat, 0.2, 4.7, 0, 0.07);
    const p = new THREE.Shape();
    const k = 0.0148;
    const at = (a, b) => [(a - 258) * k, 17.6 - (b - 84) * k];
    p.moveTo(...at(150, 1270));
    p.lineTo(...at(120, 700));
    p.lineTo(...at(74, 690));
    for (const q of [
      [60, 540, 74, 366, 104, 326],
      [122, 292, 172, 282, 214, 262],
      [228, 254, 230, 240, 228, 226],
      [212, 206, 204, 178, 204, 150],
      [204, 112, 226, 84, 258, 84],
      [284, 84, 302, 98, 309, 120],
      [322, 122, 338, 130, 344, 138],
      [336, 144, 322, 146, 312, 146],
      [314, 176, 306, 206, 290, 226],
      [288, 242, 290, 254, 304, 262],
      [346, 282, 398, 290, 416, 326],
      [446, 366, 458, 540, 446, 690],
    ])
      p.bezierCurveTo(...at(q[0], q[1]), ...at(q[2], q[3]), ...at(q[4], q[5]));
    p.lineTo(...at(396, 700));
    p.lineTo(...at(366, 1270));
    const person = new THREE.Mesh(
      new THREE.ExtrudeGeometry(p, { depth: 0.4, bevelEnabled: false, curveSegments: 20 }),
      new THREE.MeshPhysicalMaterial({ color: '#15161a', roughness: 1 }),
    );
    const far = get('stand', 21.9);
    person.position.set(get('sx2', 0.35) - 0.769 * far, 0, get('sz2', 0.2) - 0.641 * far);
    person.rotation.y = Math.atan2(0.769, 0.641);
    scene.add(person);
  },

  phone({ scene, camera, get, W, H }) {
    const p = phone(null, 0);
    p.children[0].rotation.x = 0;
    scene.add(p);
    scene.environment = room({ strength: get('sky', 2.4), wall: [0.62, 0.62, 0.66] });
    scene.environmentRotation.y = get('turn', 1.9);
    scene.background = null;
    camera.fov = 1.6;
    camera.aspect = W / H;
    const far = 0.84 / Math.tan((0.8 * Math.PI) / 180);
    camera.position.set(0, 0, far + 0.08);
    camera.lookAt(0, 0, 0);
    camera.near = 1;
    camera.far = 200;
    camera.bokehSize = 0;
    camera.updateProjectionMatrix();
  },
};
