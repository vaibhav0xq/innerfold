// @ts-nocheck
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  canvas,
  clouds,
  heightOf,
  normalMap,
  noteEdges,
  random,
  setType,
  texture,
  wearMap,
} from './kit.js';

const std = (o) => new THREE.MeshPhysicalMaterial(o);
const mesh = (g, m, x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  return o;
};

export function rounded(w, h, r, soft = 0) {
  const s = new THREE.Shape();
  const k = r * (0.5523 + soft);
  const x = w / 2;
  const y = h / 2;
  s.moveTo(-x + r, -y);
  s.lineTo(x - r, -y);
  s.bezierCurveTo(x - r + k, -y, x, -y + r - k, x, -y + r);
  s.lineTo(x, y - r);
  s.bezierCurveTo(x, y - r + k, x - r + k, y, x - r, y);
  s.lineTo(-x + r, y);
  s.bezierCurveTo(-x + r - k, y, -x, y - r + k, -x, y - r);
  s.lineTo(-x, -y + r);
  s.bezierCurveTo(-x, -y + r - k, -x + r - k, -y, -x + r, -y);
  return s;
}

function flatUv(g, w, h) {
  const p = g.getAttribute('position');
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = p.getX(i) / w + 0.5;
    uv[i * 2 + 1] = p.getY(i) / h + 0.5;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

export function makeMaterials(palette, prints) {
  const once = (makers) => {
    const made = {};
    return new Proxy({}, { get: (_, k) => (made[k] ??= makers[k]()) });
  };
  const n = once({
    grain: () =>
      clouds(
        512,
        [
          [32, 0.25],
          [90, 0.35],
          [210, 0.4],
        ],
        21,
      ),
    soft: () =>
      clouds(
        512,
        [
          [3, 0.5],
          [7, 0.3],
          [19, 0.2],
        ],
        33,
      ),
    paper: () =>
      normalMap(
        clouds(
          512,
          [
            [90, 0.5],
            [256, 0.5],
          ],
          3,
        ),
        512,
        512,
        0.7,
        [2, 2],
      ),
  });
  return once({
    brass: () =>
      std({
        color: new THREE.Color().setRGB(0.83, 0.6, 0.29),
        metalness: 1,
        roughness: 1,
        roughnessMap: wearMap(512, 0.27, 0.16, 300, 1, 11, [1, 1]),
        normalMap: normalMap(
          clouds(
            512,
            [
              [9, 0.6],
              [23, 0.3],
              [160, 0.1],
            ],
            5,
          ),
          512,
          512,
          1.1,
        ),
      }),
    enamel: () =>
      std({
        color: palette.enamel,
        roughness: 0.34,
        clearcoat: 0.7,
        clearcoatRoughness: 0.12,
        normalMap: normalMap(
          clouds(
            512,
            [
              [70, 0.5],
              [150, 0.5],
            ],
            8,
          ),
          512,
          512,
          0.5,
        ),
      }),
    felt: () =>
      std({
        color: palette.felt,
        roughness: 1,
        sheen: 1,
        sheenRoughness: 0.42,
        sheenColor: new THREE.Color(palette.sheen),
        normalMap: normalMap(
          clouds(
            512,
            [
              [90, 0.4],
              [250, 0.6],
            ],
            77,
          ),
          512,
          512,
          4,
          [2, 2],
        ),
      }),
    table: () => {
      const { soft, grain } = n;
      const [tc, tx] = canvas(512, 512);
      const img = tx.createImageData(512, 512);
      const base = new THREE.Color(palette.table).convertLinearToSRGB();
      const plaster = new Float32Array(512 * 512);
      for (let i = 0; i < 512 * 512; i++) {
        const v = 1 + (soft[i] - 0.5) * 0.07 + (grain[i] - 0.5) * 0.05;
        img.data[i * 4] = base.r * 255 * v;
        img.data[i * 4 + 1] = base.g * 255 * v;
        img.data[i * 4 + 2] = base.b * 255 * v;
        img.data[i * 4 + 3] = 255;
        plaster[i] = soft[i] * 6 + grain[i] * 0.6;
      }
      tx.putImageData(img, 0, 0);
      return std({
        map: texture(tc, { repeat: [5, 5] }),
        roughness: 0.86,
        normalMap: normalMap(plaster, 512, 512, 0.62, [5, 5]),
      });
    },
    hundred: () => std({ map: prints.hundred, roughness: 0.78, normalMap: n.paper }),
    twenty: () => std({ map: prints.twenty, roughness: 0.78, normalMap: n.paper }),
    edges: () => {
      const ec = noteEdges();
      return std({
        map: texture(ec),
        roughness: 0.92,
        normalMap: normalMap(heightOf(ec), 1024, 256, 2.2),
      });
    },
    band: () => std({ map: prints.strap, roughness: 0.82, normalMap: n.paper }),
  });
}

function bundle(m, seed) {
  const next = random(seed * 977 + 13);
  const W = 1.56;
  const H = 0.112;
  const D = 0.66;
  const pinch = (x) => 1 - 0.13 * Math.exp(-((x / 0.2) ** 2));
  const twist = (next() - 0.5) * 0.02;
  const lift = [next() * 0.012, next() * 0.012, next() * 0.012, next() * 0.012];
  const shape = (g, extra = 0) => {
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i) + H / 2;
      const z = p.getZ(i);
      const u = x / W + 0.5;
      const v = z / D + 0.5;
      const far = Math.abs(x / (W / 2)) ** 3;
      const corner =
        lift[0] * (1 - u) * (1 - v) +
        lift[1] * u * (1 - v) +
        lift[2] * (1 - u) * v +
        lift[3] * u * v;
      p.setXYZ(
        i,
        x + (y / H) * 0.006 * (next() > 2 ? 1 : 1),
        y * (pinch(x) + far * 0.05) + (y / H) * corner * far + extra * Math.sign(p.getY(i)) * 0,
        z + x * twist * 0,
      );
    }
    g.computeVertexNormals();
    return g;
  };
  const g = new THREE.Group();
  const body = new THREE.BoxGeometry(W, H, D, 20, 1, 4);
  const mats = [m.edges, m.edges, m.hundred, m.hundred, m.edges, m.edges];
  g.add(new THREE.Mesh(shape(body), mats));
  const strapBox = new THREE.BoxGeometry(0.3, H, D + 0.008, 10, 1, 1);
  const p = strapBox.getAttribute('position');
  for (let i = 0; i < p.count; i++)
    p.setY(i, (p.getY(i) + H / 2) * pinch(p.getX(i)) + (p.getY(i) > 0 ? 0.004 : -0.0005));
  strapBox.computeVertexNormals();
  g.add(new THREE.Mesh(strapBox, [m.band, m.band, m.band, m.band, m.band, m.band]));
  return g;
}

function loose(m, material, seed) {
  const next = random(seed * 31 + 7);
  const g = new THREE.PlaneGeometry(1.56, 0.66, 22, 10);
  g.rotateX(-Math.PI / 2);
  const p = g.getAttribute('position');
  const a = 0.018 + next() * 0.02;
  const curl = 0.05 + next() * 0.05;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / 0.78;
    const z = p.getZ(i) / 0.33;
    const fold = Math.exp(-((x / 0.12) ** 2)) * a * 0.8;
    const c =
      Math.max(0, x * 0.75 + z * 0.35 - 0.55) ** 2 * curl * 2.6 +
      Math.max(0, -x * 0.8 - z * 0.2 - 0.62) ** 2 * curl * 2;
    p.setY(i, fold + c + Math.sin(x * 2.1 + seed) * 0.004 + 0.004);
  }
  g.computeVertexNormals();
  const top = new THREE.Mesh(g, material);
  material.side = THREE.DoubleSide;
  return top;
}

function coinFace() {
  const [c, ctx] = canvas(512, 512);
  ctx.fillStyle = '#6a6a6a';
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 26;
  ctx.beginPath();
  ctx.arc(256, 256, 238, 0, 7);
  ctx.stroke();
  ctx.fillStyle = '#dcdcdc';
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(256 + Math.cos(a) * 206, 256 + Math.sin(a) * 206, 6, 0, 7);
    ctx.fill();
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  setType(ctx, 290, { weight: 700 });
  ctx.fillText('1', 256, 268);
  ctx.filter = 'blur(2px)';
  ctx.drawImage(c, 0, 0);
  ctx.filter = 'none';
  return c;
}

export function coins(count, spots) {
  const face = coinFace();
  const gold = std({
    color: new THREE.Color().setRGB(0.86, 0.62, 0.27),
    metalness: 1,
    roughness: 0.3,
    normalMap: normalMap(heightOf(face), 512, 512, 3),
  });
  const side = std({
    color: new THREE.Color().setRGB(0.8, 0.56, 0.24),
    metalness: 1,
    roughness: 0.36,
  });
  const g = new THREE.CylinderGeometry(0.133, 0.133, 0.02, 48);
  const group = new THREE.Group();
  for (let i = 0; i < count; i++) {
    const [x, y, z, tilt = 0] = spots[i];
    const o = mesh(g, [side, gold, gold], x, y, z);
    o.rotation.set(tilt, i * 1.7, tilt * 0.6);
    group.add(o);
  }
  return group;
}

export const TRAY = { w: 1.86, d: 2.42, h: 0.94, wall: 0.03 };

export function tray(m, number) {
  const { w, d, h, wall } = TRAY;
  const group = new THREE.Group();
  const ring = (W, D, r, t) => {
    const s = rounded(W, D, r);
    s.holes.push(
      new THREE.Path(rounded(W - t * 2, D - t * 2, Math.max(0.01, r - t)).getPoints(14)),
    );
    return s;
  };
  const up = (g) => g.rotateX(-Math.PI / 2);
  group.add(
    mesh(
      up(
        new THREE.ExtrudeGeometry(ring(w, d, 0.09, wall), {
          depth: h,
          bevelEnabled: false,
          curveSegments: 14,
        }),
      ),
      m.enamel,
    ),
  );
  group.add(
    mesh(
      up(
        new THREE.ExtrudeGeometry(rounded(w - 0.01, d - 0.01, 0.085), {
          depth: 0.03,
          bevelEnabled: false,
          curveSegments: 14,
        }),
      ),
      m.enamel,
    ),
  );
  const liner = up(
    new THREE.ExtrudeGeometry(ring(w - wall * 2, d - wall * 2, 0.07, 0.022), {
      depth: h - 0.07,
      bevelEnabled: true,
      bevelSize: 0.006,
      bevelThickness: 0.01,
      bevelSegments: 3,
      curveSegments: 14,
    }),
  );
  group.add(mesh(liner, m.felt, 0, 0.03, 0));
  group.add(
    mesh(
      up(
        new THREE.ExtrudeGeometry(rounded(w - wall * 2 - 0.02, d - wall * 2 - 0.02, 0.06), {
          depth: 0.02,
          bevelEnabled: false,
          curveSegments: 14,
        }),
      ),
      m.felt,
      0,
      0.028,
      0,
    ),
  );
  const path = new THREE.CatmullRomCurve3(
    rounded(w - wall, d - wall, 0.09)
      .getSpacedPoints(240)
      .slice(0, -1)
      .map((p) => new THREE.Vector3(p.x, h, p.y)),
    true,
    'centripetal',
  );
  group.add(new THREE.Mesh(new THREE.TubeGeometry(path, 260, 0.03, 12, true), m.brass));
  const low = new THREE.CatmullRomCurve3(
    rounded(w - wall, d - wall, 0.09)
      .getSpacedPoints(240)
      .slice(0, -1)
      .map((p) => new THREE.Vector3(p.x, 0.02, p.y)),
    true,
    'centripetal',
  );
  group.add(new THREE.Mesh(new THREE.TubeGeometry(low, 200, 0.018, 8, true), m.brass));
  const front = d / 2;
  const holder = mesh(
    new RoundedBoxGeometry(1.24, 0.38, 0.03, 4, 0.014),
    m.brass,
    0,
    h * 0.62,
    front + 0.012,
  );
  group.add(holder);
  const [c, ctx] = canvas(1536, 405);
  ctx.fillStyle = '#f1ecdc';
  ctx.fillRect(0, 0, 1536, 405);
  ctx.fillStyle = '#17140f';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  setType(ctx, 340, { weight: 600, width: 75, spacing: 14 });
  ctx.fillText(number.replace(/(\d{3})/, '$1 '), 768, 218);
  group.add(
    mesh(
      new THREE.PlaneGeometry(1.1, 0.29),
      std({ map: texture(c), roughness: 0.55, clearcoat: 0.6, clearcoatRoughness: 0.1 }),
      0,
      h * 0.62,
      front + 0.0282,
    ),
  );
  for (const x of [-0.585, 0.585]) {
    const s = mesh(
      new THREE.SphereGeometry(0.02, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      m.brass,
      x,
      h * 0.62,
      front + 0.024,
    );
    s.rotation.x = Math.PI / 2;
    group.add(s);
  }
  const boss = mesh(
    new RoundedBoxGeometry(0.15, 0.09, 0.05, 4, 0.02),
    m.brass,
    0,
    h * 0.355,
    front + 0.022,
  );
  const pull = mesh(
    new THREE.TorusGeometry(0.115, 0.016, 20, 90),
    m.brass,
    0,
    h * 0.355 - 0.105,
    front + 0.042,
  );
  pull.rotation.x = 0.08;
  group.add(boss, pull);
  return group;
}

export function fortune(m) {
  const g = new THREE.Group();
  const next = random(4321);
  let i = 0;
  for (let layer = 0; layer < 6; layer++) {
    for (let row = 0; row < 3; row++) {
      const b = bundle(m, i++);
      const top = layer === 5;
      b.position.set(
        (next() - 0.5) * 0.05,
        0.05 + layer * 0.1135,
        (row - 1) * 0.728 + (next() - 0.5) * 0.03,
      );
      b.rotation.y = (next() - 0.5) * (top ? 0.075 : 0.04) + (next() > 0.5 ? Math.PI : 0);
      g.add(b);
    }
  }
  const y = 0.05 + 6 * 0.1135 + 0.012;
  for (let k = 0; k < 7; k++) {
    const n = loose(m, m.hundred, 11 + k);
    n.position.set(-0.04 + (next() - 0.5) * 0.1, y + k * 0.011, 0.62 + (next() - 0.5) * 0.14);
    n.rotation.y = 0.16 + (next() - 0.5) * 0.34;
    g.add(n);
  }
  return g;
}

export function loot(m) {
  const g = new THREE.Group();
  for (let k = 0; k < 5; k++) {
    const n = loose(m, m.hundred, 31 + k);
    n.position.set((k - 2) * 0.05, k * 0.012, (k - 2) * 0.03);
    n.rotation.y = (k - 2) * 0.09;
    g.add(n);
  }
  return g;
}

/** A label for the plate of a tray that can be written again. */
export function plate() {
  const [c, ctx] = canvas(1024, 270);
  const map = texture(c);
  const o = mesh(
    new THREE.PlaneGeometry(1.1, 0.29),
    std({ map, roughness: 0.55, clearcoat: 0.6, clearcoatRoughness: 0.1 }),
    0,
    TRAY.h * 0.62,
    TRAY.d / 2 + 0.0315,
  );
  o.userData.write = (number) => {
    ctx.fillStyle = '#f1ecdc';
    ctx.fillRect(0, 0, 1024, 270);
    ctx.fillStyle = '#17140f';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    setType(ctx, 227, { weight: 600, width: 75, spacing: 9 });
    ctx.fillText(number.replace(/(\d{3})/, '$1 '), 512, 145);
    map.needsUpdate = true;
  };
  return o;
}

export function change(m) {
  const g = new THREE.Group();
  const a = loose(m, m.twenty, 3);
  a.position.set(-0.02, 0.055, -0.52);
  a.rotation.y = 0.3;
  const b = loose(m, m.twenty, 5);
  b.position.set(0.04, 0.078, -0.3);
  b.rotation.y = -0.14;
  g.add(a, b);
  const y = 0.062;
  g.add(
    coins(8, [
      [0.1, y, 0.42],
      [0.36, y, 0.52],
      [0.22, y + 0.021, 0.5, 0.05],
      [0.46, y, 0.26],
      [-0.06, y, 0.68],
      [0.6, y, 0.6],
      [0.28, y, 0.8],
      [0.5, y + 0.022, 0.4, -0.05],
    ]),
  );
  return g;
}

export const PHONE = { w: 0.79, h: 1.65, d: 0.082 };

export function phone(screen, glow = 1) {
  const { w, h, d } = PHONE;
  const g = new THREE.Group();
  const metal = std({ color: '#77736d', metalness: 1, roughness: 0.3 });
  const bevel = 0.02;
  const body = new THREE.ExtrudeGeometry(rounded(w - bevel * 2, h - bevel * 2, 0.115, 0.08), {
    depth: d - bevel * 2,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 8,
    curveSegments: 24,
  });
  g.add(mesh(body, metal, 0, 0, bevel));
  const gw = w - 0.018;
  const gh = h - 0.018;
  const glass = new THREE.ExtrudeGeometry(rounded(gw - 0.012, gh - 0.012, 0.115, 0.08), {
    depth: 0.004,
    bevelEnabled: true,
    bevelSize: 0.006,
    bevelThickness: 0.006,
    bevelSegments: 5,
    curveSegments: 24,
  });
  g.add(
    mesh(
      glass,
      std({ color: '#050506', roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.02 }),
      0,
      0,
      d - 0.004,
    ),
  );
  const sw = w - 0.052;
  const sh = h - 0.052;
  const face = flatUv(new THREE.ShapeGeometry(rounded(sw, sh, 0.1, 0.08), 24), sw, sh);
  const lit = { color: '#000000', emissive: '#ffffff', emissiveIntensity: glow, roughness: 0.04 };
  if (screen) lit.emissiveMap = screen;
  const shown = mesh(face, std(lit), 0, 0, d + 0.0066);
  shown.name = 'screen';
  g.add(shown);
  g.add(
    mesh(new RoundedBoxGeometry(0.012, 0.2, 0.03, 3, 0.005), metal, w / 2 + 0.002, 0.28, d / 2),
  );
  g.add(
    mesh(new RoundedBoxGeometry(0.012, 0.13, 0.03, 3, 0.005), metal, -w / 2 - 0.002, 0.42, d / 2),
  );
  g.add(
    mesh(new RoundedBoxGeometry(0.012, 0.13, 0.03, 3, 0.005), metal, -w / 2 - 0.002, 0.24, d / 2),
  );
  g.rotation.x = -Math.PI / 2;
  const lying = new THREE.Group();
  lying.add(g);
  return lying;
}

export function sheet(
  w,
  h,
  draw,
  { px = 420, colour = '#f6f4ee', lift = 0.03, curl = 0.05, folds = 0, seed = 3 } = {},
) {
  const [c, ctx] = canvas(Math.round(w * px), Math.round(h * px));
  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.save();
  ctx.scale(px, px);
  draw?.(ctx);
  ctx.restore();
  const m = std({
    map: texture(c),
    roughness: 0.86,
    side: THREE.DoubleSide,
    normalMap: normalMap(
      clouds(
        512,
        [
          [80, 0.5],
          [256, 0.5],
        ],
        13,
      ),
      512,
      512,
      0.55,
      [2, 3],
    ),
  });
  const g = new THREE.PlaneGeometry(w, h, 40, 60);
  g.rotateX(-Math.PI / 2);
  const p = g.getAttribute('position');
  const next = random(seed * 71 + 3);
  const k = [next(), next(), next(), next()];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / (w / 2);
    const z = p.getZ(i) / (h / 2);
    let y =
      0.006 +
      Math.max(0, -z - 0.35) ** 2 * lift * 2 +
      Math.max(0, x * z * (k[0] > 0.5 ? 1 : -1) - 0.35) ** 2 * curl * 2 +
      Math.max(0, -x - 0.6) ** 2 * curl * k[1];
    if (folds)
      for (const f of [-0.333, 0.333])
        y +=
          Math.exp(-(((z - f) / 0.018) ** 2)) * folds * (f > 0 ? 1 : -0.4) +
          (0.33 - Math.abs(z)) * folds * 0.3 * (z > -0.333 && z < 0.333 ? 1 : 0);
    p.setY(i, Math.max(0.004, y));
  }
  g.computeVertexNormals();
  return new THREE.Mesh(g, m);
}

export function printed(
  ctx,
  words,
  x,
  y,
  size,
  { weight = 500, width = 100, colour = '#14151a', align = 'left', spacing = 0 } = {},
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(0.01, 0.01);
  setType(ctx, size * 100, { weight, width, spacing: spacing * 100 });
  ctx.fillStyle = colour;
  ctx.textAlign = align;
  ctx.fillText(words, 0, 0);
  ctx.restore();
}

export function envelope(name, seed, tint = '#eceae3') {
  const w = 2.2;
  const h = 1.1;
  const g = new THREE.Group();
  const s = sheet(
    w,
    h,
    (ctx) => {
      printed(ctx, name, 0.16, 0.4, 0.27, { weight: 500, width: 86 });
      ctx.strokeStyle = 'rgba(40, 44, 60, 0.35)';
      ctx.lineWidth = 0.007;
      ctx.strokeRect(1.82, 0.13, 0.25, 0.31);
    },
    { colour: tint, lift: 0, curl: 0.012, px: 380, seed },
  );
  s.position.y = 0.024;
  g.add(s);
  const under = mesh(
    new RoundedBoxGeometry(w, 0.026, h, 2, 0.01),
    std({ color: tint, roughness: 0.9 }),
    0,
    0.0145,
    0,
  );
  g.add(under);
  return g;
}

export function key(m, cuts) {
  const plain = std({
    color: new THREE.Color().setRGB(0.83, 0.6, 0.29),
    metalness: 1,
    roughness: 0.24,
  });
  const s = new THREE.Shape();
  const teeth = cuts;
  s.moveTo(0.3, -0.055);
  s.lineTo(1.3, -0.055);
  let x = 1.3;
  for (const t of teeth) {
    s.lineTo(x, -0.055 - t);
    x += 0.055;
    s.lineTo(x, -0.055 - t);
  }
  s.lineTo(x, 0.055);
  s.lineTo(0.3, 0.055);
  s.absarc(0, 0, 0.31, 0.18, Math.PI * 2 - 0.18, false);
  const hole = new THREE.Path();
  hole.absellipse(-0.08, 0, 0.12, 0.16, 0, Math.PI * 2, true);
  s.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(s, {
    depth: 0.045,
    bevelEnabled: true,
    bevelSize: 0.01,
    bevelThickness: 0.01,
    bevelSegments: 4,
    curveSegments: 40,
  });
  g.rotateX(-Math.PI / 2);
  return mesh(g, plain, 0, 0.012, 0);
}

export function tag(m, number, colour) {
  const w = 1.24;
  const h = 0.56;
  const s = rounded(w, h, 0.27);
  const hole = new THREE.Path();
  hole.absarc(w / 2 - 0.15, 0, 0.055, 0, Math.PI * 2, true);
  s.holes.push(hole);
  const [c, ctx] = canvas(1240, 560);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 1240, 560);
  ctx.fillStyle = '#000';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  setType(ctx, 262, { weight: 600, width: 78, spacing: 4 });
  ctx.filter = 'blur(1.4px)';
  ctx.fillText(number, 545, 300);
  ctx.filter = 'none';
  const deep = normalMap(heightOf(c), 1240, 560, 2.4);
  const [cc, cx] = canvas(1240, 560);
  cx.fillStyle = '#fff';
  cx.fillRect(0, 0, 1240, 560);
  cx.globalAlpha = 0.86;
  cx.drawImage(c, 0, 0);
  const g = new THREE.Group();
  const body = new THREE.ExtrudeGeometry(s, {
    depth: 0.04,
    bevelEnabled: true,
    bevelSize: 0.012,
    bevelThickness: 0.012,
    bevelSegments: 4,
    curveSegments: 40,
  });
  body.rotateX(-Math.PI / 2);
  g.add(
    mesh(
      body,
      colour
        ? std({ color: colour, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08 })
        : m.brass,
      0,
      0.012,
      0,
    ),
  );
  const top = new THREE.ShapeGeometry(s, 40);
  const p = top.getAttribute('position');
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = p.getX(i) / w + 0.5;
    uv[i * 2 + 1] = p.getY(i) / h + 0.5;
  }
  top.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  top.rotateX(-Math.PI / 2);
  const ink = texture(cc);
  const face = colour
    ? std({
        color: colour,
        roughness: 0.32,
        clearcoat: 1,
        clearcoatRoughness: 0.08,
        normalMap: deep,
      })
    : std({
        color: new THREE.Color().setRGB(0.83, 0.6, 0.29),
        map: ink,
        metalness: 1,
        roughness: 0.27,
        normalMap: deep,
      });
  g.add(mesh(top, face, 0, 0.0648, 0));
  return g;
}

export function ring(m, r = 0.24) {
  const o = mesh(new THREE.TorusGeometry(r, 0.018, 16, 80), m.brass, 0, 0.05, 0);
  o.rotation.x = Math.PI / 2 - 0.12;
  return o;
}

export function crushed(r, seed) {
  const [c, ctx] = canvas(2048, 1024);
  ctx.fillStyle = '#f5f3ec';
  ctx.fillRect(0, 0, 2048, 1024);
  const words = [
    'ocean',
    'ladder',
    'violin',
    'marble',
    'tunnel',
    'copper',
    'garden',
    'planet',
    'saddle',
    'window',
    'carpet',
    'orange',
  ];
  ctx.fillStyle = '#23242b';
  setType(ctx, 42, { weight: 500 });
  for (let i = 0; i < 48; i++)
    ctx.fillText(
      `${(i % 12) + 1}  ${words[i % 12]}`,
      60 + Math.floor(i / 12) * 520,
      200 + (i % 12) * 58,
    );
  const g = new THREE.IcosahedronGeometry(1, 34);
  const p = g.getAttribute('position');
  const next = random(seed * 577 + 11);
  const way = () => new THREE.Vector3(next() * 2 - 1, next() * 2 - 1, next() * 2 - 1).normalize();
  const flats = Array.from({ length: 38 }, () => [way(), 0.78 + next() * 0.26]);
  const dents = Array.from({ length: 13 }, () => [
    way(),
    0.35 + next() * 0.5,
    0.05 + next() * 0.09,
    way(),
  ]);
  const folds = Array.from({ length: 16 }, () => [
    way(),
    1.1 + next() * 2.6,
    next(),
    0.006 + next() * 0.012,
  ]);
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    let d = 9;
    for (const [n, h] of flats) {
      const c = v.dot(n);
      if (c > 0.12) d = Math.min(d, h / c);
    }
    for (const [n, wide, deep, side] of dents) {
      const far =
        Math.acos(Math.max(-1, Math.min(1, v.dot(n)))) * (1 + 0.8 * Math.abs(v.dot(side)));
      if (far < wide) d -= deep * (1 - far / wide);
    }
    for (const [n, f, o, a] of folds) {
      const t = v.dot(n) * f + o;
      d += (Math.abs(t - Math.floor(t) - 0.5) * 2 - 0.5) * a * 2;
    }
    v.multiplyScalar(d * r);
    p.setXYZ(i, v.x, v.y * 0.84, v.z);
  }
  g.computeVertexNormals();
  g.computeBoundingBox();
  const o = new THREE.Mesh(g, std({ map: texture(c), roughness: 0.9, side: THREE.DoubleSide }));
  o.position.y = -g.boundingBox.min.y - 0.02;
  return o;
}

export function bake(group) {
  group.updateMatrixWorld(true);
  const back = group.matrixWorld.clone().invert();
  const parts = new Map();
  group.traverse((o) => {
    if (!o.isMesh) return;
    const at = new THREE.Matrix4().multiplyMatrices(back, o.matrixWorld);
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const n of Object.keys(g.attributes))
      if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n);
    const list = Array.isArray(o.material)
      ? g.groups.map((x) => [o.material[x.materialIndex], x.start, x.count])
      : [[o.material, 0, g.attributes.position.count]];
    for (const [m, start, count] of list) {
      const p = new THREE.BufferGeometry();
      for (const n of ['position', 'normal', 'uv']) {
        const a = g.attributes[n];
        p.setAttribute(
          n,
          new THREE.BufferAttribute(
            a.array.slice(start * a.itemSize, (start + count) * a.itemSize),
            a.itemSize,
          ),
        );
      }
      p.applyMatrix4(at);
      if (!parts.has(m)) parts.set(m, []);
      parts.get(m).push(p);
    }
  });
  const out = new THREE.Group();
  for (const [m, list] of parts) {
    const o = new THREE.Mesh(mergeGeometries(list), m);
    o.castShadow = o.receiveShadow = true;
    out.add(o);
  }
  return out;
}
