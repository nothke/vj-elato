// Downhill, the game: a skater rolling down an endless, gently falling road that bends left and
// right. Run in the controller (games.js); no three.js here, only numbers.
//
// Everything is in the road's own terms: s the distance along the road's middle, d how far right of
// it, psi the board's heading against the road's (+ to the left). The road is a curve fixed by s
// alone (curve(), height()), so the view can build it piece by piece anywhere along it and both
// stages agree.
//
// The skater turns by leaning, as a board does: leaning by phi makes it carve a curve of
// curvature g·tan(phi)/v² (the lean that balances the turn). Leaning takes time to build up and to
// let go, so steering is a matter of leaning a little before the bend.
//
//   auto (default)  it steers itself: down its lane, carving gentle S turns across it
//                   (the carve slider), leaning into every bend of the road on its own
//   manual          the mid knob is the lean: to the right, a right turn (toe side); the curbs stop it
//   stickY (pitch fader)  tuck (+, faster) or stand up and drag (-, slower)
//   throttle (bass knob)  how hard it leans when it carves by itself
//   jog                   the camera round the skater, coming back behind after a while
// The view itself (chase, trackside, first person ...) is the view's: the sim keeps only what it
// must agree on, the jog's turn and the auto camera's cuts (every four bars once a tempo is known,
// every eight seconds until then).

export const L = 11.038;          // the length of one piece of road (road.glb, along its x)
export const CURB = 4.7;          // from the middle to where the board meets the curb (the road is 10.4 wide)
export const LANE = 2.6;          // the right lane's middle
const G = 9.81, MAX_LEAN = 0.62;

// The road's bends: its curvature (1/m, + a bend to the right) as a sum of a few slow waves, and its
// heading (radians, 0 along +z, + towards +x), the curvature's integral: dH/ds = -k, so a bend to
// the right turns it towards -x. Tightest about 45 m in radius.
const BENDS = [[0.0105, 330, 0.0], [0.0075, 173, 1.3], [0.0045, 97, 2.1]];          // amplitude, wavelength, phase
const TAU = Math.PI * 2;
export function curve(s) {
  let k = 0;
  for (const [a, w, p] of BENDS) k += a * Math.sin(TAU * s / w + p);
  return k;
}
export function heading(s) {
  let h = 0;
  for (const [a, w, p] of BENDS) h += a * w / TAU * Math.cos(TAU * s / w + p);
  return h;
}
// The height of the road's middle: down 4 in 100, with long swells that never turn it uphill.
export function height(s) { return -0.045 * s + 0.9 * Math.sin(TAU * s / 240) + 0.35 * Math.sin(TAU * s / 77 + 1); }

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (dt, rate) => 1 - Math.exp(-dt * rate);

export function createSim() {
  let s;
  function restart() {
    s = { t: 0, s: 0, d: LANE, psi: 0, v: 7, lean: 0, leanVel: 0, roll: 0, camD: LANE, camYaw: 0, jogIdle: 10, scrape: -10, carveT: 0, cut: 0 };
  }
  restart();

  function step(dt, input, params = {}) {
    if (!(dt > 0)) return;
    dt = Math.min(dt, 0.1);
    s.t += dt;
    const manual = !!params.g_manual;
    // speed: the speed slider's cruise, tucked or dragged by the pitch fader; it eases there as a
    // board on a hill does
    const cruise = (4 + 12 * (params.genA ?? 0.45)) * (1 + 0.45 * clamp(input.stickY || 0, -1, 1));
    s.v += (cruise - s.v) * ease(dt, 0.5);
    s.v = Math.max(1, s.v);
    const v = s.v, kRoad = curve(s.s);

    // the lean it wants
    let want;
    if (manual) want = clamp(input.stickX || 0, -1, 1) * MAX_LEAN;
    else {
      // follow a line that weaves across the lane: the carve slider how far, the bass knob how hard
      const carve = params.genB ?? 0.5, hard = 0.6 + 0.8 * (input.throttle ?? 0.5);
      s.carveT += dt * hard * (0.9 + 0.25 * v / 10);
      const target = clamp(LANE + carve * 1.9 * Math.sin(s.carveT * 0.95) + carve * 0.5 * Math.sin(s.carveT * 0.37 + 1), 1.5, CURB - 1.1);          // in the right half, off the dirt in the middle
      // aim at a point ahead on that line; the curvature that gets there, on top of the road's
      const ahead = Math.max(4, v * 0.85);
      const psiWant = -Math.atan2(target - s.d, ahead);          // to go right (d up) it points right (psi down)
      const k = kRoad + (s.psi - psiWant) * 2.2 / ahead;
      want = clamp(Math.atan(k * v * v / G), -MAX_LEAN, MAX_LEAN);
    }
    // the lean: a body tipping over and caught, quick but not instant, a little overshoot
    const acc = (want - s.lean) * 38 - s.leanVel * 10.5;
    s.leanVel += acc * dt;
    s.lean = clamp(s.lean + s.leanVel * dt, -MAX_LEAN - 0.1, MAX_LEAN + 0.1);

    // the carve: curvature from the lean, along the road in its own frame
    const k = clamp(G * Math.tan(s.lean) / (v * v), -0.45, 0.45);          // no tighter than a board's trucks turn
    const ds = v * Math.cos(s.psi) / Math.max(0.2, 1 - kRoad * s.d) * dt;
    s.s += ds;
    s.d += -v * Math.sin(s.psi) * dt;
    s.psi = clamp(wrap(s.psi - v * k * dt + kRoad * ds), -1.3, 1.3);          // never turned back up the hill
    s.roll += v * dt;          // the wheels' travel
    // the curbs: it glances off, losing the heading into them and a little speed
    if (Math.abs(s.d) > CURB) {
      const side = Math.sign(s.d);
      s.d = side * CURB;
      if (-Math.sin(s.psi) * side > 0) { s.psi *= 0.2; if (s.t - s.scrape > 0.5) s.v *= 0.92; s.scrape = s.t; }
    }
    // the camera: behind, sliding across after the skater; the jog takes it round, and it comes
    // back behind three seconds after the jog is left alone
    s.camD += (s.d - s.camD) * ease(dt, 1.2);
    const jog = input.jog || 0;
    if (jog) { s.camYaw = wrap(s.camYaw + jog * 0.03); s.jogIdle = 0; }
    else { s.jogIdle += dt; if (s.jogIdle > 3) s.camYaw *= 1 - ease(dt, 0.8); }
    const beat = input.tempo && input.tempo.beat;
    s.cut = beat != null ? Math.floor(beat / 16) : Math.floor(s.t / 8);
  }
  const state = () => ({ t: s.t, s: s.s, d: s.d, psi: s.psi, v: s.v, lean: s.lean, leanVel: s.leanVel, roll: s.roll, camD: s.camD, camYaw: s.camYaw, scrape: s.scrape, cut: s.cut });
  return { step, state, restart };
}
