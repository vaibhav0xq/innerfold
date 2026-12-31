import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { part } from './motion';
import { cardFragment, cardVertex, doorFragment, doorVertex } from './shaders';
import { edgeTexture, feltTexture, type Prints } from './textures';

const TRAY = { w: 1.44, h: 0.62, d: 1.92, wall: 0.03 } as const;
const BUNDLE = { w: 0.655, h: 0.135, d: 0.29 } as const;
const MOST_BUNDLES = 24;

export class OpenBox {
  readonly group = new THREE.Group();
  readonly doorMaterial: THREE.ShaderMaterial;
  private readonly hinge = new THREE.Group();
  private readonly tray = new THREE.Group();
  private readonly bundles: THREE.InstancedMesh;
  private readonly bands: THREE.InstancedMesh;
  private readonly loose: THREE.Mesh[] = [];
  private readonly rest: THREE.Mesh;
  private readonly coins: THREE.Mesh[] = [];
  private readonly owned: { dispose(): void }[] = [];

  constructor(uniforms: Record<string, THREE.IUniform>, prints: Prints) {
    const keep = <T extends { dispose(): void }>(thing: T): T => {
      this.owned.push(thing);
      return thing;
    };

    this.doorMaterial = keep(
      new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: doorVertex,
        fragmentShader: doorFragment,
        uniforms,
      }),
    );
    const brass = keep(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color().setRGB(0.92, 0.735, 0.43),
        metalness: 1,
        roughness: 0.3,
      }),
    );
    const dark = keep(
      new THREE.MeshStandardMaterial({ color: '#2a2118', metalness: 0.75, roughness: 0.55 }),
    );
    const enamel = keep(
      new THREE.MeshPhysicalMaterial({
        color: '#1d2f78',
        metalness: 0,
        roughness: 0.42,
        clearcoat: 1,
        clearcoatRoughness: 0.16,
      }),
    );
    const felt = keep(
      new THREE.MeshStandardMaterial({ map: keep(feltTexture()), roughness: 1, metalness: 0 }),
    );
    const note = keep(
      new THREE.MeshStandardMaterial({ map: keep(prints.hundred), roughness: 0.82, metalness: 0 }),
    );
    const edge = keep(
      new THREE.MeshStandardMaterial({ map: keep(edgeTexture()), roughness: 0.95, metalness: 0 }),
    );
    const paper = keep(
      new THREE.MeshStandardMaterial({ color: '#d9a63c', roughness: 0.8, metalness: 0 }),
    );
    const printed = keep(
      new THREE.MeshStandardMaterial({ map: keep(prints.strap), roughness: 0.8, metalness: 0 }),
    );

    const face = new THREE.Mesh(keep(new THREE.PlaneGeometry(1.7, 1)), this.doorMaterial);
    face.position.set(0.815, 0, 0.0012);
    const slab = new THREE.Mesh(keep(new RoundedBoxGeometry(1.63, 0.93, 0.07, 3, 0.012)), brass);
    slab.position.set(0.815, 0, -0.0355);
    slab.castShadow = true;
    const lockCase = new THREE.Mesh(keep(new RoundedBoxGeometry(0.5, 0.62, 0.06, 2, 0.012)), dark);
    lockCase.position.set(1.3, 0, -0.1);
    this.hinge.add(face, slab, lockCase);
    this.hinge.position.x = -0.815;

    const hole = new THREE.Mesh(
      keep(new THREE.BoxGeometry(1.63, 0.93, 2.15)),
      keep(
        new THREE.MeshStandardMaterial({
          color: '#1c150d',
          metalness: 0.6,
          roughness: 0.6,
          side: THREE.BackSide,
        }),
      ),
    );
    hole.position.z = -1.076;
    hole.receiveShadow = true;

    const { w, h, d, wall } = TRAY;
    const add = (
      geometry: THREE.BufferGeometry,
      material: THREE.Material,
      x: number,
      y: number,
      z: number,
    ) => {
      const m = new THREE.Mesh(keep(geometry), material);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      this.tray.add(m);
      return m;
    };
    add(new RoundedBoxGeometry(w, wall, d, 2, 0.01), enamel, 0, -h / 2, 0);
    for (const side of [-1, 1])
      add(new RoundedBoxGeometry(wall, h, d, 2, 0.01), enamel, (side * (w - wall)) / 2, 0, 0);
    add(new RoundedBoxGeometry(w, h, wall, 2, 0.01), enamel, 0, 0, -(d - wall) / 2);
    add(new RoundedBoxGeometry(w, h, wall * 1.4, 2, 0.012), enamel, 0, 0, (d - wall) / 2);
    const rim = 0.026;
    for (const side of [-1, 1])
      add(
        new RoundedBoxGeometry(wall + 0.018, rim, d + 0.02, 3, 0.011),
        brass,
        (side * (w - wall)) / 2,
        h / 2,
        0,
      );
    for (const side of [-1, 1])
      add(
        new RoundedBoxGeometry(w + 0.02, rim, wall + 0.024, 3, 0.011),
        brass,
        0,
        h / 2,
        (side * (d - wall)) / 2,
      );

    const lining = new THREE.PlaneGeometry(1, 1);
    const line = (sx: number, sy: number, place: (m: THREE.Mesh) => void) => {
      const g = lining.clone();
      const uv = g.getAttribute('uv') as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sx, uv.getY(i) * sy);
      const m = add(g, felt, 0, 0, 0);
      m.scale.set(sx, sy, 1);
      m.castShadow = false;
      place(m);
    };
    const iw = w - wall * 2 - 0.004;
    const id = d - wall * 2 - 0.004;
    line(iw, id, (m) => {
      m.rotation.x = -Math.PI / 2;
      m.position.y = -h / 2 + wall / 2 + 0.003;
    });
    for (const side of [-1, 1])
      line(id, h - 0.04, (m) => {
        m.rotation.y = (-side * Math.PI) / 2;
        m.position.x = side * (iw / 2 - 0.001);
      });
    line(iw, h - 0.04, (m) => {
      m.position.z = -id / 2 + 0.001;
    });
    line(iw, h - 0.04, (m) => {
      m.rotation.y = Math.PI;
      m.position.z = id / 2 - 0.006;
    });

    const pull = new THREE.Mesh(keep(new THREE.TorusGeometry(0.1, 0.014, 14, 48)), brass);
    pull.position.set(0, -0.13, d / 2 + 0.022);
    pull.rotation.x = 0.18;
    pull.castShadow = true;
    const boss = new THREE.Mesh(keep(new THREE.SphereGeometry(0.03, 24, 16)), brass);
    boss.position.set(0, -0.025, d / 2 + 0.014);
    this.tray.add(pull, boss);

    const holder = new THREE.Mesh(keep(new RoundedBoxGeometry(0.62, 0.17, 0.022, 3, 0.01)), brass);
    holder.position.set(0, 0.145, d / 2 + 0.008);
    holder.castShadow = true;
    const card = new THREE.Mesh(
      keep(new THREE.PlaneGeometry(0.56, 0.117)),
      keep(
        new THREE.ShaderMaterial({
          glslVersion: THREE.GLSL3,
          vertexShader: cardVertex,
          fragmentShader: cardFragment,
          uniforms,
        }),
      ),
    );
    card.name = 'card';
    card.position.set(0, 0.145, d / 2 + 0.0205);
    this.tray.add(holder, card);
    this.tray.position.y = -0.1;

    const stack = keep(new THREE.BoxGeometry(BUNDLE.w, BUNDLE.h, BUNDLE.d));
    /* three.js picks a different program for an instanced mesh. Sharing one material, or one shadow material, between
       the bundles and single objects makes it switch back and forth on every frame, which a phone can feel. */
    const edgeAlone = keep(edge.clone());
    const noteAlone = keep(note.clone());
    const bundleShadow = keep(new THREE.MeshDepthMaterial());
    this.bundles = new THREE.InstancedMesh(
      stack,
      [edge, edge, note, note, edge, edge],
      MOST_BUNDLES,
    );
    this.bands = new THREE.InstancedMesh(
      keep(new THREE.BoxGeometry(0.12, BUNDLE.h + 0.005, BUNDLE.d + 0.005)),
      [paper, paper, printed, paper, paper, paper],
      MOST_BUNDLES,
    );
    for (const m of [this.bundles, this.bands]) {
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;
      m.customDepthMaterial = bundleShadow;
      this.tray.add(m);
    }
    this.rest = add(new THREE.BoxGeometry(BUNDLE.w, 1, BUNDLE.d), edgeAlone, 0, 0, 0);
    this.rest.material = [edgeAlone, edgeAlone, noteAlone, noteAlone, edgeAlone, edgeAlone];

    const twenty = keep(
      new THREE.MeshStandardMaterial({ map: keep(prints.twenty), roughness: 0.82, metalness: 0 }),
    );
    const single = keep(new THREE.BoxGeometry(BUNDLE.w, 0.004, BUNDLE.d));
    for (let i = 0; i < 2; i++) {
      const m = new THREE.Mesh(single, [
        edgeAlone,
        edgeAlone,
        twenty,
        twenty,
        edgeAlone,
        edgeAlone,
      ]);
      m.castShadow = true;
      m.receiveShadow = true;
      this.loose.push(m);
      this.tray.add(m);
    }
    const coin = keep(
      new THREE.LatheGeometry(
        [
          [0, 0.0045],
          [0.052, 0.0045],
          [0.0555, 0.0085],
          [0.0665, 0.0085],
          [0.07, 0.006],
          [0.07, -0.006],
          [0.0665, -0.0085],
          [0, -0.0085],
        ].map(([x, y]) => new THREE.Vector2(x, y)),
        64,
      ),
    );
    const minted = keep(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color().setRGB(0.93, 0.7, 0.36),
        metalness: 1,
        roughness: 0.34,
        side: THREE.DoubleSide,
      }),
    );
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(coin, minted);
      m.castShadow = true;
      m.receiveShadow = true;
      this.coins.push(m);
      this.tray.add(m);
    }

    this.weld();
    this.group.add(this.hinge, hole, this.tray);
    this.fill(0);
    this.pose(0);
  }

  private weld(): void {
    const moving = new Set<THREE.Object3D>([
      this.bundles,
      this.bands,
      this.rest,
      ...this.loose,
      ...this.coins,
    ]);
    const parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
    for (const child of [...this.tray.children]) {
      if (
        !(child instanceof THREE.Mesh) ||
        moving.has(child) ||
        Array.isArray(child.material) ||
        child.name === 'card'
      )
        continue;
      child.updateMatrix();
      const g = (
        child.geometry.index ? child.geometry.toNonIndexed() : child.geometry.clone()
      ) as THREE.BufferGeometry;
      for (const name of Object.keys(g.attributes))
        if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
      g.clearGroups();
      g.applyMatrix4(child.matrix);
      parts.set(child.material, [...(parts.get(child.material) ?? []), g]);
      this.tray.remove(child);
    }
    for (const [material, list] of parts) {
      const whole = new THREE.Mesh(mergeGeometries(list), material);
      whole.castShadow = true;
      whole.receiveShadow = true;
      this.owned.push(whole.geometry);
      this.tray.add(whole);
      for (const g of list) g.dispose();
    }
  }

  fill(amount: number): void {
    const bundles = Math.min(MOST_BUNDLES, Math.floor(amount / 10_000));
    const floor = -TRAY.h / 2 + TRAY.wall / 2 + 0.004;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const one = new THREE.Vector3(1, 1, 1);
    let seed = 7;
    const jitter = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647 - 0.5;
    };
    const perLayer = 12;
    for (let i = 0; i < bundles; i++) {
      const layer = Math.floor(i / perLayer);
      const slot = i % perLayer;
      const at = new THREE.Vector3(
        (slot % 2 ? 1 : -1) * 0.338 + jitter() * 0.012,
        floor + BUNDLE.h / 2 + layer * (BUNDLE.h + 0.004),
        TRAY.d / 2 - 0.21 - Math.floor(slot / 2) * 0.301 + jitter() * 0.008,
      );
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), jitter() * 0.045);
      m.compose(at, q, one);
      this.bundles.setMatrixAt(i, m);
      this.bands.setMatrixAt(i, m);
    }
    this.bundles.count = bundles;
    this.bands.count = bundles;
    this.bundles.instanceMatrix.needsUpdate = true;
    this.bands.instanceMatrix.needsUpdate = true;

    const extra = bundles > 0 ? amount - bundles * 10_000 : 0;
    const tall = Math.max(0.004, (extra / 10_000) * BUNDLE.h);
    const slot = bundles % perLayer;
    this.rest.visible = extra > 0 && bundles < MOST_BUNDLES;
    this.rest.scale.y = tall;
    this.rest.position.set(
      (slot % 2 ? 1 : -1) * 0.338,
      floor + tall / 2 + Math.floor(bundles / perLayer) * (BUNDLE.h + 0.004),
      TRAY.d / 2 - 0.21 - Math.floor(slot / 2) * 0.301,
    );

    const small = amount > 0 && bundles === 0;
    this.loose.forEach((note, i) => {
      note.visible = small;
      note.position.set(-0.2 + i * 0.12, floor + 0.004 + i * 0.006, 0.02 - i * 0.13);
      note.rotation.set(0, 0.3 - i * 0.42, 0);
    });
    const spots = [
      [0.3, 0.3],
      [0.46, 0.22],
      [0.34, 0.12],
      [0.5, 0.06],
      [0.4, 0.2],
      [0.18, 0.4],
      [0.43, 0.38],
      [0.41, 0.1],
    ] as const;
    this.coins.forEach((coin, i) => {
      const [x, z] = spots[i] ?? [0, 0];
      coin.visible = small;
      const on = i === 4 || i === 7;
      coin.position.set(x, floor + 0.009 + (on ? 0.017 : 0), z);
      coin.rotation.set(on ? 0.05 : 0, i, 0);
    });
  }

  pose(t: number, pull = 1): void {
    this.hinge.rotation.y = -part(t, 0.2, 0.68) * 1.86;
    this.tray.position.z = -1.05 + part(t, 0.42, 1) * part(pull, 0, 1) * 1.98;
  }

  dispose(): void {
    for (const thing of this.owned) thing.dispose();
    this.bundles.dispose();
    this.bands.dispose();
  }
}
