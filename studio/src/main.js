import '@fontsource-variable/special-gothic/standard.css';
import * as THREE from 'three/webgpu';
import { positionWorld, vec4 } from 'three/tsl';
import { PhysicalCamera } from 'three-gpu-pathtracer';
import { OIDNDenoiser, WebGPUPathTracer } from 'three-gpu-pathtracer/webgpu';
import { initUNetFromURL } from 'oidn-webgpu';
import weights from 'oidn-weights/rt_hdr_alb_nrm.tza?url';
import { scenes } from './scenes.js';

const q = new URLSearchParams(location.search);
const get = (k, v) => (q.has(k) ? (typeof v === 'number' ? Number(q.get(k)) : q.get(k)) : v);
const W = get('w', 1440);
const H = get('h', 900);
const spp = get('spp', 160);

await Promise.all(
  [400, 500, 600, 700].flatMap((w) =>
    ['normal', 'condensed', 'semi-condensed'].map((s) =>
      document.fonts.load(`${w} ${s} 40px "Special Gothic Variable"`, '0123456789'),
    ),
  ),
).then((x) => console.log('done in fonts', x.flat().length));
const renderer = new THREE.WebGPURenderer({
  antialias: false,
  alpha: get('scene', '') === 'phone',
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.toneMapping = {
  agx: THREE.AgXToneMapping,
  aces: THREE.ACESFilmicToneMapping,
  neutral: THREE.NeutralToneMapping,
  linear: THREE.LinearToneMapping,
}[get('tone', 'agx')];
renderer.toneMappingExposure = get('ev', 1);
document.body.append(renderer.domElement);
await renderer.init();

const camera = new PhysicalCamera(30, W / H, 0.1, 200);
const scene = new THREE.Scene();
await scenes[get('scene', 'hero')]({ scene, camera, get, W, H });
camera.updateMatrixWorld(true);
scene.updateMatrixWorld(true);

if (window.layer === 'height') {
  scene.overrideMaterial = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
  scene.overrideMaterial.colorNode = vec4(
    positionWorld.y.div(window.meta.tallest).clamp(0, 1).xxx,
    1,
  );
  scene.environment = null;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  await renderer.compileAsync(scene, camera);
  renderer.render(scene, camera);
  renderer.render(scene, camera);
  await new Promise((r) => setTimeout(r, 200));
  console.log('done in 0s');
  window.finished = true;
  throw 'height is drawn';
}

const tracer = new WebGPUPathTracer(renderer);
tracer.maxSamples = spp;
tracer.renderDelay = 0;
tracer.dynamicLowRes = false;
tracer.fadeDuration = 0;
tracer.targetFrameTime = get('ms', 60);
tracer.frameBudget = 4e6;
tracer.maxBounces = get('bounces', 9);
tracer.filterGlossyFactor = 0.6;
if (get('denoise', 1)) {
  const d = new OIDNDenoiser({
    initUNetFromURL,
    auxWeightsUrl: weights,
    maxTileSize: 512,
    dynamicTile: null,
  });
  d.addEventListener('error', (e) => console.log('denoise error', String(e.error)));
  tracer.setDenoiser(d);
}
const t0 = performance.now();
let told = 0;
tracer.addEventListener('progress', (e) => {
  const now = performance.now();
  if (now - told < 4000) return;
  told = now;
  console.log(
    `${e.stage} ${e.progress === null ? '' : Math.round(e.progress * 100)}% ${Math.round((now - t0) / 1000)}s`,
  );
});
tracer.addEventListener('complete', () => {
  if (window.finished) return;
  console.log(`done in ${Math.round((performance.now() - t0) / 1000)}s`);
  window.finished = true;
});
await tracer.setScene(scene, camera);
renderer.setAnimationLoop(() => tracer.renderSample());
