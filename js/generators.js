// Generators: pictures made by a shader instead of read from a video. A deck loaded with one
// behaves like a deck with a clip: the generator is drawn into the deck's source texture, so
// every deck look, the crossfader and the master chain apply to it unchanged.
//
// Each generator is the body of `vec3 gen(vec2 uv, vec2 p)`:
//   uv  0..1 over the picture, y up
//   p   centred, y from -1 to 1, x scaled by the aspect ratio
// with the uniforms time (seconds, runs at the deck's speed, stops on pause), a, b, c (the deck's
// three generator sliders, 0..1, 0.5 in the middle), size (pixels) and, for one that draws a
// picture, img / imgSize / hasImg. `params` names the three sliders; `uses` says which picture
// the stage hands over: 'text' the deck's own text, 'logo' the drawing from drawLogo.
//
// `extra` lists further settings a generator has beyond the three sliders: { key, label, type,
// default, ... } with type float (min, max), bool, long (values, labels), color ('#rrggbb') or
// point (two numbers, min and max each). Each is a uniform of the name `key` in the shader (float,
// bool, int, vec4, vec2) and a row under the three sliders on the deck; the deck keeps its value
// as the param `g_<key>` (a point as `g_<key>X` and `g_<key>Y`).
// `group: 'colour'` marks a setting that is about colour: on the deck shape and motion are listed
// first and colour after, and the third of the three sliders, always the colour, heads that part.

import { ISF_GENERATORS } from './generators-isf.js';
import { MILK_PRESETS } from './milkdrop-presets.js';
import { GAMES, HUD_EXTRA, PS1_EXTRA, gameThumb } from './games.js';

export const GEN_DEFAULTS = { genA: 0.5, genB: 0.5, genC: 0.5, genText: 'VJ ELATO' };

const HEAD = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform float time, a, b, c;
uniform vec2 size;
uniform sampler2D img;
uniform vec2 imgSize;
uniform float hasImg;
uniform vec3 camPos;               // the flight generator's camera (flight.js): where it is,
uniform mat3 camRot;               // its right, up and forward as columns,
uniform float camFade;             // and the white of a crash, 0..1
uniform vec4 hills;                // its hills (flight.js hillShape): height, size, roughness, water level
const float PI = 3.14159265;
float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, w = 0.5;
  for (int i = 0; i < 4; i++) { v += w * noise(p); p = p * 2.03 + 17.1; w *= 0.5; }
  return v;
}
vec3 hsv(float h, float s, float v) {
  vec3 k = clamp(abs(fract(h + vec3(0.0, 2.0, 1.0) / 3.0) * 6.0 - 3.0) - 1.0, 0.0, 1.0);
  return v * mix(vec3(1.0), k, s);
}
float tri(float t) { float f = fract(t); return f < 0.5 ? f * 4.0 - 1.0 : 3.0 - f * 4.0; }   // -1..1..-1
float genOutA = 1.0;               // a generator that is see-through in places (a game, \`alpha\`) sets it in gen()
`;
const TAIL = `
void main() {
  vec2 p = (vUv * 2.0 - 1.0) * vec2(size.x / size.y, 1.0);
  vec3 col = clamp(gen(vUv, p), 0.0, 1.0);
  o = vec4(col, clamp(genOutA, 0.0, 1.0));
}`;

export const GENERATORS = [
  {
    id: 'plasma', title: 'Plasma', sub: 'rolling colour waves', params: ['scale', 'warp', 'colour'],
    extra: [{ key: 'xSat', group: 'colour', label: 'saturation', type: 'float', min: 0, max: 1, default: 0.85 }],
    body: `vec3 gen(vec2 uv, vec2 p) {
  vec2 q = p * mix(1.5, 9.0, a);
  float t = time * 0.6;
  q += b * 2.0 * vec2(sin(q.y * 0.7 + t), cos(q.x * 0.6 - t * 0.8));
  float v = sin(q.x + t) + sin(q.y * 1.3 - t * 1.2) + sin((q.x + q.y) * 0.7 + t * 0.7)
          + sin(length(q - 2.0 * vec2(sin(t * 0.5), cos(t * 0.4))) * 1.5 - t);
  v *= 0.25;
  return hsv(fract(v * 0.6 + c + time * 0.02), xSat, 0.55 + 0.45 * sin(v * PI * 2.0));
}`,
  },
  {
    id: 'tunnel', title: 'Tunnel', sub: 'chequered tube flying past', params: ['segments', 'twist', 'colour'],
    extra: [{ key: 'xRings', label: 'rings', type: 'float', min: 1, max: 12, default: 4 }],
    body: `vec3 gen(vec2 uv, vec2 p) {
  float r = length(p) + 1e-3, ang = atan(p.y, p.x);
  float z = 0.5 / r + time * 0.8;
  float n = 2.0 * floor(mix(2.0, 9.0, a));                 // even, so the seam at the left keeps the chequer
  float u = (ang / (2.0 * PI) + 0.5) * n + (b - 0.5) * 6.0 * z;
  float chk = mod(floor(u) + floor(z * xRings), 2.0);
  return hsv(fract(c + z * 0.03), 0.7, mix(0.12, 1.0, chk)) * smoothstep(0.02, 0.6, r);
}`,
  },
  {
    id: 'starfield', title: 'Starfield', sub: 'stars rushing out of the middle', params: ['density', 'streaks', 'colour'],
    extra: [{ key: 'xSize', label: 'star size', type: 'float', min: 0.02, max: 0.2, default: 0.07 }],
    body: `vec3 gen(vec2 uv, vec2 p) {
  vec3 col = vec3(0.0);
  vec2 dir = normalize(p + 1e-4);
  for (float i = 0.0; i < 6.0; i++) {
    float z = fract(i / 6.0 + time * 0.12);
    vec2 q = p * mix(18.0, 0.6, z) * mix(0.6, 2.0, a) + i * 37.3;
    vec2 id = floor(q), f = fract(q) - 0.5;
    float h = hash(id);
    vec2 v = f - (vec2(hash(id + 3.1), hash(id + 7.7)) - 0.5) * 0.6;
    float d = length(vec2(dot(v, dir) / (1.0 + b * 8.0 * z), dot(v, vec2(-dir.y, dir.x))));
    float star = smoothstep(xSize, 0.0, d) * step(0.55, h);
    col += star * smoothstep(0.0, 0.15, z) * smoothstep(1.0, 0.8, z) * mix(vec3(1.0), hsv(fract(h * 7.0), 0.7, 1.0), c);
  }
  return col;
}`,
  },
  {
    id: 'grid', title: 'Grid', sub: 'floor and ceiling of lines moving towards you', params: ['density', 'horizon', 'colour'],
    extra: [{ key: 'xGlow', label: 'horizon glow', type: 'float', min: 0, max: 1.5, default: 0.45 }],
    body: `vec3 gen(vec2 uv, vec2 p) {
  float y = p.y - mix(-0.6, 0.6, b);
  float d = abs(y) + 1e-3;
  vec2 g = vec2(p.x / d, 1.0 / d + time * 1.5) * mix(0.5, 3.0, a);
  vec2 f = abs(fract(g) - 0.5);
  vec2 l = 1.0 - smoothstep(vec2(0.0), fwidth(g) * 1.5 + 0.02, f);
  float line = max(l.x, l.y) * min(1.0, d * 2.5);
  return hsv(c, 0.8, 1.0) * line + hsv(fract(c + 0.12), 0.9, 1.0) * xGlow * exp(-d * 7.0);
}`,
  },
  {
    id: 'bars', title: 'Colour bars', sub: 'test card with a grey ramp and a sweep', params: ['drift', 'steps', 'colour'],
    body: `vec3 bar(float i) {          // white, yellow, cyan, green, magenta, red, blue
  float v = 7.0 - mod(i, 7.0);
  return 0.75 * vec3(step(2.0, mod(v, 4.0)), step(4.0, v), mod(v, 2.0));
}
vec3 gen(vec2 uv, vec2 p) {
  float i = floor(fract(uv.x + (a - 0.5) * time * 0.5) * 7.0);
  vec3 col;
  if (uv.y > 0.33) col = bar(i);
  else if (uv.y > 0.25) col = bar(6.0 - i);
  else if (uv.y > 0.1) { float n = floor(mix(2.0, 32.0, b)); col = vec3(floor(uv.x * n) / (n - 1.0)); }
  else col = vec3(step(abs(fract(uv.x - time * 0.25) - 0.5), 0.02));
  return mix(vec3(dot(col, vec3(0.299, 0.587, 0.114))), col, c * 2.0);
}`,
  },
  {
    id: 'nebula', title: 'Nebula', sub: 'drifting clouds of gas with stars', params: ['scale', 'swirl', 'colour'],
    extra: [{ key: 'xStars', label: 'stars', type: 'float', min: 0, max: 1, default: 0.3 }],
    body: `vec3 gen(vec2 uv, vec2 p) {
  vec2 q = p * mix(0.8, 3.5, a);
  float t = time * 0.05;
  vec2 w = vec2(fbm(q + t), fbm(q + vec2(5.2, 1.3) - t));
  float n = fbm(q + (0.5 + b * 3.0) * w + t);
  vec3 col = hsv(fract(c + 0.15 * w.x + n * 0.3), 0.75, 1.0) * pow(n, 2.2) * 2.2;
  col += hsv(fract(c + 0.5), 0.5, 1.0) * pow(w.y, 4.0) * 0.8;
  col += step(1.0 - 0.01 * xStars, hash(floor(uv * size / 3.0))) * (1.0 - n);
  return col;
}`,
  },
  {
    id: 'fractalgrid', title: 'Fractal grid', sub: 'squares that split into squares and flicker', params: ['depth', 'density', 'colour'],
    body: `vec3 gen(vec2 uv, vec2 p) {
  vec2 q = uv * vec2(size.x / size.y, 1.0) * mix(2.0, 6.0, b);
  vec2 id = floor(q), f = fract(q);
  float depth = floor(mix(1.0, 5.0, a) + 0.5);
  for (float i = 0.0; i < 5.0; i++) {
    if (i >= depth) break;
    if (hash(id + i * 17.0 + floor(time * 0.3 + hash(id + 1.7) * 4.0)) < 0.45) break;
    f *= 2.0; vec2 s = floor(f); f -= s; id = id * 2.0 + s + 13.0;
  }
  float h = hash(id + 3.0);
  float on = step(0.5, hash(id + floor(time * 0.7 + h * 5.0)));
  float edge = min(min(f.x, f.y), min(1.0 - f.x, 1.0 - f.y));
  return hsv(fract(c + h * 0.25), 0.7, mix(0.1, 1.0, on * (0.4 + 0.6 * h))) * smoothstep(0.0, 0.05, edge);
}`,
  },
  {
    // after a liquid light show: oil in coloured water between two sheets of glass on a projector. Drops of oil are
    // a field of soft discs that run together where they meet (one to a cell of a grid, each wandering round its
    // own spot); a second, finer set lies over it as bubbles or as dark ink. The wash under them is slow smoke.
    id: 'liquid', title: 'Liquid light', sub: 'oil and ink drifting, as in a liquid light show', params: ['scale', 'flow', 'colour'],
    extra: [{ key: 'xInk', label: 'ink', type: 'float', min: 0, max: 1, default: 0.4 },
            { key: 'xTear', label: 'tear', type: 'float', min: 0, max: 1, default: 0 }],
    body: `float drops(vec2 q, float t, float seed) {
  vec2 id = floor(q), f = q - id;
  float v = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j)), n = id + g + seed;
    float h = hash(n);
    if (h < 0.42) continue;                                     // some cells hold no drop
    vec2 at = g + 0.5 + 0.34 * sin(t * (0.7 + vec2(hash(n + 3.1), hash(n + 7.7))) + 6.283 * vec2(hash(n + 1.3), hash(n + 9.2)));
    float r = 0.13 + 0.25 * hash(n + 5.3);
    vec2 d = f - at;
    v += r * r / (dot(d, d) + 0.0004);
  }
  return v;
}
vec3 gen(vec2 uv, vec2 p) {
  if (xTear > 0.0) {                                           // the picture torn sideways in zigzags, as a signal bent by hand
    float where = smoothstep(0.72 - 0.3 * xTear, 0.85, noise(vec2(p.y * 1.4 - time * 0.35, 3.0)));          // in bands that wander up the picture
    p.x += xTear * 0.55 * where * tri(p.y * mix(2.0, 7.0, noise(vec2(p.y * 1.3, time * 0.5))) + time * 1.1);
  }
  float t = time * 0.5;
  vec2 q = p * mix(1.0, 4.5, a);
  vec2 w = vec2(fbm(q * 0.6 + t * 0.2), fbm(q * 0.6 + vec2(5.2, 1.3) - t * 0.2)) - 0.5;
  vec2 d = q + w * (0.1 + 0.9 * b) + vec2(0.0, t * 0.08);          // the drops are pushed about only a little, or they stop being round
  q += w * (0.3 + 3.0 * b);
  float big = drops(d, t, 0.0), fine = drops(d * 1.8 + 11.0, t * 1.3, 7.0);
  float smoke = fbm(q * 0.8 - w * 1.5 + t * 0.1);
  float h0 = c + 0.38;                                         // the middle of the slider: pinks and violets
  vec3 col = mix(hsv(fract(h0), 0.7, 1.0), hsv(fract(h0 + 0.14), 0.85, 0.95), smoothstep(0.35, 0.65, smoke));
  col = mix(col, vec3(1.0, 0.93, 0.96), smoothstep(0.62, 0.8, smoke) * 0.7);
  float in1 = smoothstep(0.92, 1.08, big);
  vec3 oil = hsv(fract(h0 - 0.14 + 0.05 * w.x), 0.4, 1.0);
  col = mix(col, oil, in1 * 0.85);
  col *= 1.0 - 0.16 * in1 * (1.0 - smoothstep(1.0, 1.9, big));                    // the darker ring just inside a drop's edge
  col += vec3(1.0, 0.9, 1.0) * 0.45 * exp(-abs(big - 1.0) * 14.0);              // and the bright line of the edge itself
  col += 0.12 * smoothstep(2.5, 7.0, big);
  float in2 = smoothstep(0.95, 1.1, fine) * (1.0 - 0.6 * in1 * (1.0 - xInk));
  vec3 ink = mix(mix(col, vec3(1.0), 0.45), hsv(fract(h0 - 0.26), 0.85, 0.16), smoothstep(0.05, 0.6, xInk));          // bubbles of air, or drops of dark ink
  col = mix(col, ink, in2 * mix(0.8, 0.95, xInk));
  col += vec3(0.9, 0.95, 1.0) * 0.3 * exp(-abs(fine - 1.0) * 18.0);
  return col * (0.82 + 0.18 * smoothstep(1.6, 0.4, length(p)));
}`,
  },
  {
    // a ride along a rail of light through the dark: a flat track seen from just above it, winding ahead, with
    // sleepers ticking past, hoops to fly through and streaks of light running out from where the track vanishes.
    // The track is a plane: a pixel below the horizon is at depth 1 / (horizon - y), and the track's middle at that
    // depth lies off to the side by rbend; the camera's own place and heading are taken out, so it always rides the rail.
    id: 'rail', title: 'Light rail', sub: 'a ride along a rail of light through the dark', params: ['speed', 'bends', 'colour'],
    extra: [{ key: 'xHoops', label: 'hoops', type: 'float', min: 0, max: 1, default: 0.5 },
            { key: 'xSides', label: 'hoop sides', type: 'float', min: 3, max: 9, default: 6 },
            { key: 'xStreaks', label: 'streaks', type: 'float', min: 0, max: 1, default: 0.5 }],
    body: `float rbend(float s) { return sin(s * 0.11) + 0.6 * sin(s * 0.047 + 1.7); }
vec3 gen(vec2 uv, vec2 p) {
  float T = time * mix(3.0, 18.0, a), kc = b * b * 2.4, hor = 0.14;
  float base = rbend(T), slope = (rbend(T + 0.5) - base) * 2.0;
  float lean = kc * slope * 0.9, cs = cos(lean), sn = sin(lean);
  p = vec2(p.x * cs - p.y * sn, p.x * sn + p.y * cs);                          // the camera leans into the bend
  vec2 v = p - vec2(-kc * slope, hor);                                         // from where the track vanishes
  float r = length(v), ang = atan(v.y, v.x);
  vec3 col = hsv(fract(c + 0.28), 0.8, 1.0) * 0.3 * exp(-r * 2.4) + vec3(1.0) * 0.5 * exp(-r * 14.0);
  if (xStreaks > 0.0) {                                                        // streaks of light rushing outwards
    float n = 70.0, sid = floor(ang / 6.2832 * n), af = fract(ang / 6.2832 * n), h = hash(vec2(sid, 1.0));
    float along = fract(r * (0.4 + 0.5 * h) - T * 0.035 * (0.5 + h) + h * 7.0);
    float on = step(1.0 - 0.45 * xStreaks, hash(vec2(sid, 3.0)));
    col += hsv(fract(c + 0.8 + 0.25 * h), 0.65, 1.0) * on * smoothstep(0.0, 0.3, along) * smoothstep(0.6, 0.3, along)
         * smoothstep(0.5, 0.15, abs(af - 0.5)) * smoothstep(0.08, 0.6, r) * 0.7;
  }
  vec3 edge = hsv(fract(c), 0.75, 1.0), mid = hsv(fract(c + 0.33), 0.8, 1.0);  // the middle of the slider: cyan rails, a magenta middle
  if (p.y < hor - 0.003) {
    float z = 1.0 / (hor - p.y), x = p.x * z - kc * (rbend(T + z) - base - slope * z);
    float fade = exp(-z * 0.03), px = 1.5 / size.y * z;
    float on = smoothstep(1.06 + px, 1.06 - px, abs(x));
    float bar = smoothstep(0.1, 0.04, abs(fract((z + T) * 0.35) - 0.5)) * smoothstep(0.9, 0.5, abs(x));
    vec3 g = hsv(fract(c + 0.2), 0.7, 0.1) * (0.6 + 0.4 * cos(x * 3.1)) + mid * bar * 0.55;
    float t = 0.006 * z + 0.012;
    g += edge * (pow(t / (abs(abs(x) - 1.0) + t), 1.6) * 1.6) + mid * pow(t / (abs(abs(x) - 0.36) + t), 2.0) * 0.9;
    col = mix(col, g, on) * 1.0 + edge * 0.25 * exp(-abs(abs(x) - 1.0) * 1.2) * (1.0 - on);
    col *= mix(1.0, fade, on) ; col += hsv(fract(c + 0.28), 0.6, 1.0) * (1.0 - fade) * 0.25 * on;
  }
  if (xHoops > 0.0) {
    float S = mix(70.0, 16.0, xHoops), seg = 6.2832 / floor(xSides + 0.5);
    for (int k = 0; k < 6; k++) {
      float zk = (float(k) + 1.0) * S - mod(T, S), n = floor(T / S) + float(k);
      vec2 at = vec2(kc * (rbend(T + zk) - base - slope * zk), 0.0) / zk + vec2(0.0, hor + 1.3 / zk);
      vec2 d = p - at;
      float a2 = atan(d.x, d.y) + n * 0.9, pd = cos(floor(0.5 + a2 / seg) * seg - a2) * length(d);
      float rad = 2.6 / zk, th = 0.0025 + 0.05 / zk;
      col += hsv(fract(c + 0.62 + 0.09 * n), 0.75, 1.0) * pow(th / (abs(pd - rad) + th), 1.5) * exp(-zk * 0.02) * smoothstep(0.3, 1.5, zk) * 1.3;
    }
  }
  return col;
}`,
  },
  {
    // op art: black and white rings with torn, toothed edges, running out of the middle (or into it) without end.
    // The rings are bands of the logarithm of the radius, so each is the one inside it grown larger and the picture
    // can zoom for ever; the teeth are a zigzag of noise along the angle, folded so the picture is the same in every
    // sector and its mirror. With the fringe up, a band is lit from one colour through white to its opposite.
    id: 'teeth', title: 'Toothed rings', sub: 'rings with torn edges pulling into the middle, an optical illusion', params: ['rings', 'teeth', 'colour'],
    extra: [{ key: 'xFold', label: 'symmetry', type: 'float', min: 1, max: 12, default: 8 },
            { key: 'xFlow', label: 'flow', type: 'float', min: -1, max: 1, default: 0.4 },
            { key: 'xFringe', label: 'fringe', type: 'float', min: 0, max: 1, default: 0.5, group: 'colour' }],
    body: `vec3 gen(vec2 uv, vec2 p) {
  float r = length(p) + 1e-4, n = floor(xFold + 0.5);
  float u = abs(fract(atan(p.y, p.x) / 6.2832 * n) - 0.5) * 2.0;              // 0..1 across half a sector, and back
  float dens = mix(1.2, 5.0, a) * (1.0 + 0.25 * sin(time * 0.23));            // the rings breathe: now few and broad, now many
  float s = log(r) * dens - time * xFlow * 1.2;
  float ring = floor(s);
  float fr = mix(30.0, 110.0, b) / (5.0 * n);                                  // about as many teeth round the ring whatever the symmetry
  float j = noise(vec2(u * fr, s * 0.12 + time * 0.1)) + 0.5 * noise(vec2(u * fr * 2.3 + 9.0, s * 0.2 - time * 0.07));
  j = abs(fract(j * 2.5) - 0.5) * 2.0;                                         // noise folded into sharp teeth
  j *= 0.35 + 0.65 * noise(vec2(u * fr * 0.4 + 3.0, s * 0.3 + time * 0.2));   // some long, some short
  float q = s + (0.06 + 0.42 * b) * j, w = fwidth(q) * 1.2 + 0.002;
  float f = fract(q);
  float lit = smoothstep(0.0, w, f) * smoothstep(0.5 + w, 0.5, f);
  lit = mix(lit, 0.5, smoothstep(0.25, 0.6, w));                               // the very middle, where rings are finer than a pixel
  vec3 col = vec3(lit);
  if (xFringe > 0.0) {                                                         // one colour bleeding in at a band's inner edge, another at the outer, white between
    float e = 0.15 + 0.6 * xFringe, x = clamp(f * 2.0, 0.0, 1.0);
    vec3 band = mix(hsv(fract(c + 0.58), 0.95, 1.0), vec3(1.0), smoothstep(0.0, e, x));
    band = mix(band, hsv(fract(c + 0.83), 0.95, 0.7), smoothstep(1.0 - e, 1.0, x));
    col = band * lit * mix(1.0, smoothstep(0.0, 0.3, x) * smoothstep(1.0, 0.7, x), xFringe);
  }
  return col;
}`,
  },
  {
    // the wireframe gecko (gecko.js): the stage draws it on a canvas from the generator's clock, the shader shows
    // that picture, white as drawn, with a halo in the slider's colour.
    id: 'gecko', title: 'Wireframe gecko', sub: 'a gecko of wires and nodes walking, the camera circling it', params: ['pace', 'wobble', 'colour'], uses: 'gecko',
    extra: [{ key: 'xZoom', label: 'distance', type: 'float', min: 0.3, max: 2, default: 0.6 },
            { key: 'xOrbit', label: 'orbit', type: 'float', min: -0.2, max: 0.2, default: 0.03 },
            { key: 'xElev', label: 'height', type: 'float', min: 0, max: 80, default: 28 },
            { key: 'xTongue', label: 'tongue', type: 'bool', default: true },
            { key: 'xGlow', label: 'glow', type: 'float', min: 0, max: 1, default: 0.5, group: 'colour' }],
    body: `vec3 gen(vec2 uv, vec2 p) {
  if (hasImg < 0.5) return vec3(0.0);
  float v = texture(img, uv).r, halo = 0.0;
  if (xGlow > 0.0) {
    vec2 px = size.y / 360.0 / imgSize;
    for (int i = 0; i < 12; i++) {
      float an = float(i) * 2.399963, r = 1.5 + 1.1 * float(i);          // twelve taps on a spiral
      halo += texture(img, uv + vec2(cos(an), sin(an)) * r * px).r;
    }
    halo /= 12.0;
  }
  return vec3(v) + hsv(fract(c), 0.85, 1.0) * halo * xGlow * 2.0;
}`,
  },
  {
    // the lit front of a building: rows of LED pixels, a new colour spreading along every row from a place of its own
    // until the whole sign has turned, then the next colour. Every eighth colour is white, the one before it a rainbow.
    id: 'ledsign', title: 'LED sign', sub: 'rows of LED pixels on a shop front, one colour after another spreading along them', params: ['rows', 'pace', 'colour'],
    extra: [{ key: 'xPixels', label: 'pixels in a row', type: 'float', min: 12, max: 140, default: 60 },
            { key: 'xSnake', label: 'one strip', type: 'bool', default: false },
            { key: 'xGlow', label: 'glow', type: 'float', min: 0, max: 1, default: 0.5, group: 'colour' }],
    body: `vec3 signCol(float k, float u) {
  float i = mod(k, 8.0);
  if (i > 6.5) return vec3(1.0, 0.97, 0.9);
  if (i > 5.5) return hsv(fract(c + u * 0.7 + k * 0.13), 0.85, 1.0);
  float h = i < 0.5 ? 0.42 : i < 1.5 ? 0.15 : i < 2.5 ? 0.99 : i < 3.5 ? 0.8 : i < 4.5 ? 0.63 : 0.5;
  return hsv(fract(h + c - 0.5), 0.9, 1.0);
}
vec3 gen(vec2 uv, vec2 p) {
  float rows = floor(mix(3.0, 16.0, a) + 0.5), cols = floor(xPixels + 0.5);
  float band = 0.62;                                             // the rows take this share of the height, the rest is dark front
  float y = (uv.y - 0.5) / band + 0.5;
  vec2 g = vec2(uv.x * cols, y * rows), id = floor(g), f = g - id;
  float T = time * mix(0.12, 0.9, b), k = floor(T), ph = T - k;
  float u = (id.x + 0.5) / cols, turned;
  if (xSnake) {                                                  // one strip laid to and fro: the colour runs its whole length
    float along = (id.y + (mod(id.y, 2.0) < 0.5 ? u : 1.0 - u)) / rows;
    turned = step(along, ph * 1.25);
  } else {                                                       // every row from its own spot, at its own speed, both ways
    float at = hash(vec2(id.y, k) + 3.7), sp = 0.9 + 1.3 * hash(vec2(id.y, k) + 9.1), wait = 0.25 * hash(vec2(id.y, k) + 5.5);
    turned = step(abs(u - at), max(ph - wait, 0.0) * sp);
    turned = max(turned, step(0.985, hash(id + k * 7.3)) * step(0.1, ph));          // a few pixels ahead of the rest
  }
  vec3 led = mix(signCol(k - 1.0, u), signCol(k, u), turned);
  led *= 0.82 + 0.18 * hash(id + 2.2);                           // no two pixels quite alike
  float inside = step(0.0, y) * step(y, 1.0);
  vec2 q = abs(f - 0.5);
  float px = cols / size.x, lit = smoothstep(0.42, 0.42 - px * 1.5 - 0.02, q.x) * smoothstep(0.24, 0.2, q.y) * inside;
  float halo = exp(-q.y * q.y * 14.0) * (0.5 + 0.5 * smoothstep(0.5, 0.3, q.x)) * inside;
  return led * (lit + xGlow * 0.3 * halo) + led * xGlow * 0.05 * exp(-abs(y - 0.5) * 3.0);
}`,
  },
  {
    id: 'moire', title: 'Interference', sub: 'two sets of rings crossing into moiré', params: ['pitch', 'spread', 'colour'],
    extra: [{ key: 'xGround', label: 'ground', type: 'color', group: 'colour', default: '#050505' }],
    body: `vec3 gen(vec2 uv, vec2 p) {
  float k = mix(15.0, 90.0, a), t = time * 0.3, sp = mix(0.1, 1.0, b);
  vec2 c1 = sp * vec2(cos(t), sin(t * 1.3)), c2 = sp * vec2(cos(t * 0.7 + 2.0), sin(t * 0.9 + 1.0));
  float v = sin(length(p - c1) * k) + sin(length(p - c2) * k);
  return mix(xGround.rgb, hsv(fract(c + 0.08 * v), 0.65, 1.0), smoothstep(-0.3, 0.3, v));
}`,
  },
  {
    // After a hotel carpet: strips of square tiles, each tile four triangles in greys, some tiles
    // twice the size, on a speckled blue-grey ground that shows between the strips and through
    // holes in them, with black lines down some of the strip edges.
    id: 'rug', title: 'Rug', sub: 'strips of triangle tiles on a speckled ground, sliding and reshuffling', params: ['scale', 'shuffle', 'colour'],
    body: `// both coordinates vary with the column: with one held constant this hash clumps for small whole numbers
bool gapRaw(float i) { return hash(vec2(i + 0.37, i * 0.61 + 7.31)) < 0.3; }
bool gapCol(float i) { return gapRaw(i) && !gapRaw(i - 1.0); }           // ground strips are one column wide, never two side by side
vec3 gen(vec2 uv, vec2 p) {
  vec2 q = p * mix(3.0, 11.0, a);                    // one unit is a small tile
  q.y += time * 0.3;
  // the ground: blotches of two blue-greys, a few light flecks
  vec2 g = q * 11.0;
  float n = noise(g) * 0.65 + noise(g * 2.7 + 9.0) * 0.35;
  vec3 col = mix(hsv(fract(0.57 + c - 0.5), 0.2, 0.56), hsv(fract(0.56 + c - 0.5), 0.09, 0.8), smoothstep(0.46, 0.54, n));
  col = mix(col, hsv(fract(0.58 + c - 0.5), 0.26, 0.42), smoothstep(0.3, 0.26, n));
  float i = floor(q.x);
  vec2 blk = floor(q / 2.0);
  bool hole = hash(vec2(blk.x, floor(blk.y / 2.0)) + 3.3) < 0.1;      // a patch of ground inside a strip, 2 by 4 tiles
  bool wide = !gapCol(blk.x * 2.0) && !gapCol(blk.x * 2.0 + 1.0);
  if (!hole && !gapCol(i)) {
    bool big = wide && hash(blk + 11.0) < 0.3;                         // a tile of twice the size
    vec2 id = big ? blk * 2.0 + 0.5 : floor(q), f = big ? fract(q / 2.0) : fract(q);
    float tri_ = f.y > f.x ? (f.y > 1.0 - f.x ? 0.0 : 1.0) : (f.y > 1.0 - f.x ? 2.0 : 3.0);
    float tick = floor(time * b * b * 2.0 + hash(id + 1.9) * 8.0);     // each tile redraws its shades at its own moment
    float h = hash(id * 1.3 + vec2(tri_ * 17.0 + 0.7, tick * 3.7));
    col = h < 0.07 ? (big ? vec3(0.4, 0.38, 0.37) : vec3(0.07))
        : h < 0.32 ? vec3(0.95, 0.94, 0.92)
        : h < 0.56 ? vec3(0.78, 0.77, 0.76)
        : h < 0.8 ? vec3(0.6, 0.59, 0.58) : vec3(0.52, 0.47, 0.44);
  }
  // a black line down some of the joints between columns, ground or tiles alike
  float j = floor(q.x + 0.5);
  if (hash(vec2(j + 0.81, j * 0.43 + 23.17)) < 0.3 &&!(gapCol(j) && gapCol(j - 1.0))) col = mix(col, vec3(0.05), smoothstep(0.07, 0.04, abs(q.x - j)));
  return col;
}`,
  },
  {
    // Rows of lines, each lifted into peaks in the middle, the nearer hiding the farther:
    // the look of a stacked plot of radio pulses.
    id: 'ridges', title: 'Ridgelines', sub: 'stacked lines with shifting peaks, the near ones hiding the far', params: ['lines', 'height', 'colour'],
    extra: [{ key: 'xGround', label: 'ground', type: 'color', group: 'colour', default: '#000000' }],
    body: `float ridge(float x, float row) {
  float env = exp(-pow(x / 0.5, 2.0) * 1.6);                                  // the peaks crowd the middle
  float n = noise(vec2(x * 7.0 + row * 13.7, time * 0.45 + row * 0.31));
  float m = noise(vec2(x * 19.0 - row * 5.3, time * 0.8 + row));
  return env * (pow(n, 2.2) * 1.5 + m * 0.25) + m * 0.03;
}
vec3 gen(vec2 uv, vec2 p) {
  float n = floor(mix(14.0, 60.0, a)), gap = 1.7 / n, amp = gap * mix(1.0, 7.0, b);
  if (abs(p.x) > 1.25) return xGround.rgb;
  float j0 = floor((p.y + 0.85) / gap), v = 0.0;
  for (float k = 7.0; k >= 0.0; k--) {             // from the nearest row that could reach this pixel, back to its own
    float j = j0 - k;
    if (j < 0.0 || j >= n) continue;
    float top = -0.85 + j * gap + amp * ridge(p.x, j);
    float d = p.y - top;
    if (abs(d) < gap * 0.07 + 1.5 / size.y) { v = 1.0; break; }
    if (d < 0.0) break;                            // under this ridge: hidden
  }
  return mix(xGround.rgb, hsv(c, abs(c - 0.5) * 2.0, 1.0), v);      // white in the middle of the colour slider
}`,
  },
  {
    // A guilloche: one wavy ring drawn many times, each copy a little out of step with the last,
    // so the copies weave into a rosette that turns and breathes.
    id: 'rosette', title: 'Rosette', sub: 'woven rings of petals, turning and breathing', params: ['petals', 'weave', 'colour'],
    extra: [{ key: 'xRings', label: 'rings', type: 'float', min: 2, max: 16, default: 16 }],
    body: `vec3 gen(vec2 uv, vec2 p) {
  float r = length(p), th = atan(p.y, p.x);
  float k = floor(mix(3.0, 14.0, a) + 0.5), spread = mix(0.05, 1.0, b) * 2.0 * PI / k;
  float breathe = 0.28 + 0.1 * sin(time * 0.37);
  vec3 col = vec3(0.0);
  for (float i = 0.0; i < 16.0; i++) {
    if (i >= xRings) break;
    float ph = k * th + i / 16.0 * spread * k + time * (0.25 + 0.02 * i);
    float rr = 0.2 + 0.52 * i / 16.0 * 0.6 + 0.3;                              // rings from the middle outwards
    float R = rr * (0.62 + breathe * cos(ph));
    float dR = rr * breathe * k * sin(ph);                                      // slope of the ring, to keep the line one width
    float d = abs(r - R) / sqrt(1.0 + dR * dR / max(r * r, 1e-4));
    float line = smoothstep(2.2 / size.y * 2.0, 0.0, d) + 0.18 * exp(-d * 45.0);
    col += hsv(fract(c + i * 0.018), 0.75, 1.0) * line;
  }
  return col * 0.85;
}`,
  },
  {
    // The weave itself: four dark and four light threads each way in a 2/2 twill, which is what
    // makes the broken checks with their diagonal teeth.
    id: 'houndstooth', title: 'Houndstooth', sub: 'broken checks with diagonal teeth, drifting and rippling like cloth', params: ['scale', 'ripple', 'colour'],
    extra: [{ key: 'xCloth', label: 'cloth', type: 'color', group: 'colour', default: '#ede8db' }],
    body: `float sq(float t, float w) { float f = fract(t); return smoothstep(0.0, w, f) - smoothstep(0.5, 0.5 + w, f); }   // 1 over the first half of each unit
vec3 gen(vec2 uv, vec2 p) {
  vec2 q = p * mix(1.5, 9.0, a);
  q += b * b * 0.6 * vec2(sin(q.y * 1.3 + time * 0.9), sin(q.x * 1.1 - time * 0.7));
  q += time * vec2(0.15, 0.1);
  vec2 w = fwidth(q) * 1.2;
  float weft = sq((q.x - q.y) * 2.0, (w.x + w.y) * 2.0);         // where the crossing thread lies on top
  float dark = mix(sq(q.x, w.x), sq(q.y, w.y), weft);
  vec3 ink = mix(vec3(0.05), hsv(c, 0.85, 0.5), abs(c - 0.5) * 2.0);   // black in the middle of the colour slider
  return mix(xCloth.rgb, ink, dark);
}`,
  },
  {
    // The Palestinian scarf: a field of fishnet, and between the fields a branch of olive leaves
    // framed by thin and bold lines.
    id: 'keffiyeh', title: 'Keffiyeh', sub: 'the Palestinian scarf: fishnet, olive leaves and bold lines, swaying', params: ['scale', 'sway', 'colour'],
    extra: [{ key: 'xCloth', label: 'cloth', type: 'color', group: 'colour', default: '#f2f0e6' }],
    body: `float net(vec2 q) {                 // rows of waves, each the mirror of the next, touching at the crests
  float d = 1e3;
  for (float k = -1.0; k <= 1.0; k++) {
    float row = floor(q.y) + k;
    float s = mod(row, 2.0) < 0.5 ? 1.0 : -1.0;
    float slope = 0.5 * PI * sin(PI * q.x);
    d = min(d, abs(q.y - (row + 0.5 + s * 0.5 * cos(PI * q.x))) / sqrt(1.0 + slope * slope));
  }
  vec2 n = floor(q + 0.5);                                              // a knot where two waves meet
  if (mod(n.x + n.y, 2.0) > 0.5) d = min(d, length(q - n) - 0.1);
  return d - 0.075;
}
vec3 gen(vec2 uv, vec2 p) {
  vec2 q = p * mix(7.0, 30.0, a);
  q += b * b * 1.2 * vec2(sin(q.y * 0.45 + time * 1.1), sin(q.x * 0.35 - time * 0.8));
  q.y += time * 0.35;
  float w = length(fwidth(q)) * 0.8;
  float band = floor(q.y / 16.0), m = q.y - band * 16.0, d;
  if (m < 10.0) d = max(net(q), max(0.25 - m, m - 9.75));
  else {
    float t = abs(m - 13.0);
    d = min(abs(t - 1.65) - 0.1, abs(t - 2.35) - 0.3);                    // a thin line and a bold one on each side
    d = min(d, t - 0.06);                                               // the stem
    float x = q.x + time * (mod(band, 2.0) < 0.5 ? 0.5 : -0.5);
    vec2 v = vec2((fract(x / 1.2) - 0.5) * 1.2, t - 0.62);
    v = vec2(v.x + v.y, v.y - v.x) * 0.7071;                            // leaves lean 45 degrees off the stem
    d = min(d, abs(v.y) - 0.2 * (1.0 - v.x * v.x / 0.36));
  }
  vec3 ink = mix(vec3(0.05), hsv(c, 0.9, 0.7), abs(c - 0.5) * 2.0);     // black in the middle, red at both ends
  return mix(xCloth.rgb, ink, smoothstep(w, -w, d));
}`,
  },
  {
    // After the moquette of bus and tram seats: a dark velour ground strewn with small bright
    // dashes, squiggles, triangles, rings and dots at every angle.
    id: 'moquette', title: 'Seat fabric', sub: 'bus-seat moquette: bright dashes, squiggles and triangles strewn on dark velour', params: ['scale', 'shuffle', 'colour'],
    body: `vec3 dye(float h) {
  return h < 0.22 ? vec3(1.0, 0.8, 0.1) : h < 0.44 ? vec3(0.95, 0.3, 0.15) : h < 0.66 ? vec3(0.1, 0.75, 0.7)
       : h < 0.84 ? vec3(0.85, 0.2, 0.55) : vec3(0.75, 0.8, 0.92);
}
vec3 gen(vec2 uv, vec2 p) {
  vec2 q0 = p * mix(2.0, 9.0, a);
  q0.x += time * 0.25;
  vec3 col = hsv(fract(0.63 + c - 0.5), 0.75, 0.2) * (0.8 + 0.4 * noise(q0 * vec2(70.0, 16.0)));   // the pile of the velour
  for (float l = 0.0; l < 2.0; l++) {                 // two layers of cells of different size, so no grid shows
    vec2 q = q0 * (1.0 + l * 0.37) + l * vec2(3.7, 1.9);
    float w = length(fwidth(q));
    vec2 id = floor(q) + l * 31.0, f = fract(q) - 0.5;
    float h = hash(id + 0.5);
    float tick = floor(time * b * b * 1.5 + h * 9.0);                   // each cell redraws at its own moment
    vec2 r = vec2(hash(id + vec2(tick * 2.3, 4.1)), hash(id + vec2(7.7, tick * 1.9)));
    f -= (vec2(hash(id + 13.3 + tick), hash(id + 21.9 + tick)) - 0.5) * 0.16;
    float ang = r.x * 40.0 + time * (h - 0.5) * 0.8, cs = cos(ang), sn = sin(ang);
    f = vec2(cs * f.x - sn * f.y, sn * f.x + cs * f.y);
    float kind = floor(r.y * 7.0), d;
    if (kind < 1.0) d = length(vec2(max(abs(f.x) - 0.26, 0.0), f.y)) - 0.055;                          // dash
    else if (kind < 2.0) d = max(abs(f.y - 0.09 * sin(f.x * 20.0)) / sqrt(1.0 + 3.24 * pow(cos(f.x * 20.0), 2.0)) - 0.04, abs(f.x) - 0.3);   // squiggle
    else if (kind < 3.0) d = max(abs(f.x) * 0.866 + f.y * 0.5, -f.y) - 0.13;                            // triangle
    else if (kind < 4.0) d = abs(length(f) - 0.19) - 0.045;                                             // ring
    else if (kind < 5.0) d = length(f) - 0.1;                                                           // dot
    else continue;
    col = mix(col, dye(fract(r.x * 13.0 + r.y * 5.0)), smoothstep(w, -w, d));
  }
  return col;
}`,
  },
  {
    id: 'logo', title: 'Bouncing DVD logo', sub: 'the idle screen of a DVD player: the logo bouncing off the edges, a new colour at every hit', params: ['size', 'tint', 'colour'], uses: 'logo',
    extra: [{ key: 'xGround', label: 'ground', type: 'color', group: 'colour', default: '#000000' }],
    body: `vec3 gen(vec2 uv, vec2 p) {
  float s = mix(0.08, 0.5, a);
  vec2 half_ = vec2(s * (hasImg > 0.5 ? imgSize.x / imgSize.y : 1.0), s);
  vec2 range = max(vec2(size.x / size.y, 1.0) - half_, vec2(1e-3));
  vec2 ph = time * vec2(0.45, 0.37) / (4.0 * range) + vec2(0.1, 0.35);
  vec2 q = (p - range * vec2(tri(ph.x), tri(ph.y))) / half_;        // -1..1 over the logo
  float hits = floor(ph.x * 2.0) + floor(ph.y * 2.0);
  vec3 tint = mix(vec3(1.0), hsv(fract(c + hits * 0.381966), 0.9, 1.0), b);
  if (abs(q.x) > 1.0 || abs(q.y) > 1.0) return xGround.rgb;
  if (hasImg > 0.5) { vec4 t = texture(img, q * 0.5 + 0.5); return mix(xGround.rgb, t.rgb * tint, t.a); }
  float e = length(q);
  return mix(xGround.rgb, tint, smoothstep(1.0, 0.96, e) * smoothstep(0.7, 0.74, e) + smoothstep(0.34, 0.3, e));
}`,
  },
  {
    id: 'text', title: 'Text', sub: 'your words in scrolling rows', params: ['size', 'wave', 'colour'], uses: 'text',
    extra: [{ key: 'xGround', label: 'ground', type: 'color', group: 'colour', default: '#000000' }, { key: 'xSpread', group: 'colour', label: 'colour spread', type: 'float', min: 0, max: 0.3, default: 0.07 }],
    body: `vec3 gen(vec2 uv, vec2 p) {
  if (hasImg < 0.5) return xGround.rgb;
  float rows = floor(mix(8.0, 1.0, a) + 0.5);
  float y = (uv.y + b * 0.06 * sin(uv.x * 7.0 + time * 2.0)) * rows;
  float row = floor(y);
  float tile = imgSize.x / imgSize.y / rows * size.y / size.x;      // width of one copy of the text, in uv
  float x = uv.x / tile + (mod(row, 2.0) < 0.5 ? 1.0 : -1.0) * time * 0.25 + row * 0.37;
  return mix(xGround.rgb, hsv(fract(c + row * xSpread), 0.75, 1.0), texture(img, vec2(fract(x), fract(y))).a);
}`,
  },
];

// Flight: hills and water seen from a plane flown with the deck's controls (flight.js). The camera
// comes from the controller, where the plane is flown; terrain() here and in flight.js are one
// function, so the plane hits the hills it is shown.
GENERATORS.push({
  id: 'flight', title: 'We have Beoavia at home', sub: 'a plane over hills, water and airfields: it flies itself, or by its pitch, bank and throttle',
  // Its settings are all rows of its own (no three fixed sliders): first what flies the plane, so that the knobs'
  // cursor on "pitch" has pitch and bank under the two knobs; then the hills, then how it is drawn and lit.
  // flight: the stage flies a plane for it (flight.js); slow: its shader is compiled in the background, the deck
  // stays dark until it is ready; thumb: its card's picture is a file, so the library never compiles it.
  params: [], flight: true, slow: true, thumb: 'catalog/gen-flight.jpg',
  extra: [
    { key: 'fPitch', label: 'pitch', type: 'float', min: -1, max: 1, default: 0 },          // in the middle it climbs over the hills ahead by itself
    { key: 'fBank', label: 'bank', type: 'float', min: -1, max: 1, default: 0 },
    { key: 'fThrottle', label: 'throttle', type: 'float', min: 0, max: 1, default: 0.4 },
    { key: 'fReal', label: 'realistic', type: 'bool', default: false },                     // flown by its forces: it stalls, and lands
    { key: 'fTake', label: 'take control', type: 'bool', default: false },                  // on: the deck's pitch fader flies the pitch and its jog wheel rolls the plane (controller.js)
    { key: 'tHeight', label: 'height', type: 'float', min: 0, max: 1, default: 0.5 },
    { key: 'tFreq', label: 'frequency', type: 'float', min: 0, max: 1, default: 0.5 },
    { key: 'tRough', label: 'roughness', type: 'float', min: 0, max: 1, default: 0.5 },
    { key: 'tWater', label: 'water', type: 'float', min: 0, max: 1, default: 0.5 },
    { key: 'haze', label: 'haze', type: 'float', min: 0, max: 1, default: 0.5 },
    { key: 'sunUp', label: 'sun', type: 'float', min: 0, max: 1, default: 0.5 },
    { key: 'fRes', label: 'resolution', type: 'float', min: 0.1, max: 1, default: 0.25 },    // the share of the output size it is drawn at, then scaled up
    { key: 'hudLight', label: 'hud', type: 'float', min: 0, max: 1, default: 0.5 },         // 0 off, 0.5 full colour, 1 white
    { key: 'tint', label: 'colour', type: 'float', min: 0, max: 1, default: 0.5, group: 'colour' },
    { key: 'hudHue', label: 'hud hue', type: 'float', min: 0, max: 1, default: 0.37, group: 'colour' },
  ],
  body: `#define WATER hills.w
// the hills' own noise, on an integer hash: the same bits here as in flight.js (hash() of HEAD rounds
// differently on the GPU than in JavaScript, by tens of metres of hill)
float thash(vec2 p) {
  uvec2 q = uvec2(ivec2(p)) * uvec2(1597334673u, 3812015801u);
  uint n = (q.x ^ q.y) * 1597334673u;
  n ^= n >> 16u; n *= 2246822519u;
  return float(n >> 8u) / 16777216.0;
}
float tnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(thash(i), thash(i + vec2(1.0, 0.0)), f.x), mix(thash(i + vec2(0.0, 1.0)), thash(i + 1.0), f.x), f.y);
}
// LAYERS: how many of the four layers of noise are worked out; far from the eye the finest is left at its
// mean (it is under a pixel there), which is a quarter of the work saved on most steps of the march. Near the
// eye it is all four, so the plane (flight.js) still meets exactly the hills it is shown.
int LAYERS = 4;
float hillsAt(vec2 x) {
  vec2 p = x / hills.y;
  float v = 0.0, w = 0.5;
  for (int i = 0; i < 4; i++) { if (i < LAYERS) v += w * tnoise(p); else v += w * 0.5; p = p * 2.03 + 17.1; w *= hills.z; }
  v *= 0.9375 / (0.5 * (1.0 - pow(hills.z, 4.0)) / (1.0 - hills.z));
  return hills.x * pow(clamp((v - 0.3) * 2.0, 0.0, 1.0), 1.6);
}
// an airfield in the middle of every 3000 square, as in flight.js: levelled ground for haze runway along z,
// and at both ends haze corridor where the hills are cut down below haze shallow slope rising from it
vec2 fieldLocal(vec2 x) { return x - floor(x / 3000.0 + 0.5) * 3000.0; }
float padDist(vec2 x) { vec2 l = abs(fieldLocal(x)); return length(max(l - vec2(45.0, 480.0), 0.0)); }
float terrain(vec2 x) {
  float raw = hillsAt(x);
  vec2 l = abs(fieldLocal(x));
  float d = length(max(l - vec2(45.0, 480.0), 0.0));
  bool pad = d < 120.0, lane = l.x < 220.0 && l.y < 1480.0;
  if (!pad && !lane) return raw;
  float e = max(hillsAt(x - fieldLocal(x)), WATER + 4.0), y = raw;
  if (lane) {
    float cap = min(raw, e + max(l.y - 480.0, 0.0) * 0.04);
    y = mix(cap, raw, max(smoothstep(60.0, 220.0, l.x), smoothstep(1180.0, 1480.0, l.y)));
  }
  if (pad) y = mix(e, y, smoothstep(0.0, 120.0, d));
  return y;
}
float ground(vec2 x) { return max(terrain(x), WATER); }
vec3 sky(vec3 rd, vec3 sun, float day) {
  vec3 zen = hsv(fract(0.6 + tint - 0.5), 0.75, mix(0.08, 0.75, day)), hor = mix(hsv(fract(0.06 + tint - 0.5), 0.7, 0.9), hsv(fract(0.58 + tint - 0.5), 0.25, 0.95), day);
  vec3 col = mix(hor, zen, pow(clamp(rd.y, 0.0, 1.0), 0.5));
  float s = max(dot(rd, sun), 0.0);
  return col + vec3(1.0, 0.8, 0.55) * (pow(s, 600.0) * 3.0 + pow(s, 12.0) * 0.35);
}
vec3 gen(vec2 uv, vec2 p) {
  vec3 ro = camPos, rd = normalize(camRot * vec3(p, 1.7));
  float el = mix(0.03, 1.1, sunUp), day = smoothstep(0.0, 0.5, el);
  vec3 sun = normalize(vec3(0.6 * cos(el), sin(el), 0.8 * cos(el)));
  vec3 bg = sky(rd, sun, day);
  // march the height field: steps in proportion to the height above it, out of it once above the highest hill and climbing
  // steeper hills (taller, or narrower) need shorter steps
  float t = 0.5, h = 1.0, steep = max(1.0, hills.x / hills.y);
  // A ray that runs out of steps is still among the hills, skimming over them: ground, not sky (sky
  // there showed as white threads along valley floors and the edges of tall hills)
  bool hit = true;
  // 72 steps at most (110 at first: on an Intel HD 520 the frame rate fell to 4 in a valley), each at least a
  // 300th of the distance gone, and a hit taken a little sooner far away: what that loses is under a pixel
  for (int i = 0; i < 72; i++) {
    vec3 q = ro + rd * t;
    if ((q.y > hills.x + 5.0 && rd.y >= 0.0) || t > 3000.0) { hit = false; break; }
    LAYERS = t > 600.0 ? 3 : 4;
    h = q.y - ground(q.xz);
    if (h < 0.003 * t) break;
    t += max(0.5 * h / steep, 0.2 + 0.0033 * t);
  }
  LAYERS = 4;
  vec3 col = bg;
  if (hit) {
    vec3 q = ro + rd * t;
    float y = terrain(q.xz);
    if (y <= WATER) {                                  // water: the sky in it, rippling, and the sun's glint
      vec2 w = q.xz * 0.15 + time * vec2(0.6, 0.4);
      vec3 n = normalize(vec3(noise(w) - 0.5, 6.0, noise(w + 7.0) - 0.5));
      vec3 r = reflect(rd, n);
      float fr = 0.2 + 0.8 * pow(1.0 - max(-rd.y, 0.0), 5.0);
      col = mix(hsv(fract(0.55 + tint - 0.5), 0.6, 0.18 * day + 0.03), sky(r, sun, day), fr);
    } else {
      // the normal of the hills with finer bumps on them: light only, the plane meets the smooth ones
      float e = 1.5;
      float rough = smoothstep(1200.0, 200.0, t) * smoothstep(0.0, 60.0, padDist(q.xz));          // none on the airfield
      #define H(o) (terrain(q.xz + o) + 9.0 * fbm((q.xz + o) / 11.0) * rough)
      vec3 n = normalize(vec3(H(vec2(-e, 0.0)) - H(vec2(e, 0.0)), 2.0 * e, H(vec2(0.0, -e)) - H(vec2(0.0, e))));
      #undef H
      float d = noise(q.xz * 0.08) * 0.5 + noise(q.xz * 0.35) * 0.5;          // patches, no taller than haze pixel
      vec3 grass = hsv(fract(0.27 + tint - 0.5 + d * 0.05), 0.55, 0.35 + 0.15 * d), rock = vec3(0.32, 0.3, 0.28) * (0.8 + 0.4 * d), sand = vec3(0.65, 0.58, 0.42);
      vec3 alb = mix(rock, grass, smoothstep(0.65, 0.8, n.y));
      alb = mix(alb, sand, smoothstep(WATER + 5.0, WATER + 1.0, y));
      alb = mix(alb, vec3(0.92), smoothstep(0.58, 0.73, (y + d * 40.0) / hills.x) * smoothstep(0.55, 0.75, n.y));
      // the runway: concrete, edge lines, the centre line dashed, piano keys at both ends
      vec2 l = abs(fieldLocal(q.xz));
      if (l.x < 15.0 && l.y < 450.0) {
        float paint = step(13.6, l.x) * step(l.x, 14.4)
          + step(l.x, 0.5) * step(fract(l.y / 40.0), 0.5) * step(l.y, 420.0)
          + step(425.0, l.y) * step(l.y, 442.0) * step(fract(l.x / 3.0), 0.55) * step(l.x, 12.5);
        alb = mix(vec3(0.42, 0.41, 0.4) * (0.85 + 0.3 * d), vec3(0.95), clamp(paint, 0.0, 1.0));          // pale concrete, to be seen from far off
      }
      float dif = max(dot(n, sun), 0.0);
      // haze cheap shadow: haze few steps towards the sun
      float sh = 1.0;
      LAYERS = 3;
      for (int k = 1; k < 5; k++) { vec3 s = q + sun * float(k * k) * 9.0; sh = min(sh, clamp((s.y - ground(s.xz)) / (float(k) * 6.0), 0.0, 1.0)); }
      vec3 light = vec3(1.0, 0.92, 0.8) * dif * sh * mix(0.6, 1.2, day) + hsv(fract(0.6 + tint - 0.5), 0.4, 0.12 + 0.25 * day) * (0.5 + 0.5 * n.y);
      col = alb * light;
    }
    float fog = 1.0 - exp(-t * mix(0.0002, 0.004, haze * haze));
    col = mix(col, sky(normalize(vec3(rd.x, 0.02, rd.z)), sun, day), fog);
  }
  return mix(col, vec3(1.0), camFade);
}`,
});

// Generators made from ISF shaders (tools/import_isf.py) come with their whole shader (`source`)
// and take the same three sliders; they follow the tool's own in the list.
// MilkDrop (js/milk.js): not a shader of ours but a whole program per preset, drawn by Butterchurn on
// a canvas of its own. Here it is a generator that shows that canvas, with the preset as a setting.
GENERATORS.push({
  id: 'milkdrop', title: 'MilkDrop', sub: `the Winamp visualiser, ${MILK_PRESETS.length} presets that move to the sound (Butterchurn)`, params: [], uses: 'milk',
  extra: [
    { key: 'mPreset', label: 'preset', type: 'long', hidden: true, values: MILK_PRESETS.map((_, i) => i), labels: MILK_PRESETS.map((n) => n.toLowerCase()), default: 5 },
    { key: 'mBlend', label: 'blend seconds', type: 'float', min: 0, max: 6, default: 2 },
    { key: 'mEvery', label: 'change every', type: 'float', min: 0, max: 120, default: 0 },          // seconds; 0 = stay on the chosen preset
  ],
  body: `vec3 gen(vec2 uv, vec2 p) { return hasImg > 0.5 ? texture(img, uv).rgb : vec3(0.0); }`,
});
// Games (games.js): a three.js scene on a canvas of its own (three-host.js), the game run in the
// controller. Like MilkDrop the shader only shows that canvas, here pixel for pixel, unsmoothed:
// the picture is a few hundred lines high, as on the console it imitates. Its alpha goes through
// too: a game with an `alpha` setting (the key of a slider, 1 opaque) below 1 is laid over the
// other deck (gl.js render), which shows where the game is see-through.
for (const g of GAMES) {
  GENERATORS.push({
    id: 'game-' + g.id, game: g.id, title: g.title, sub: g.sub, params: g.params || [], uses: 'three', alpha: g.alpha,
    thumb: gameThumb(g.id),          // its card's picture is a file (tools/game_cards.py): the library never starts the scene
    extra: [...(g.extra || []), ...HUD_EXTRA, ...PS1_EXTRA],
    body: `vec3 gen(vec2 uv, vec2 p) {
  if (hasImg < 0.5) return vec3(0.0);
  vec4 t = texture(img, (floor(uv * imgSize) + 0.5) / imgSize);
  genOutA = t.a;
  return t.rgb;
}`,
  });
}
GENERATORS.push(...ISF_GENERATORS);
// Most ISF generators are still pictures as written (nine never read the time, three more have their speed at nought),
// which is little use on a VJ's deck (the user, 2026-12-13). The files stay as they are; instead some of each one's
// settings are moved by the clock here, on top of where their sliders stand: `turn` adds so much a second (for what
// comes round again: a rotation, a shift, a hue), `swing` goes to and fro by `amt` at `rate`, `plus` adds a fixed
// amount (a speed the shader itself multiplies by the time). A "motion" slider scales all of it; 0 is the still picture.
// A point's two numbers are given as [x, y].
const ISF_MOTION = {
  'isf-truchet-tile': [{ key: 'tSize', swing: 0.035, rate: 0.5 }],
  'isf-worley-cells': [{ key: 'speed', plus: 0.35 }],
  'isf-simplex-noise': [{ key: 'speed', plus: 0.3 }],
  'isf-spiral': [{ key: 'rotation', turn: 0.08 }],
  'isf-sine-warp-gradient': [{ key: 'shift', turn: [0.07, 0.04] }, { key: 'angle', swing: 0.08, rate: 0.3 }],
  'isf-random-lines': [{ key: 'wobbleAmount', plus: 0.04 }],
  'isf-poly-star': [{ key: 'pointRotation', turn: 0.06 }, { key: 'buldge', swing: 3, rate: 0.9 }],
  'isf-random-checkerboard': [{ key: 'offset', turn: [0.05, 0.03] }, { key: 'hue', turn: 0.03 }],
  'isf-brick-pattern': [{ key: 'brickOffset', turn: [0.06, 0.0] }],
  'isf-grid-warp': [{ key: 'center', swing: [0.25, 0.2], rate: 0.5 }, { key: 'level', swing: 0.4, rate: 0.7 }],
};
for (const g of GENERATORS) {
  if (!ISF_MOTION[g.id]) continue;
  g.motion = ISF_MOTION[g.id];
  g.extra = [{ key: 'vjMotion', label: 'motion', type: 'float', min: 0, max: 2, default: 1 }, ...(g.extra || [])];          // no uniform of that name in the shader: it only scales the moving done here
}
export const GEN_BY_ID = Object.fromEntries(GENERATORS.map((g) => [g.id, g]));
const GLSL_TYPE = { float: 'float', bool: 'bool', long: 'int', color: 'vec4', point: 'vec2' };
export const genShader = (g) => g.source || HEAD + (g.extra || []).map((e) => `uniform ${GLSL_TYPE[e.type]} ${e.key};\n`).join('') + g.body + TAIL;
// A generator's further settings at rest, as deck params: { g_key: default, ... }
export function genExtraDefaults(id) {
  const out = {};
  for (const e of (GEN_BY_ID[id] && GEN_BY_ID[id].extra) || []) {
    if (e.type === 'point') { out['g_' + e.key + 'X'] = e.default[0]; out['g_' + e.key + 'Y'] = e.default[1]; } else out['g_' + e.key] = e.default;
  }
  return out;
}
// ...and as they stand in a deck's params, for the renderer: { key: value } (a point as [x, y])
// time: the generator's clock in seconds, for the settings that move by themselves (ISF_MOTION); left out, they stand still
export function genExtraValues(id, params, time) {
  const out = {}, p = params || {}, g = GEN_BY_ID[id];
  for (const e of (g && g.extra) || []) {
    out[e.key] = e.type === 'point' ? [p['g_' + e.key + 'X'] ?? e.default[0], p['g_' + e.key + 'Y'] ?? e.default[1]] : (p['g_' + e.key] ?? e.default);
  }
  const amount = g && g.motion && time != null ? Number(out.vjMotion ?? 1) : 0;
  if (amount > 0) {
    for (const m of g.motion) {
      const move = (i) => {
        const pick = (v) => (Array.isArray(v) ? v[i] : v);
        return amount * (m.turn != null ? pick(m.turn) * time : m.swing != null ? pick(m.swing) * Math.sin(time * m.rate + i * 1.57) : pick(m.plus));
      };
      if (Array.isArray(out[m.key])) out[m.key] = [Number(out[m.key][0]) + move(0), Number(out[m.key][1]) + move(1)];
      else out[m.key] = Number(out[m.key]) + move(0);
    }
  }
  return out;
}

// The text of a text generator as a picture: white on clear, one line. Returns the canvas, or
// null for empty text.
// The bouncing logo's picture: the look of the mark a DVD player shows when left idle, drawn here
// from system fonts (slanted heavy letters over a flat disc with VIDEO cut out of it), white on
// clear so the shader can tint it.
export function drawLogo(canvas) {
  canvas.width = 512; canvas.height = 300;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 512, 300);
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.save();
  ctx.translate(256, 178); ctx.transform(1.12, 0, -0.2, 1, 0, 0);          // wider, and leaning to the right
  ctx.font = '900 190px "Arial Black", Impact, "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('DVD', 0, 0, 440);
  ctx.restore();
  ctx.beginPath(); ctx.ellipse(256, 236, 236, 44, 0, 0, Math.PI * 2); ctx.fill();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.font = '900 40px "Arial Black", Impact, "Helvetica Neue", Arial, sans-serif';
  const word = 'VIDEO', step = 52;
  for (let i = 0; i < word.length; i++) ctx.fillText(word[i], 256 + (i - (word.length - 1) / 2) * step, 251);
  ctx.globalCompositeOperation = 'source-over';
  return canvas;
}

export function drawText(canvas, text) {
  text = String(text ?? '').trim().slice(0, 80);
  if (!text) return null;
  const font = '900 100px "Arial Black", Impact, "Helvetica Neue", Arial, sans-serif';
  const ctx = canvas.getContext('2d');
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + 80, k = Math.min(1, 4096 / w);
  canvas.width = Math.max(2, Math.round(w * k)); canvas.height = Math.round(128 * k);
  ctx.setTransform(k, 0, 0, k, 0, 0);
  ctx.clearRect(0, 0, w, 128);
  ctx.font = font; ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 40, 68);
  return canvas;
}
