// Renders the light layers of the landing scene.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import sharp from 'sharp';

const [, , view, height, spp, raw] = process.argv;
const H = Number(height);
const frame = { wide: [4.8, 2], tall: [1.8, 3.9] }[view];
const W = Math.round((H * frame[0]) / frame[1]);
export const LIGHT = { fill: 1, sun: 3.2, glow: 9 };
const base = `scene=hero&view=${view}&w=${W}&h=${H}&spp=${spp}&tone=linear`;
const shots = [
  `${view}-high1?${base}&layer=height`,
  `${view}-high0?${base}&layer=height&rich=0`,
  `${view}-fill1?${base}&layer=fill&ev=${LIGHT.fill}`,
  `${view}-fill0?${base}&layer=fill&ev=${LIGHT.fill}&rich=0`,
  `${view}-sun1?${base}&layer=sun&ev=${LIGHT.sun}`,
  `${view}-sun0?${base}&layer=sun&ev=${LIGHT.sun}&rich=0`,
  `${view}-glow?${base}&layer=glow&ev=${LIGHT.glow}`,
];
execFileSync('node', ['shoot.mjs', raw, ...shots], { stdio: 'inherit' });
console.log(view, W, H);
