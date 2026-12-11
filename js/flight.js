// The plane of the flight generator. It is flown here, in the controller, where the MIDI arrives,
// and its pose is sent to the player (and handed to the controller's own preview): two pages each
// flying their own plane would soon be over different hills.
//
// Arcade flight, meant to look good with nobody at the controls as much as with someone:
//   throttle  0..1   speed
//   pitch    -1..1   the nose angle to hold (centre: level)
//   turn     -1..1   the bank to hold, and banking turns the plane (centre: straight on)
//   roll ticks       the jog wheel: rolls on top of all that, round and round if turned on
// With the pitch control in the middle, the plane climbs over hills ahead by itself. Into the ground
// all the same: a white flash and it starts again above where it fell.
//
// Realistic controls (input.real), like a stick in a real plane:
//   pitch    -1..1   pitch rate: the nose keeps moving for as long as it is off centre
//   turn     -1..1   roll rate, the same; let go and the bank stays where it is
// Nothing levels it out or climbs for you. Lift and gravity do the rest: a bank turns it and drops
// the nose a little unless you pull, upside down it falls out of the sky.

// The hills' shape from the generator's four terrain sliders (genD..genG, 0..1, the middle being the
// hills as first made): { height, size, gain, water }. The one place the sliders become numbers: the
// stage hands the same to the shader, so the plane and the picture never disagree.
//   height  the highest hill, 92..735 (260)          size  the width of a hill, 735..92 (260): frequency
//   gain    each finer layer of bumps against the one before, 0.3..0.7 (0.5): roughness
//   water   its level; none at the bottom of its slider (18)
export function hillShape(p = {}) {
  const v = (k) => Math.min(1, Math.max(0, p[k] ?? 0.5));
  const height = 260 * Math.pow(2, (v('genD') - 0.5) * 3), size = 260 * Math.pow(2, -(v('genE') - 0.5) * 3), gain = 0.3 + 0.4 * v('genF');
  const w = v('genG'), mid = 18 / 260;
  const water = w < 0.02 ? -1 : height * (w < 0.5 ? mid * w * 2 : mid + (w - 0.5) * 2 * (0.45 - mid));
  return { height, size, gain, water };
}
export const DEFAULT_HILLS = hillShape();

// terrain() of the flight shader in generators.js, with its integer hash: the same bits on both sides
const K1 = 1597334673, K2 = 3812015801 | 0, K3 = 2246822519 | 0;
function hash(x, y) {
  let n = Math.imul(Math.imul(x, K1) ^ Math.imul(y, K2), K1);
  n ^= n >>> 16; n = Math.imul(n, K3) >>> 0;
  return (n >>> 8) / 16777216;
}
function noise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  let fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
}
// four layers of noise, each finer by `gain`, kept to the range they have at 0.5 so the shaping below holds
function fbm(x, y, gain) {
  let v = 0, w = 0.5;
  for (let i = 0; i < 4; i++) { v += w * noise(x, y); x = x * 2.03 + 17.1; y = y * 2.03 + 17.1; w *= gain; }
  return v * 0.9375 / (0.5 * (1 - Math.pow(gain, 4)) / (1 - gain));
}
export const terrain = (x, z, h = DEFAULT_HILLS) => h.height * Math.pow(Math.min(1, Math.max(0, (fbm(x / h.size, z / h.size, h.gain) - 0.3) * 2)), 1.6);
export const ground = (x, z, h = DEFAULT_HILLS) => Math.max(terrain(x, z, h), h.water);

// small vector helpers on [x, y, z]
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => scale(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1));
// v turned by `ang` about the unit axis k (Rodrigues)
const turn = (v, k, ang) => { const c = Math.cos(ang), s = Math.sin(ang); return add(add(scale(v, c), cross(k, v), s), k, dot(k, v) * (1 - c)); };
const UP = [0, 1, 0];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Axes: x right, y up, z forward at the start. right = cross(up, forward), the shader's screen x.
export function createFlight() {
  const input = { throttle: 0.4, pitch: 0, turn: 0, real: false };
  const s = { pos: [0, 0, 0], r: [1, 0, 0], u: [0, 1, 0], f: [0, 0, 1], speed: 30, spin: 0, fade: 0, grace: 0 };
  let hills = DEFAULT_HILLS;
  const below = (x, z) => ground(x, z, hills);

  function restart(x = 0, z = 0) {
    s.pos = [x, below(x, z) + Math.max(110, hills.height * 0.4), z]; s.r = [1, 0, 0]; s.u = [0, 1, 0];
    s.f = norm([s.f[0], 0, s.f[2]]); if (!s.f[0] && !s.f[2]) s.f = [0, 0, 1];    // keeps its heading
    s.r = cross(s.u, s.f); s.spin = 0;
    s.speed = 15 + 75 * input.throttle;
  }
  restart();

  // the jog wheel: each tick adds to the roll, which dies away when it stops turning
  // new hills from the sliders: ones grown up around the plane lift it out, no crash for that
  function setHills(h) {
    if (h.height === hills.height && h.size === hills.size && h.gain === hills.gain && h.water === hills.water) return;
    hills = h;
    const fl = norm([s.f[0], 0, s.f[2]]);
    let g = below(s.pos[0], s.pos[2]);
    for (const k of [1, 2, 3, 4]) g = Math.max(g, below(s.pos[0] + fl[0] * s.speed * k, s.pos[2] + fl[2] * s.speed * k));      // what it flies into in the next seconds too
    if (s.pos[1] < g + 40) s.pos[1] = g + 40;
    s.grace = 2;          // and for a moment the ground pushes it up instead of wrecking it, while the autopilot climbs
  }
  function roll(ticks) { s.spin = clamp(s.spin + ticks * 0.0175, -7, 7); }

  // rotate the plane's axes about the unit axis k by ang
  const spinAbout = (k, ang) => { s.r = turn(s.r, k, ang); s.u = turn(s.u, k, ang); s.f = turn(s.f, k, ang); };
  const G = 25;              // gravity, more than the real one so the turns are quick enough to watch

  function steerArcade(dt) {
    const bank = Math.atan2(-s.r[1], s.u[1]);                      // right wing down: positive
    const nose = Math.asin(clamp(s.f[1], -1, 1));
    // the nose angle to hold: the knob's, or with the knob left in the middle, high enough to clear what is ahead
    let want = input.pitch * 0.8;
    if (Math.abs(input.pitch) < 0.04) {
      const fl = norm([s.f[0], 0, s.f[2]]);
      let ahead = 0;
      for (const k of [0.8, 1.6, 2.6, 4]) ahead = Math.max(ahead, below(s.pos[0] + fl[0] * s.speed * k, s.pos[2] + fl[2] * s.speed * k));
      const clear = s.pos[1] - ahead;
      want = clear < 60 ? clamp((60 - clear) / 70, 0, 0.7) : s.pos[1] > Math.max(500, hills.height * 1.9) ? -0.15 : 0;
    }
    // roll: the jog's spin, or back towards the bank the turn knob asks for
    s.spin *= Math.exp(-dt * 2.2);
    const rollRate = Math.abs(s.spin) > 0.02 ? s.spin : s.spin + 2.2 * wrap(input.turn * 1.0 - bank);
    let a = rollRate * dt;
    [s.r, s.u] = [add(scale(s.r, Math.cos(a)), s.u, -Math.sin(a)), add(scale(s.u, Math.cos(a)), s.r, Math.sin(a))];
    // pitch about the level axis across the nose: the same whichever way up the plane is
    if (Math.abs(s.f[1]) < 0.97) {
      const h = norm(cross(s.f, UP));
      a = clamp(1.6 * (want - nose), -1.1, 1.1) * dt;
      s.r = turn(s.r, h, a); s.u = turn(s.u, h, a); s.f = turn(s.f, h, a);
    }
    // a bank turns the plane, like a wing that lifts sideways
    a = 0.9 * Math.sin(bank) * (s.u[1] > 0 ? 1 : 0.3) * dt;         // less of it upside down
    spinAbout(UP, a);
  }

  function steerReal(dt) {
    s.spin *= Math.exp(-dt * 2.2);
    // roll about the nose: the knob's rate and the jog's spin
    let a = (input.turn * 2.4 + s.spin) * dt;
    [s.r, s.u] = [add(scale(s.r, Math.cos(a)), s.u, -Math.sin(a)), add(scale(s.u, Math.cos(a)), s.r, Math.sin(a))];
    // pitch about the wings, towards the plane's own up: the stick, whichever way up it is
    a = input.pitch * 1.3 * dt;
    s.f = norm(add(scale(s.f, Math.cos(a)), s.u, Math.sin(a))); s.u = cross(s.f, s.r);
    // the flight path bends with what pushes across it: one g of lift along the plane's up, gravity down
    const push = add(scale(s.u, G), UP, -G), across = add(push, s.f, -dot(push, s.f)), n = Math.hypot(...across);
    if (n > 1e-6) spinAbout(norm(cross(s.f, across)), n / Math.max(s.speed, 8) * dt);
  }

  function step(dt) {
    dt = Math.min(dt, 0.1);
    if (input.real) steerReal(dt); else steerArcade(dt);
    // keep the axes square
    s.f = norm(s.f); s.r = norm(cross(s.u, s.f)); s.u = cross(s.f, s.r);
    // speed: towards the throttle's, lost climbing and won diving
    s.speed += (15 + 75 * input.throttle - s.speed) * (1 - Math.exp(-dt * 0.7)) - s.f[1] * 9.8 * 0.6 * dt;
    s.speed = clamp(s.speed, 8, 160);
    s.pos = add(s.pos, s.f, s.speed * dt);
    s.fade = Math.max(0, s.fade - dt * 1.5);
    s.grace = Math.max(0, s.grace - dt);
    const floor = below(s.pos[0], s.pos[2]) + 3;
    if (s.pos[1] < floor) { if (s.grace > 0) s.pos[1] = floor; else { s.fade = 1; restart(s.pos[0], s.pos[2]); } }
  }

  // The camera: the plane's axes. rot is the shader's mat3, columns right, up, forward.
  function pose() {
    return { pos: s.pos, rot: [...s.r, ...s.u, ...s.f], vel: scale(s.f, s.speed), fade: s.fade };
  }

  return { input, roll, step, pose, restart, setHills, state: s };
}
