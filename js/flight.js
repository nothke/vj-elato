// The plane of the flight generator. It is flown here, in the controller, where the MIDI arrives,
// and its pose is sent to the player (and handed to the controller's own preview): two pages each
// flying their own plane would soon be over different hills.
//
// Arcade flight, meant to look good with nobody at the controls as much as with someone:
//   throttle  0..1   speed
//   pitch    -1..1   the nose angle to hold (centre: level)
//   turn     -1..1   the bank to hold, and banking turns the plane (centre: straight on)
//   look     -1..1   the camera turned to the side, the plane flies on
//   roll ticks       the jog wheel: rolls on top of all that, round and round if turned on
// With the pitch knob in the middle, the plane climbs over hills ahead by itself. Into the ground
// all the same: a white flash and it starts again above where it fell.

export const WATER = 18;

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
function fbm(x, y) {
  let v = 0, w = 0.5;
  for (let i = 0; i < 4; i++) { v += w * noise(x, y); x = x * 2.03 + 17.1; y = y * 2.03 + 17.1; w *= 0.5; }
  return v;
}
export const terrain = (x, z) => 260 * Math.pow(Math.min(1, Math.max(0, (fbm(x / 260, z / 260) - 0.3) * 2)), 1.6);
export const ground = (x, z) => Math.max(terrain(x, z), WATER);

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
  const input = { throttle: 0.4, pitch: 0, turn: 0, look: 0 };
  const s = { pos: [0, 0, 0], r: [1, 0, 0], u: [0, 1, 0], f: [0, 0, 1], speed: 30, spin: 0, fade: 0 };

  function restart(x = 0, z = 0) {
    s.pos = [x, ground(x, z) + 110, z]; s.r = [1, 0, 0]; s.u = [0, 1, 0];
    s.f = norm([s.f[0], 0, s.f[2]]); if (!s.f[0] && !s.f[2]) s.f = [0, 0, 1];    // keeps its heading
    s.r = cross(s.u, s.f); s.spin = 0;
    s.speed = 15 + 75 * input.throttle;
  }
  restart();

  // the jog wheel: each tick adds to the roll, which dies away when it stops turning
  function roll(ticks) { s.spin = clamp(s.spin + ticks * 0.0175, -7, 7); }

  function step(dt) {
    dt = Math.min(dt, 0.1);
    const bank = Math.atan2(-s.r[1], s.u[1]);                      // right wing down: positive
    const nose = Math.asin(clamp(s.f[1], -1, 1));
    // the nose angle to hold: the knob's, or with the knob left in the middle, high enough to clear what is ahead
    let want = input.pitch * 0.8;
    if (Math.abs(input.pitch) < 0.04) {
      const fl = norm([s.f[0], 0, s.f[2]]);
      let ahead = 0;
      for (const k of [0.8, 1.6, 2.6, 4]) ahead = Math.max(ahead, ground(s.pos[0] + fl[0] * s.speed * k, s.pos[2] + fl[2] * s.speed * k));
      const clear = s.pos[1] - ahead;
      want = clear < 60 ? clamp((60 - clear) / 70, 0, 0.7) : s.pos[1] > 500 ? -0.15 : 0;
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
    s.r = turn(s.r, UP, a); s.u = turn(s.u, UP, a); s.f = turn(s.f, UP, a);
    // keep the axes square
    s.f = norm(s.f); s.r = norm(cross(s.u, s.f)); s.u = cross(s.f, s.r);
    // speed: towards the throttle's, lost climbing and won diving
    s.speed += (15 + 75 * input.throttle - s.speed) * (1 - Math.exp(-dt * 0.7)) - s.f[1] * 9.8 * 0.6 * dt;
    s.speed = clamp(s.speed, 8, 160);
    s.pos = add(s.pos, s.f, s.speed * dt);
    s.fade = Math.max(0, s.fade - dt * 1.5);
    if (s.pos[1] < ground(s.pos[0], s.pos[2]) + 3) { s.fade = 1; restart(s.pos[0], s.pos[2]); }
  }

  // The camera: the plane's axes, turned to look aside. rot is the shader's mat3, columns right, up, forward.
  function pose() {
    const a = input.look * 1.6;
    const f = add(scale(s.f, Math.cos(a)), s.r, Math.sin(a)), r = add(scale(s.r, Math.cos(a)), s.f, -Math.sin(a));
    return { pos: s.pos, rot: [...r, ...s.u, ...f], vel: scale(s.f, s.speed), fade: s.fade };
  }

  return { input, roll, step, pose, restart, state: s };
}
