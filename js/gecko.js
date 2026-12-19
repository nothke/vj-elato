// The wireframe gecko: a walking gecko of wires and nodes, for the `gecko` generator. Ported from
// Pavle Goloskokovic's gecko-wireframe (MIT, github.com/pavle-goloskokovic/gecko-wireframe:
// src/gait.ts and src/render.ts, themselves a port of a TouchDesigner shader). Nothing in the gecko
// has state: every pose is a function of the time, so the player and the controller's preview draw
// the same gecko from the generator's clock alone.
//
//   geckoMesh(seconds, w, h, opts)   -> { data, n }: triangles for a picture of w x h pixels, a vertex
//                                       being x, y (-1..1, y up), where it lies across its line (-1..1,
//                                       0 for a filled square) and its brightness. gl.js draws them,
//                                       the brighter winning where they cross.
//   opts: stepHz, wobble, zoom, orbit, camElev, tongue (see GECKO_DEFAULTS)
//
// 214 vertices: 0..131 the body (22 rings of 6), 132-133 eyes, 134..137 pupils, 138..141 tongue,
// 142..213 four legs of 18 (shoulder, elbow, wrist, five toes of three).

const NS = 22, NV = 214, DUTY = 0.62, TAU = Math.PI * 2;
const SA = [0.00, 0.10, 0.24, 0.40, 0.55, 0.70, 0.90, 1.10, 1.30, 1.50, 1.70, 1.85, 2.05, 2.30, 2.55, 2.80, 3.05, 3.30, 3.55, 3.80, 4.05, 4.30];
const SW = [0.05, 0.11, 0.17, 0.20, 0.13, 0.18, 0.22, 0.23, 0.23, 0.22, 0.21, 0.18, 0.14, 0.12, 0.10, 0.085, 0.07, 0.058, 0.046, 0.035, 0.022, 0.008];
const SH = [0.04, 0.07, 0.09, 0.10, 0.08, 0.10, 0.12, 0.13, 0.13, 0.12, 0.12, 0.10, 0.09, 0.08, 0.07, 0.06, 0.05, 0.042, 0.035, 0.027, 0.018, 0.008];
const RING = [[1.0, 0.0], [0.5, 0.866], [-0.5, 0.866], [-1.0, 0.0], [-0.5, -0.866], [0.5, -0.866]];
const TLEN = [0.11, 0.15, 0.17, 0.16, 0.12];

export const GECKO_DEFAULTS = {
  stepHz: 0.85, stride: 1, stepLift: 1, undul: 1, tongue: 1,
  orbit: 0.03, yaw0: 20, camDist: 6.5, camElev: 28, focal: 2.2, camShake: 1, zoom: 1,
  boxPx: 2, meshDim: 0.55, depthDim: 0.35, bracket: 1, wobble: 1, wobbleSpeed: 1.5, stretch: 1,
};

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.sqrt(dot(a, a));
const norm = (a) => mul(a, 1 / (len(a) || 1e-9));
const clamp = (x, a, b) => Math.min(Math.max(x, a), b);
const fract = (x) => x - Math.floor(x);
const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };

function centerAt(s, g, P) {
  const a = SA[s];
  const amp = P.undul * (0.03 + 0.05 * smooth(0.5, 1.7, a) + 0.20 * smooth(1.2, 3.8, a));
  let z = amp * Math.sin(TAU * (a / 2.7) - g.ph);
  z += P.undul * 0.035 * Math.sin(g.ph + 0.8) * (1 - smooth(0, 0.8, a));          // the head sways the other way
  const y = 0.15 + 0.055 * (1 - smooth(0, 0.75, a)) - 0.115 * smooth(1.8, 3.4, a) + 0.012 * Math.sin(2 * g.ph + a * 2);
  return [1.6 - a, Math.max(y, 0.035), z];
}
function ringFrame(s, g, P) {          // a ring's middle and its forward, sideways and up
  const c = centerAt(s, g, P), F = norm(sub(centerAt(Math.max(s - 1, 0), g, P), centerAt(Math.min(s + 1, NS - 1), g, P)));
  const side = norm(cross(F, [0, 1, 0]));
  return { c, F, side, up: cross(side, F) };
}
function legVertex(l, v, g, P, frames) {
  const front = l < 2, sgn = l % 2 === 0 ? 1 : -1, sIdx = front ? 5 : 10, fr = frames[sIdx];
  const R = add(add(fr.c, mul(fr.side, sgn * SW[sIdx] * 0.88)), mul(fr.up, -SH[sIdx] * 0.35));
  if (v === 0) return R;
  const ph = fract(g.gait + (l === 0 || l === 3 ? 0 : 0.5)), S = P.stride * 0.22;          // a diagonal trot
  let xoff = 0, lift = 0, sw = 0;
  if (ph < DUTY) xoff = S * (1 - 2 * ph / DUTY);
  else { const u = (ph - DUTY) / (1 - DUTY), e = u * u * (3 - 2 * u); xoff = -S + 2 * S * e; sw = Math.sin(Math.PI * u); lift = P.stepLift * 0.09 * sw; }
  const T = [1.6 - SA[sIdx] + (front ? 0.10 : 0.02) + xoff, lift, sgn * (front ? 0.62 : 0.70)];
  // two bones from the shoulder to where the foot stands
  const pole = norm([front ? -0.4 : 0.5, 0.8, sgn * 0.9]), l1 = front ? 0.30 : 0.36, l2 = front ? 0.30 : 0.34;
  const dl = clamp(len(sub(T, R)), Math.abs(l1 - l2) + 0.01, l1 + l2 - 0.005), dir = norm(sub(T, R));
  const a = (l1 * l1 - l2 * l2 + dl * dl) / (2 * dl), h = Math.sqrt(Math.max(l1 * l1 - a * a, 0));
  let pp = sub(pole, mul(dir, dot(pole, dir))); pp = mul(pp, 1 / Math.max(len(pp), 1e-4));
  const wrist = add(R, mul(dir, dl));
  if (v === 1) return add(add(R, mul(dir, a)), mul(pp, h));
  if (v === 2) return wrist;
  const t = Math.floor((v - 3) / 3), part = (v - 3) % 3;          // toes: base, knuckle, pad
  const fd = front ? norm([1, 0, sgn * 0.45]) : norm([0.5, 0, sgn * 0.9]), ang = (t - 2) * 0.42, ca = Math.cos(ang), sa = Math.sin(ang);
  const td = [fd[0] * ca + fd[2] * sa, 0, -fd[0] * sa + fd[2] * ca], f = part === 0 ? 0.35 : part === 1 ? 0.7 : 1;
  const pos = add(wrist, mul(td, 0.04 + TLEN[t] * f));
  pos[1] = Math.max(wrist[1], 0) + sw * 0.07 * (0.3 + 0.7 * f) + 0.012 * f;          // toes curl up in the air
  return pos;
}
const tongueOut = (g, P) => P.tongue * Math.pow(Math.max(0, Math.sin(0.55 * g.tt + 1)), 12);

// The edges, each [from, to, brightness], and what a node looks like; made once per look.
function buildEdges(P) {
  const E = [], ow = 1, iw = P.meshDim, bw = P.meshDim + (1 - P.meshDim) * 0.4;
  const edge = (a, b, w) => { if (w >= 0.01) E.push([a, b, w]); };
  for (let s = 0; s < NS; s++) for (let k = 0; k < 6; k++) edge(s * 6 + k, s * 6 + ((k + 1) % 6), bw);
  for (let s = 0; s < NS - 1; s++) for (let k = 0; k < 6; k++) { edge(s * 6 + k, (s + 1) * 6 + k, bw); edge(s * 6 + k, (s + 1) * 6 + ((k + 1) % 6), bw * 0.7); }
  for (let s = 0; s < NS - 2; s++) for (let k = 0; k < 6; k++) edge(s * 6 + k, (s + 2) * 6 + k, iw * 0.45 * P.stretch);          // long slack links
  edge(134, 135, ow); edge(136, 137, ow);
  edge(138, 139, ow); edge(139, 140, ow); edge(140, 141, ow);
  for (let l = 0; l < 4; l++) {
    const base = 142 + l * 18, sgn = l % 2 === 0 ? 1 : -1, sIdx = l < 2 ? 5 : 10;
    edge(base, sIdx * 6 + (sgn > 0 ? 1 : 4), bw); edge(base, sIdx * 6 + (sgn > 0 ? 2 : 5), bw);
    edge(base, base + 1, ow); edge(base + 1, base + 2, ow);
    for (let t = 0; t < 5; t++) { const tb = base + 3 + t * 3; edge(base + 2, tb, ow); edge(tb, tb + 1, ow); edge(tb + 1, tb + 2, ow); }
    for (let t = 0; t < 4; t++) { edge(base + 4 + t * 3, base + 7 + t * 3, iw); edge(base + 5 + t * 3, base + 8 + t * 3, iw); }          // webbing
  }
  return E;
}
function boxSize(i) {
  if (i < 132) { const s = Math.floor(i / 6); return s < 12 ? 0.75 : s < 19 ? 0.55 : 0.40; }
  if (i < 134) return 2.0;
  if (i < 138) return 0.7;
  if (i < 142) return i === 141 ? 1.1 : 0.8;
  const v = (i - 142) % 18;
  return v === 0 ? 1.4 : v < 3 ? 1.2 : (v - 3) % 3 === 2 ? 1.1 : 0.6;
}
const isKey = (i) => i === 132 || i === 133 || i === 141 || (i >= 142 && (i - 142) % 18 === 2);          // eyes, tongue tip, wrists: these get a tracker's bracket

const SEGS = 6;
let edges = null, edgesFor = '';
const baked = new Float32Array(NV * 4);
// the triangles of one frame: about 660 wires of up to six pieces, 214 squares and 9 brackets, six vertices of four numbers each
let data = new Float32Array(6000 * 24), n = 0;
function quad(x0, y0, x1, y1, x2, y2, x3, y3, a01, a23, bright, W, H) {          // two triangles: 0 1 2, 2 1 3; `across` a01 on the first pair of corners, a23 on the second
  if (n + 24 > data.length) { const more = new Float32Array(data.length * 2); more.set(data); data = more; }
  const put = (x, y, a) => { data[n++] = x / W * 2 - 1; data[n++] = y / H * 2 - 1; data[n++] = a; data[n++] = bright; };
  put(x0, y0, a01); put(x1, y1, a01); put(x2, y2, a23); put(x2, y2, a23); put(x1, y1, a01); put(x3, y3, a23);
}
function line(x0, y0, x1, y1, hw, bright, W, H) {          // a line as a thin quad, its ends carried on by half its width so that corners meet
  const l = Math.hypot(x1 - x0, y1 - y0) || 1e-6, dx = (x1 - x0) / l * hw, dy = (y1 - y0) / l * hw;
  x0 -= dx; y0 -= dy; x1 += dx; y1 += dy;
  quad(x0 - dy, y0 + dx, x1 - dy, y1 + dx, x0 + dy, y0 - dx, x1 + dy, y1 - dx, 1, -1, bright, W, H);
}

export function geckoMesh(sec, W, H, opts = {}) {
  const P = { ...GECKO_DEFAULTS, ...opts }, px = H / 360;          // sizes are in pixels of a 640 x 360 picture, as in the shader it comes from
  const key = P.meshDim + ':' + P.stretch;
  if (edgesFor !== key) { edges = buildEdges(P); edgesFor = key; }
  const g = { tt: sec, gait: P.stepHz * sec, ph: TAU * P.stepHz * sec };

  // the camera: a slow orbit that breathes in and out, held by an unsteady hand
  const tt = P.orbitTime ?? sec;
  const yaw = P.yaw0 * Math.PI / 180 + TAU * P.orbit * tt + 0.35 * Math.sin(0.13 * tt);
  const elev = clamp(P.camElev * Math.PI / 180 + 0.28 * Math.sin(0.17 * tt + 1), -80 * Math.PI / 180, 85 * Math.PI / 180);
  const dist = P.camDist * (1 + 0.12 * Math.sin(0.21 * tt + 2)) * P.zoom;
  const target = [0.1 + 0.15 * Math.sin(0.23 * tt), 0.12 + 0.03 * Math.sin(0.31 * tt), 0.12 * Math.cos(0.19 * tt)];
  const shake = mul([Math.sin(7.1 * tt) + 0.5 * Math.sin(13.7 * tt), Math.sin(8.3 * tt + 1), Math.sin(6.7 * tt + 2)], P.camShake * 0.012);
  const cam = add(add(target, mul([Math.cos(elev) * Math.cos(yaw), Math.sin(elev), Math.cos(elev) * Math.sin(yaw)], dist)), shake);
  const fwd = norm(sub(target, cam)), rgt = norm(cross(fwd, [0, 1, 0])), upv = cross(rgt, fwd), roll = P.camShake * 0.04 * Math.sin(0.27 * tt + 0.5);
  const r2 = add(mul(rgt, Math.cos(roll)), mul(upv, Math.sin(roll))), u2 = add(mul(rgt, -Math.sin(roll)), mul(upv, Math.cos(roll)));

  const frames = []; for (let s = 0; s < NS; s++) frames.push(ringFrame(s, g, P));
  const e = tongueOut(g, P);
  for (let i = 0; i < NV; i++) {
    let p, vis = 1;
    if (i < 132) {
      const s = Math.floor(i / 6), k = i % 6, fr = frames[s], br = 1 + 0.03 * Math.sin(2.3 * g.tt + s * 0.4);          // it breathes
      p = add(add(fr.c, mul(fr.side, SW[s] * br * RING[k][1])), mul(fr.up, SH[s] * br * RING[k][0] * (RING[k][0] < 0 ? 0.8 : 1)));
    } else if (i < 134) {
      const fr = frames[2];
      p = add(add(add(fr.c, mul(fr.side, (i === 132 ? 1 : -1) * SW[2] * 0.93)), mul(fr.up, SH[2] * 0.9)), mul(fr.F, 0.03));
    } else if (i < 138) {
      const j = Math.floor((i - 134) / 2), w = (i - 134) % 2, fr = frames[2];
      p = add(add(add(fr.c, mul(fr.side, (j === 0 ? 1 : -1) * (SW[2] * 0.93 + 0.035))), mul(fr.up, SH[2] * 0.9 + (w === 0 ? 0.035 : -0.035))), mul(fr.F, 0.03));
    } else if (i < 142) {
      const fm = (i - 138) / 3, fr = frames[0], base = add(add(fr.c, mul(fr.F, 0.03)), mul(fr.up, -0.02));
      p = add(add(add(base, mul(fr.F, 0.02 + 0.62 * e * fm)), mul(fr.up, -(0.03 * e * fm))), mul(fr.side, 0.05 * e * fm * Math.sin(fm * 6 + g.tt * 18)));
      vis = e >= 0.04 ? 1 : 0;
    } else p = legVertex(Math.floor((i - 142) / 18), (i - 142) % 18, g, P, frames);
    const rel = sub(p, cam), z = Math.max(dot(rel, fwd), 0.2);
    baked[i * 4] = dot(rel, r2) / z * P.focal * H * 0.5 + 0.5 * W;
    baked[i * 4 + 1] = dot(rel, u2) / z * P.focal * H * 0.5 + 0.5 * H;
    baked[i * 4 + 2] = (P.depthDim + (1 - P.depthDim) * (1 - smooth(dist - 1.6, dist + 2.4, dot(rel, fwd)))) * vis;          // the far side is dimmer
    baked[i * 4 + 3] = dist / z;
  }

  // wires, bent a little and shimmering (the hand-drawn look of the shader it comes from): each a run of thin quads
  const hw = Math.max(1.1, H / 500) / 2 + 0.5, tw = g.tt * P.wobbleSpeed;          // half a line's width in pixels, with half a pixel of soft edge
  n = 0;
  for (const [a, b, w] of edges) {
    const ax = baked[a * 4], ay = baked[a * 4 + 1], ag = baked[a * 4 + 2], bx = baked[b * 4], by = baked[b * 4 + 1], bg = baked[b * 4 + 2];
    const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy);
    if (ag < 0.001 || bg < 0.001 || l < 0.5) continue;
    const bright = w * 0.5 * (ag + bg);
    const lp = l / px, ph = a * 1.713 + b * 0.931, amp = P.wobble * Math.min(lp, 120) * 0.08 * px, bow = P.stretch * Math.min(lp, 150) * 0.05 * px * Math.sin(ph * 3.1);
    const nx = -dy / l, ny = dx / l, segs = lp < 10 ? 1 : SEGS;
    let qx = ax, qy = ay;
    for (let s = 1; s <= segs; s++) {
      const h = s / segs;
      let wob = 0;
      if (s < segs) { const env = Math.sin(Math.PI * h); wob = amp * env * (0.65 * Math.sin(h * lp * 0.045 + tw + ph) + 0.35 * Math.sin(h * lp * 0.110 - tw * 1.7 + ph * 2.3)) + bow * env; }
      const rx = ax + dx * h + nx * wob, ry = ay + dy * h + ny * wob;
      line(qx, qy, rx, ry, hw, bright, W, H);
      qx = rx; qy = ry;
    }
  }
  // nodes: a small square at every vertex, and a bracket round the few a tracker would follow
  for (let i = 0; i < NV; i++) {
    const bright = baked[i * 4 + 2];
    if (bright < 0.001) continue;
    const x = baked[i * 4], y = baked[i * 4 + 1], s = Math.max(0.6, boxSize(i) * P.boxPx * px * baked[i * 4 + 3]);
    quad(x - s, y - s, x + s, y - s, x - s, y + s, x + s, y + s, 0, 0, bright, W, H);
    if (P.bracket > 0.5 && isKey(i)) {
      const r = s * 2.6;
      line(x - r, y - r, x + r, y - r, hw, bright, W, H); line(x + r, y - r, x + r, y + r, hw, bright, W, H);
      line(x + r, y + r, x - r, y + r, hw, bright, W, H); line(x - r, y + r, x - r, y - r, hw, bright, W, H);
    }
  }
  return { data, n: n / 4, soft: Math.min(1, 1 / hw) };
}
