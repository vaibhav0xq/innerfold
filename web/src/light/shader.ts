export const vertex = `#version 300 es
uniform vec4 uSpan;
out vec2 q;
void main() {
  vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  q = mix(uSpan.xz, uSpan.yw, p);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

/**
 * The photo comes in layers: daylight, sun, light of the phone and how high every pixel lies. From the height we know
 * the exact spot in the room, and from the spot which slat of the blind the sun has to pass to get there.
 */
export const fragment = `#version 300 es
precision highp float;
in vec2 q;
out vec4 colour;

uniform sampler2D uFill1, uFill0, uSun1, uSun0, uHigh1, uHigh0, uGlow, uFace, uPerson;
uniform vec4 uFrame, uPart, uTops;
uniform vec3 uEye, uRight, uUp, uBack, uSide, uAcross, uSunny, uSky;
uniform float uTall, uSwap, uOpen, uGlowing, uLens, uLit, uFaces;
uniform vec2 uDrift, uEnds;
uniform vec3 uFacing;
uniform vec4 uGuest;
uniform mat3 uScreen;

float hash(float n) { return fract(sin(n * 91.7) * 43758.5); }

/* light that gets through between the slats, with the soft edge a real sun gives */
float slats(float s) {
  float x = s / 0.5;
  float i = floor(x);
  float f = x - i;
  float gap = uOpen * (1.0 + (hash(i) - 0.5) * 0.09) + (hash(i + 7.0) - 0.5) * 0.02 * uOpen;
  float at = 0.5 + (hash(i + 3.0) - 0.5) * 0.03;
  float k = 0.042;
  return smoothstep(at - gap * 0.5 - k, at - gap * 0.5 + k, f) - smoothstep(at + gap * 0.5 - k, at + gap * 0.5 + k, f);
}
float bar(float t, float at, float w, float k) { return smoothstep(at - w - k, at - w + k, t) - smoothstep(at + w - k, at + w + k, t); }

/* the film curve that turns light into a picture */
vec3 film(vec3 c) {
  c = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c / 0.6;
  c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
  return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c, 0.0, 1.0);
}

/* 1 where the second box lies on the first one */
vec2 inBox(vec2 uv) { return (uv - uPart.xy) / uPart.zw; }
bool inside(vec2 at) { return all(greaterThan(at, vec2(0.0))) && all(lessThan(at, vec2(1.0))); }

float highAt(vec2 uv) {
  vec2 at = (uv - uTops.xy) / uTops.zw;
  if (!inside(at)) return 0.0;
  return uSwap > 0.5 ? texture(uHigh0, at).r : texture(uHigh1, at).r;
}

/* how much sun reaches a pixel that lies this high. y is the shadow of the person alone */
vec2 sunAt(float high) {
  vec3 ray = uRight * q.x * uLens + uUp * q.y * uLens - uBack;
  vec3 spot = uEye + ray * ((high * uTall - uEye.y) / ray.y);
  float s = dot(spot - vec3(1.0, 0.0, 0.0), uAcross) + uDrift.y;
  float t = dot(spot - vec3(1.0, 0.0, 0.0), uSide) + uDrift.x;
  float through = slats(s);
  through *= 1.0 - 0.7 * bar(t, -2.35, 0.016, 0.03) - 0.7 * bar(t, 2.6, 0.016, 0.03);
  /* the blind covers only a part of the window and the words lie in the open part */
  through = mix(through, min(1.0, uOpen * 4.0), max(smoothstep(uEnds.x - 0.05, uEnds.x + 0.05, t), 1.0 - smoothstep(uEnds.y - 0.05, uEnds.y + 0.05, s)));
  /* someone steps in front of it */
  vec2 body = (vec2(t, s) - uGuest.xy) / uGuest.z;
  float shade = uGuest.w > 0.0 ? texture(uPerson, vec2(body.x + 0.5, 0.5 - body.y)).r * uGuest.w : 0.0;
  return vec2(through * (1.0 - shade), shade);
}

void main() {
  vec2 uv = clamp(vec2((q.x - uFrame.x) / (uFrame.y - uFrame.x), (uFrame.w - q.y) / (uFrame.w - uFrame.z)), 0.0005, 0.9995);
  vec3 fill = texture(uFill1, uv).rgb;
  vec3 sun = texture(uSun1, uv).rgb;
  vec2 at = inBox(uv);
  if (uSwap > 0.0 && inside(at)) {
    fill = mix(fill, texture(uFill0, at).rgb, uSwap);
    sun = mix(sun, texture(uSun0, at).rgb, uSwap);
  }

  /* on an edge a pixel shows a bit of the box and a bit of the table. Both get their own light and are mixed, or the edge looks dotted */
  vec2 e = 0.25 / vec2(textureSize(uFill1, 0));
  vec4 h = vec4(highAt(uv - e), highAt(uv + vec2(e.x, -e.y)), highAt(uv + vec2(-e.x, e.y)), highAt(uv + e));
  float low = min(min(h.x, h.y), min(h.z, h.w));
  float top = max(max(h.x, h.y), max(h.z, h.w));
  vec2 light;
  if (top - low < 0.03) light = sunAt(dot(h, vec4(0.25)));
  else light = mix(sunAt(low), sunAt(top), dot(step(vec4((low + top) * 0.5), h), vec4(0.25)));
  float through = light.x;
  float shade = light.y;

  vec3 c = fill * uSky * (1.0 - 0.28 * shade) + sun * uSunny * through;
  c += texture(uGlow, uv).rgb * uGlowing;

  /* the screen of the phone shows the real wallet */
  vec3 on = uScreen * vec3(uv, 1.0);
  vec2 g = on.xy / on.z;
  const vec2 glass = vec2(0.738, 1.598);
  vec2 d = abs((g - 0.5) * glass) - glass * 0.5 + 0.098;
  float edge = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 0.098;
  float shown = 1.0 - smoothstep(-fwidth(edge), 0.0, edge);
  if (shown > 0.0) {
    g = clamp(g, 0.002, 0.998);
    vec3 a = texture(uFace, vec2((uFacing.x + g.x) / uFaces, g.y)).rgb;
    vec3 b = texture(uFace, vec2((uFacing.y + g.x) / uFaces, g.y)).rgb;
    c = mix(c, fill * uSky * 0.5 + sun * uSunny * through * 0.5 + mix(a, b, uFacing.z) * uLit, shown);
  }

  c = film(c * 0.8);
  c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  colour = vec4(c, 1.0);
}`;
