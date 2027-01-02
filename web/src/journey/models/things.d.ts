import type * as THREE from 'three';
type M = Record<
  'brass' | 'enamel' | 'felt' | 'table' | 'hundred' | 'twenty' | 'edges' | 'band',
  THREE.MeshPhysicalMaterial
>;
export const TRAY: { w: number; d: number; h: number; wall: number };
export const PHONE: { w: number; h: number; d: number };
export function makeMaterials(
  palette: { enamel: string; felt: string; sheen: string; table: string },
  prints: { hundred: THREE.Texture; twenty: THREE.Texture; strap: THREE.Texture },
): M;
export function tray(m: M, number: string): THREE.Group;
export function fortune(m: M): THREE.Group;
export function change(m: M): THREE.Group;
export function loot(m: M): THREE.Group;
export function plate(): THREE.Mesh;
export function phone(screen: THREE.Texture | null, glow?: number): THREE.Group;
export function sheet(
  w: number,
  h: number,
  draw?: (ctx: CanvasRenderingContext2D) => void,
  o?: { px?: number; colour?: string; lift?: number; curl?: number; folds?: number; seed?: number },
): THREE.Mesh;
export function printed(
  ctx: CanvasRenderingContext2D,
  words: string,
  x: number,
  y: number,
  size: number,
  o?: {
    weight?: number;
    width?: number;
    colour?: string;
    align?: CanvasTextAlign;
    spacing?: number;
  },
): void;
export function envelope(name: string, seed: number, tint?: string): THREE.Group;
export function key(m: M, cuts: number[]): THREE.Mesh;
export function tag(m: M, number: string): THREE.Group;
export function ring(m: M, r?: number): THREE.Mesh;
export function crushed(r: number, seed: number): THREE.Mesh;
export function bake(group: THREE.Object3D): THREE.Group;
