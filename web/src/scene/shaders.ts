/**
 * Every door on the wall is worked out per pixel, so a million of them cost the same as one flat surface.
 * Each pattern is filtered by `fp`, the patch of wall one pixel covers. While the camera moves, `fp` is stretched
 * along the direction of travel, which gives true motion blur without extra passes.
 */
export const common = /* glsl */ `
precision highp float;
precision highp int;
uniform sampler2D uDigits;
uniform sampler2D uNoise;
uniform vec3 uCam;
uniform float uTime;
uniform float uKey;
uniform float uLight;
uniform float uDay;
uniform vec4 uBeam;
uniform vec3 uAcross;
uniform vec4 uRed;

const vec2 S = vec2(1.7, 1.0);
const vec2 G1 = vec2(0.5);
const vec2 G2 = vec2(5.0);
const vec2 P1 = S * 10.0 + G1;
const vec2 P2 = P1 * 10.0 + G2;
const vec2 T = P2 * 10.0;

float bell(float x, float c, float w) { float d = (x - c) / w; return exp(-d * d); }

vec2 hash2(ivec2 c) {
  uint n = uint(c.x) * 1597334677u ^ uint(c.y) * 3812015801u;
  n = (n ^ (n >> 15)) * 2246822519u;
  n ^= n >> 13;
  return vec2(float(n & 0xffffu), float(n >> 16)) / 65535.0;
}

/* The sun comes through a window blind, the same one as on the table of the website. uDay opens it. */
vec3 blind(vec3 p) {
  float x = dot(p - uBeam.xyz, uAcross) / uBeam.w;
  float i = floor(x);
  float f = x - i;
  float gap = 0.52 * uDay * (1.0 + (fract(sin(i * 91.7) * 43758.5) - 0.5) * 0.16);
  float lit = smoothstep(0.5 - gap * 0.5 - 0.07, 0.5 - gap * 0.5 + 0.07, f) - smoothstep(0.5 + gap * 0.5 - 0.07, 0.5 + gap * 0.5 + 0.07, f);
  /* the red phone of the front page throws its own light. The wallet leaves it at zero */
  vec3 d = p - uRed.xyz;
  vec3 red = vec3(1.0, 0.10, 0.04) * uRed.w * 14.0 / (6.0 + dot(d, d));
  return red + mix(vec3(0.30, 0.34, 0.44) * (0.22 + 0.78 * uDay), vec3(2.05, 1.86, 1.52), lit);
}

/* The lamps of the vault, seen by a reflected ray. */
vec3 lamps(vec3 r, float rough) {
  vec3 warm = vec3(1.0, 0.94, 0.84);
  vec3 day = vec3(0.86, 0.93, 1.0);
  vec3 c = vec3(0.150, 0.132, 0.110) + 0.08 * max(r.y, 0.0);
  c += warm * 0.70 * bell(r.y, 0.13, 0.10 + rough * 0.7);
  c += warm * 2.5 * bell(r.y, 0.46, 0.055 + rough * 0.9);
  c += day * 0.30 * bell(r.x, -0.30, 0.10 + rough * 0.8);
  c += warm * 0.34 * bell(r.x, 0.27, 0.07 + rough * 0.7);
  c += warm * 0.13 * bell(r.y, -0.30, 0.09 + rough);
  return c * uLight;
}

vec3 brass(vec3 n, vec3 v, float rough, float age) {
  vec3 r = reflect(-v, n);
  vec3 f0 = mix(vec3(0.95, 0.685, 0.305), vec3(0.74, 0.445, 0.165), age);
  float f = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 5.0);
  return mix(f0, vec3(1.0), f) * lamps(r, rough);
}

vec3 film(vec3 x) {
  x *= 1.02;
  vec3 c = (x * (2.35 * x + 0.03)) / (x * (2.28 * x + 0.62) + 0.13);
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

float glyph(int d, vec2 uv, float lod) {
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return 0.0;
  return textureLod(uDigits, vec2((float(d) + uv.x) * 0.1, uv.y), lod).r;
}

/* How much of a pixel of width f is covered by a line of half width w whose middle is e away. Exact, so thin
   lines get fainter with distance instead of thicker. */
vec2 lineCover(vec2 e, vec2 w, vec2 f) {
  return clamp(min(e + f * 0.5, w) - max(e - f * 0.5, -w), vec2(0.0), f) / f;
}

float roundBox(vec2 p, vec2 b, float r, out vec2 g) {
  vec2 q = abs(p) - b + r;
  vec2 m = max(q, 0.0);
  float outer = length(m);
  g = outer > 0.0 ? m / outer : (q.x > q.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0));
  g *= sign(p + 1e-6);
  return outer + min(max(q.x, q.y), 0.0) - r;
}

int digitOf(ivec2 id, int k) {
  int v = (k & 1) == 0 ? id.y : id.x;
  int place = k >> 1;
  return place == 0 ? v / 100 : place == 1 ? (v / 10) % 10 : v % 10;
}

struct Door { vec2 tilt; float ink; float shade; float rough; };

/* Bevel, engraved line, number and the two keyholes. p is measured from the top left of the door's cell. */
Door doorFace(vec2 p, vec2 fp, ivec2 id, vec2 h, float turn) {
  Door o;
  o.tilt = vec2(0.0); o.ink = 0.0; o.shade = 1.0; o.rough = 0.0;
  float a = max(fp.x, fp.y);
  vec2 g;
  float d = roundBox(p - S * 0.5, S * 0.5 - 0.035, 0.05, g);
  o.tilt += g * smoothstep(-0.055, -0.004, d) * 0.62;
  o.shade *= 1.0 - 0.34 * smoothstep(-0.16, 0.0, d);

  float line = d + 0.105;
  float lw = 0.0065 + a * 0.6;
  float cut = exp(-line * line / (lw * lw)) * min(1.0, 0.0065 / (a * 0.55));
  o.tilt += g * sign(line) * cut * 0.42;
  o.shade *= 1.0 - 0.42 * cut;

  /* the number, engraved and filled with black wax */
  const float adv = 0.156, cellH = 0.30, x0 = 0.185, gapMid = 0.055;
  float x = p.x - x0;
  float shift = x > adv * 3.0 + gapMid * 0.5 ? gapMid : 0.0;
  float kf = floor((x - shift) / adv);
  bool between3 = x > adv * 3.0 && x < adv * 3.0 + gapMid;
  if (kf >= 0.0 && kf < 6.0 && !between3) {
    vec2 uv = vec2((x - shift - (kf + 0.5) * adv) / (cellH * 0.75) + 0.5, (p.y - 0.5) / cellH + 0.5);
    float lod = max(0.0, log2(a * 256.0 / cellH));
    int dig = digitOf(id, int(kf));
    float m = glyph(dig, uv, lod);
    float lip = glyph(dig, uv - vec2(0.0, 0.022), lod);
    o.ink = max(o.ink, m);
    o.tilt.y -= clamp(lip - m, 0.0, 1.0) * 0.55;
  }

  /* two keys: the bank's and yours */
  for (int i = 0; i < 2; i++) {
    vec2 k = p - vec2(1.43, i == 0 ? 0.315 : 0.685);
    float r = length(k);
    vec2 dir = k / max(r, 1e-4);
    float ring = r - 0.098;
    o.tilt += dir * bell(ring, 0.0, 0.016 + a) * 0.85;
    o.tilt -= dir * bell(ring, -0.030, 0.010 + a) * 0.40;
    o.shade *= 1.0 - 0.45 * bell(ring, 0.022, 0.016 + a);
    float t = turn * 1.5708;
    vec2 q = mat2(cos(t), -sin(t), sin(t), cos(t)) * k;
    float hole = min(length(q - vec2(0.0, -0.018)) - 0.0185, max(abs(q.x) - 0.0085 - max(q.y, 0.0) * 0.07, abs(q.y - 0.012) - 0.036));
    o.ink = max(o.ink, clamp(0.5 - hole / max(a, 1e-4), 0.0, 1.0));
  }

  /* brushed grain, a little different on each door */
  float lodN = max(0.0, log2(fp.y * 1.35 * 256.0));
  float grain = textureLod(uNoise, vec2(p.x * 0.11 + h.x, p.y * 1.35 + h.y), lodN).r - 0.5;
  o.tilt.y += grain * 0.105;
  o.rough = 0.035 + abs(grain) * 0.10;
  return o;
}
`;

export const wallVertex = /* glsl */ `
out vec3 vPos;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vPos = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const wallFragment = /* glsl */ `
${common}
in vec3 vPos;
out vec4 outColor;
uniform vec2 uFocus;
uniform vec2 uVel;
uniform float uZoomVel;
uniform vec4 uRegion;
uniform float uDim;
uniform ivec2 uHole;
uniform float uHoleOn;
uniform float uGlow;
uniform float uAround;
uniform vec2 uSpell;

void main() {
  vec2 q = vec2(vPos.x + T.x * 0.5, T.y * 0.5 - vPos.y);
  vec2 px = vec2(length(vec2(dFdx(q.x), dFdy(q.x))), length(vec2(dFdx(q.y), dFdy(q.y))));
  vec2 travel = uVel + (q - uFocus) * uZoomVel;
  vec2 fp = px + abs(travel) * 0.42;

  vec2 c2 = clamp(floor(q / P2), 0.0, 9.0);
  vec2 l2 = q - c2 * P2 - G2 * 0.5;
  vec2 c1 = clamp(floor(l2 / P1), 0.0, 9.0);
  vec2 l1 = l2 - c1 * P1 - G1 * 0.5;
  vec2 c0 = clamp(floor(l1 / S), 0.0, 9.0);
  vec2 l0 = l1 - c0 * S;
  ivec2 id = ivec2(c2 * 100.0 + c1 * 10.0 + c0 + 0.5);
  vec2 h = hash2(id);

  vec2 a2 = 1.0 - lineCover(P2 * 0.5 - abs(l2 - P1 * 5.0), G2 * 0.5, fp);
  vec2 a1 = 1.0 - lineCover(P1 * 0.5 - abs(l1 - S * 5.0), G1 * 0.5, fp);
  float inside = a2.x * a2.y * a1.x * a1.y;

  vec2 lod2 = S / fp;
  float lod = min(lod2.x, lod2.y);
  vec2 cover = mix(1.0 - 0.07 / S, 1.0 - lineCover(S * 0.5 - abs(l0 - S * 0.5), vec2(0.035), fp), smoothstep(vec2(1.4), vec2(2.6), lod2));
  float door = cover.x * cover.y * inside;

  if (uHoleOn > 0.5 && id == uHole) {
    if (door > 0.02) discard;
    door = 0.0;
  }

  /* numbers spelled by the doors themselves, at two scales */
  float w2 = uSpell.x;
  float w1 = uSpell.y;
  float lit = 0.0;
  if (w2 > 0.004) {
    vec2 at = c1 * P1 + G1 * 0.5 + c0 * S + S * 0.5;
    float gh = P1.y * 10.0 * 0.98, gw = gh * 0.75;
    vec2 u = (at - vec2(P1.x * 5.0 - gw * 0.84, P1.y * 5.0 - gh * 0.5)) / vec2(gw, gh);
    float blur = max(1.3, log2(fp.y * 256.0 / gh));
    lit = max(glyph(int(c2.y + 0.5), u, blur), glyph(int(c2.x + 0.5), u - vec2(0.68, 0.0), blur)) * w2;
  }
  /* one level closer the numbers are paint: big stencilled figures that run across a hundred doors */
  float paint = 0.0;
  if (w1 > 0.004) {
    float gh = 9.8, gw = gh * 0.75;
    vec2 u = (l1 - vec2(S.x * 5.0 - gw * 0.84, 5.0 - gh * 0.5)) / vec2(gw, gh);
    float blur = max(0.0, log2(fp.y * 256.0 / gh));
    paint = max(glyph(int(c1.y + 0.5), u, blur), glyph(int(c1.x + 0.5), u - vec2(0.68, 0.0), blur)) * w1;
  }
  float spelled = w2;
  /* every polished door catches the lamps a little differently, so the numbers glint instead of glowing */
  lit *= mix(1.0, 0.62 + 0.76 * h.x, smoothstep(0.45, 1.3, lod));

  float loose = smoothstep(0.7, 3.2, lod);
  vec2 hg = hash2(id / 10 + 4000), hp = hash2(id / 100 + 9000);
  vec2 tilt = (h - 0.5) * vec2(0.060, 0.050) * loose + (hg - 0.5) * vec2(0.034, 0.026) + (hp - 0.5) * vec2(0.020, 0.016);
  tilt.y -= lit * 0.030;
  float ink = 0.0, shade = 1.0, rough = 0.085;

  float fine = smoothstep(9.0, 30.0, lod);
  if (fine > 0.0) {
    Door o = doorFace(l0, fp, id, h, id == uHole ? uKey : 0.0);
    tilt += o.tilt * fine;
    ink = o.ink * fine;
    shade = mix(1.0, o.shade, fine);
    rough = mix(rough, o.rough, fine);
  }

  vec3 n = normalize(vec3(tilt.x, -tilt.y, 1.0));
  vec3 v = normalize(uCam - vPos);

  float stain = textureLod(uNoise, q * vec2(0.0021, 0.0037), max(0.0, log2(fp.x * 0.0021 * 256.0))).g;
  float wear = textureLod(uNoise, q * 0.031 + 0.37, max(0.0, log2(fp.x * 0.031 * 256.0))).g;
  float age = clamp(0.20 + 0.45 * (h.y - 0.5) * loose + 0.9 * (stain - 0.5) + 0.4 * (wear - 0.5), 0.0, 1.0);

  vec3 metal = brass(n, v, rough, age);
  metal *= shade * (0.92 + 0.16 * h.x * loose + 0.22 * (stain - 0.5));
  metal *= 1.0 + spelled * (-0.40 + 2.1 * lit);
  if (paint > 0.0) {
    /* old cream paint: flat where the brass is shiny, a little worn, and lit by the same lamps */
    vec3 cream = vec3(1.42, 1.06, 0.52) * (0.44 + 1.05 * dot(metal, vec3(0.3, 0.5, 0.2))) * (0.93 + 0.14 * h.x);
    metal = mix(metal * (1.0 - 0.22 * w1), cream, paint * (0.80 + 0.20 * smoothstep(0.34, 0.56, wear)));
  } else metal *= 1.0 - 0.22 * w1;

  metal = mix(metal, vec3(0.008, 0.005, 0.003), ink);

  vec3 frame = vec3(0.050, 0.030, 0.014) * (0.5 + 1.8 * lamps(reflect(-v, vec3(0.0, 0.0, 1.0)), 0.2));
  vec3 seam = vec3(0.010, 0.0065, 0.0035);
  float between = mix(1.0, smoothstep(0.0, 1.0, inside), smoothstep(2.0, 6.0, lod));
  vec3 col = mix(mix(frame, seam, between * inside), metal, door) * blind(vPos);

  vec2 rin = step(uRegion.xy, q) * step(q, uRegion.zw);
  float chosen = rin.x * rin.y;
  col *= mix(1.0, mix(uAround, 1.06 + 0.22 * uGlow, chosen), uDim);

  float grit = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  outColor = vec4(film(col) + grit / 255.0, 1.0);
}
`;

export const doorVertex = /* glsl */ `
out vec3 vPos;
out vec2 vAt;
out mat3 vTurn;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vPos = w.xyz;
  vAt = vec2(position.x + 0.85, 0.5 - position.y);
  vTurn = mat3(modelMatrix);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const doorFragment = /* glsl */ `
${common}
in vec3 vPos;
in vec2 vAt;
in mat3 vTurn;
out vec4 outColor;
uniform ivec2 uHole;
uniform float uGlow;
void main() {
  vec2 fp = max(fwidth(vAt), vec2(1e-4));
  vec2 g;
  float d = roundBox(vAt - S * 0.5, S * 0.5 - 0.035, 0.05, g);
  if (d > 0.0) discard;
  vec2 h = hash2(uHole);
  Door o = doorFace(vAt, fp, uHole, h, uKey);
  vec2 tilt = (h - 0.5) * vec2(0.060, 0.050) + o.tilt;
  vec3 n = normalize(vTurn * normalize(vec3(tilt.x, -tilt.y, 1.0)));
  vec3 v = normalize(uCam - vPos);
  vec3 metal = brass(n, v, o.rough, clamp(0.20 + 0.45 * (h.y - 0.5), 0.0, 1.0)) * o.shade * (0.92 + 0.16 * h.x);
  outColor = vec4(film(mix(metal * (1.06 + 0.22 * uGlow), vec3(0.008, 0.005, 0.003), o.ink) * blind(vPos)), 1.0);
}
`;

export const cardVertex = /* glsl */ `
out vec2 vAt;
out vec3 vPos;
void main() {
  vAt = vec2(uv.x, 1.0 - uv.y);
  vec4 w = modelMatrix * vec4(position, 1.0);
  vPos = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const cardFragment = /* glsl */ `
${common}
in vec2 vAt;
in vec3 vPos;
out vec4 outColor;
uniform ivec2 uHole;
void main() {
  vec2 p = vec2((vAt.x - 0.5) * 4.786, vAt.y - 0.5);
  const float adv = 0.44, gapMid = 0.26;
  float x = p.x + adv * 3.0 + gapMid * 0.5;
  float shift = x > adv * 3.0 + gapMid * 0.5 ? gapMid : 0.0;
  bool between3 = x > adv * 3.0 && x < adv * 3.0 + gapMid;
  float k = floor((x - shift) / adv);
  float m = 0.0;
  if (k >= 0.0 && k < 6.0 && !between3) {
    vec2 at = vec2((x - shift - (k + 0.5) * adv) / 0.75 + 0.5, p.y + 0.5);
    m = glyph(digitOf(uHole, int(k)), at, max(0.0, log2(max(fwidth(p.x), fwidth(p.y)) * 256.0)));
  }
  vec3 paper = vec3(0.68, 0.64, 0.55) * (0.92 + 0.10 * vAt.x);
  outColor = vec4(film(mix(paper, vec3(0.010, 0.008, 0.006), m) * mix(vec3(1.0), blind(vPos), 0.55)), 1.0);
}
`;
