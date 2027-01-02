import * as THREE from 'three';
import { arm, body } from './robber';

export interface Front {
  slat: number;
  gap: number;
  half: number;
  side: number;
  up: number;
  /** Where the robber stands in the light. `angle` turns the arm around its shoulder. */
  /** Turns a place in the light into a place on the table. */
  table: THREE.Matrix2;
  robber: {
    x: number;
    y: number;
    size: number;
    armX: number;
    armY: number;
    reach: number;
    angle: number;
    solid: number;
  };
}

const fragment = /* glsl */ `
precision highp float;
in vec2 at;
out vec4 colour;
uniform sampler2D uBody, uArm;
uniform vec4 uGuest, uReach;
uniform vec2 uTurn;
uniform mat2 uTable;
uniform float uSlat, uGap, uHalf, uSide, uUp;
float hash(float n) { return fract(sin(n * 91.7) * 43758.5453); }
void main() {
  vec2 p = (at - 0.5) * 2.0 * uHalf;
  float x = p.y / uSlat, i = floor(x), f = x - i;
  float gap = uGap * (1.0 + (hash(i) - 0.5) * 0.12);
  float k = 0.055;
  float lit = smoothstep(0.5 - gap * 0.5 - k, 0.5 - gap * 0.5 + k, f) - smoothstep(0.5 + gap * 0.5 - k, 0.5 + gap * 0.5 + k, f);
  float free = max(smoothstep(uSide - 0.04, uSide + 0.04, p.x), 1.0 - smoothstep(uUp - 0.04, uUp + 0.04, p.y));
  lit = mix(lit, min(1.0, uGap * 4.0), free);
  vec2 t = uTable * p;
  vec2 b = (t - uGuest.xy) / uGuest.z;
  vec2 a = t - uReach.xy;
  a = vec2(a.x * uTurn.x + a.y * uTurn.y, a.y * uTurn.x - a.x * uTurn.y) / uReach.z;
  float shade = max(texture(uBody, b + 0.5).r, texture(uArm, vec2(a.x, a.y + 0.5)).r * step(0.0, a.x));
  lit *= 1.0 - shade * uGuest.w;
  colour = vec4(vec3(lit), 1.0);
}`;

export class Gobo {
  private readonly target = new THREE.WebGLRenderTarget(1536, 1536, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  });
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly material: THREE.ShaderMaterial;

  constructor() {
    this.material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      fragmentShader: fragment,
      vertexShader:
        'out vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      uniforms: {
        uBody: { value: new THREE.CanvasTexture(body()) },
        uArm: { value: new THREE.CanvasTexture(arm()) },
        uReach: { value: new THREE.Vector4() },
        uTable: { value: new THREE.Matrix2() },
        uTurn: { value: new THREE.Vector2() },
        uGuest: { value: new THREE.Vector4() },
        uSlat: { value: 1 },
        uGap: { value: 0 },
        uHalf: { value: 1 },
        uSide: { value: 9 },
        uUp: { value: -9 },
      },
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    quad.frustumCulled = false;
    this.scene.add(quad);
  }

  get texture(): THREE.Texture {
    return this.target.texture;
  }

  set(f: Front): void {
    const u = this.material.uniforms;
    u.uSlat!.value = f.slat;
    u.uGap!.value = f.gap;
    u.uHalf!.value = f.half;
    u.uSide!.value = f.side;
    u.uUp!.value = f.up;
    const r = f.robber;
    u.uTable!.value = f.table;
    (u.uGuest!.value as THREE.Vector4).set(r.x, r.y, r.size, r.solid);
    (u.uReach!.value as THREE.Vector4).set(r.armX, r.armY, r.reach, 0);
    (u.uTurn!.value as THREE.Vector2).set(Math.cos(r.angle), Math.sin(r.angle));
  }

  draw(renderer: THREE.WebGLRenderer): void {
    const before = renderer.getRenderTarget();
    const auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.target);
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(before);
    renderer.shadowMap.autoUpdate = auto;
  }
}
