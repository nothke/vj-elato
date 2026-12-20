// Gem walk, the game: a walker on a round meadow picking up gems. Run in the controller (games.js);
// no three.js here, only numbers. Axes as in three: y up, the walker facing +z at heading 0, a
// heading turning it towards +x.
//
//   stickY (pitch fader)  walk: + forward, - back, centred: stand (or wander, see below)
//   stickX (mid knob)     turn: + right
//   throttle (bass knob)  run: from a stroll at 0 to twice the walk at 1
//   jog                   the camera round the walker
// Left alone for a moment, the walker goes for the nearest gem by itself, so the deck looks alive
// with nobody at the controls.

export const ARENA = 38, GEMS = 8, REACH = 1.1;

// a small seeded random, so a restart is the same meadow
function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function createSim() {
  let s, rand;
  function gemSpot() { const a = rand() * Math.PI * 2, r = 5 + rand() * (ARENA - 8); return [Math.sin(a) * r, Math.cos(a) * r]; }
  function restart() {
    rand = mulberry32(7);
    s = { t: 0, x: 0, z: 0, heading: 0, speed: 0, phase: 0, camYaw: 0, score: 0, gems: Array.from({ length: GEMS }, gemSpot), picked: -10, idle: 10 };
  }
  restart();

  function step(dt, input, params = {}) {
    s.t += dt;
    const manual = Math.abs(input.stickX) > 0.04 || Math.abs(input.stickY) > 0.04;
    s.idle = manual ? 0 : s.idle + dt;
    const walk = 1.5 + 4 * (params.genA ?? 0.5), run = 0.5 + 1.5 * (input.throttle ?? 0.5);
    let turn, want;
    if (s.idle > 2) {          // wandering: to the nearest gem
      let best = null, bd = Infinity;
      for (const g of s.gems) { const d = Math.hypot(g[0] - s.x, g[1] - s.z); if (d < bd) { bd = d; best = g; } }
      const err = wrap(Math.atan2(best[0] - s.x, best[1] - s.z) - s.heading);
      turn = clamp(-err * 1.5, -1, 1);          // a gem towards +x is to the left
      want = walk * (Math.abs(err) > 1.2 ? 0.25 : 0.8);
    } else {
      turn = input.stickX;
      want = input.stickY * walk * run;
    }
    s.heading = wrap(s.heading - turn * 2.4 * dt);          // right is towards -x as the camera behind sees it
    s.speed += (want - s.speed) * (1 - Math.exp(-dt * 6));
    s.x += Math.sin(s.heading) * s.speed * dt; s.z += Math.cos(s.heading) * s.speed * dt;
    const r = Math.hypot(s.x, s.z);
    if (r > ARENA) { s.x *= ARENA / r; s.z *= ARENA / r; }          // the edge of the meadow holds it in
    s.phase += s.speed * dt / 1.6;          // one stride cycle (the walk clip's second) every 1.6 of ground
    s.camYaw = wrap(s.camYaw + (input.jog || 0) * 0.03);
    for (let i = 0; i < s.gems.length; i++) {
      const g = s.gems[i];
      if (Math.hypot(g[0] - s.x, g[1] - s.z) < REACH) { s.score++; s.picked = s.t; s.gems[i] = gemSpot(); }
    }
  }
  const state = () => ({ t: s.t, x: s.x, z: s.z, heading: s.heading, speed: s.speed, phase: s.phase, camYaw: s.camYaw, score: s.score, gems: s.gems, picked: s.picked });
  return { step, state, restart };
}
