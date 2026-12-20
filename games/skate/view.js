// Downhill, as it looks (see sim.js). The road is road.glb, a piece 11 m long (along its x) with the
// grass verges either side, laid end to end along the road's curve and bent to it: a pool of pieces
// that are taken from behind the skater and laid again ahead, each bent anew for where it now lies.
// Beyond the verges, a skirt of the same grass rolls away into hills; trees (trees.glb) and the odd
// drum stand about, placed by the piece's number, so every stage sets them where the others do.
//
// The world is laid out from an anchor: a piece of road placed at the origin, the rest chained to it
// forward and back. Only where things are relative to each other matters (the camera follows the
// skater), so a stage that joins late, or a road that has run far from its anchor, takes a new
// anchor near the skater and lays everything again.
//
// The skater is fafs (choose_character's, on the Rigify rig: spine .. spine.006 the head,
// upper_arm, forearm, thigh, shin, foot, .L and .R) on skate.glb, posed here by turning bones about
// the rig's own axes (x the character's left, y up, z its front), as choose_character does: regular
// stance, left foot forward, side on, knees bent, looking down the road, arms out for balance.
// Rider and board lean together into the turn, toe side (forward) for a right turn, heel side for a
// left; the knees, the hips and the arms answer the lean and how fast it changes.

import { L, curve, heading, height, OLLIE, ollieHeight } from './sim.js';
import { createHud } from '../../js/game-hud.js';

const POOL = 26, BEHIND = 3;          // pieces laid: from three behind the skater, the rest ahead (about 250 m)
const N = 24;          // steps of the curve's samples along a piece
const REANCHOR = 200;          // pieces from the anchor before a new one is taken
const DECK = 0.114;          // the board's top above the road: wheels 0.081 under its middle, deck 0.033 over
const TAU = Math.PI * 2, sin = Math.sin, cos = Math.cos;
const smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const hash = (n) => { let x = Math.imul(n | 0, 0x9e3779b1); x ^= x >>> 15; x = Math.imul(x, 0x85ebca6b); x ^= x >>> 13; return ((x >>> 0) % 100000) / 100000; };
function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// The land beyond the verges: hills growing out of the flat from 26 m off the road's middle, a
// function of where along and across, so the pieces meet.
function hill(s, d) {
  const a = Math.abs(d), ramp = smooth((a - 26) / 30) * (1 + a / 45);
  return ramp * (1.6 * sin(s / 31 + d / 19) * sin(d / 13 - s / 57) + 1.4 * sin(s / 83 - d / 41) + 0.9);
}

export async function createView({ THREE, scene, camera, renderer, load, ps1 }) {
  const [roadG, boardG, treesG, drumG, riderG] = await Promise.all(['road.glb', 'skate.glb', 'trees.glb', 'drum.glb', '../choose_character/fafs.glb'].map((f) => load(f).catch((e) => { console.error('skate: ' + f, e); return null; })));

  // ---- the sky, the light. The sky slider: at 1 a grey sky and the haze into it; below it the sky is
  // cleared to see-through (the deck lays the game over the other one, gl.js) and the haze darkens
  // with it, to black at 0, so the far road fades out rather than ending
  const SKY = new THREE.Color(0xa9b8c4), SNOWSKY = new THREE.Color(0xd8e0ea), skyNow = new THREE.Color(), sky = new THREE.Color();
  scene.fog = new THREE.Fog(SKY.clone(), 45, 210);
  const hemi = new THREE.HemisphereLight(0xdfe8ff, 0x4a5a32, 1.5); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1d8, 1.6); scene.add(sun); scene.add(sun.target);

  // ---- the road: the piece's own geometry, and the skirt of grass beyond it, both in the piece's
  // frame (x along it from -L/2 to L/2, z across it: + to the right, y up), bent copies of them laid
  let roadMat = null, base = null;
  if (roadG) roadG.scene.traverse((o) => { if (o.isMesh && !base) { base = o.geometry; roadMat = o.material; } });
  if (!base) { base = new THREE.PlaneGeometry(L, 12, 6, 4).rotateX(-Math.PI / 2); roadMat = ps1.material({ color: 0x666666 }); }
  const skirt = (() => {
    const xs = [0, 1, 2, 3, 4, 5, 6].map((i) => -L / 2 + (L * i) / 6), pos = [], uv = [], idx = [];
    const ROWS = 31, STEP = 4.7, EDGE = 24.73;          // the verge's grass goes on, flipping its texture as the road's does
    for (const side of [-1, 1]) {
      const at = pos.length / 3;
      for (let r = 0; r < ROWS; r++) for (const x of xs) {
        pos.push(x, 0.16, side * (EDGE + r * STEP));
        uv.push(r % 2 ? 1.0 : 0.586, (x + L / 2) / L);
      }
      for (let r = 0; r < ROWS - 1; r++) for (let c = 0; c < 6; c++) {
        const a = at + r * 7 + c, b = a + 1, e = a + 7, f = e + 1;
        if (side > 0) idx.push(a, e, b, b, e, f); else idx.push(a, b, e, b, f, e);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  })();
  // a copy that shares the texture coordinates and the triangles, with its own corners to bend
  const bendable = (g) => {
    const c = new THREE.BufferGeometry();
    c.setAttribute('position', g.attributes.position.clone());
    c.setAttribute('normal', g.attributes.normal.clone());
    if (g.attributes.uv) c.setAttribute('uv', g.attributes.uv);
    if (g.index) c.setIndex(g.index);
    c.userData.src = g;
    return c;
  };

  // ---- the chain: for each piece k (from s = k·L), its origin from the anchor and its middle line,
  // sampled N times along it from that origin
  let anchor = null, anchorY = 0;
  const chain = new Map();
  function samples(k) {
    const sx = new Float64Array(N + 1), sz = new Float64Array(N + 1), ds = L / N;
    for (let i = 0; i < N; i++) {
      const h = heading(k * L + (i + 0.5) * ds);
      sx[i + 1] = sx[i] + sin(h) * ds; sz[i + 1] = sz[i] + cos(h) * ds;
    }
    return { sx, sz, ox: 0, oz: 0 };
  }
  function piece(k) {
    let p = chain.get(k);
    if (p) return p;
    // walk to it from the nearest piece known, towards the anchor's side
    const dir = k > anchor ? -1 : 1;
    let j = k;
    while (!chain.has(j)) j += dir;
    for (j -= dir; dir < 0 ? j <= k : j >= k; j -= dir) {
      const q = samples(j);
      if (dir < 0) { const prev = chain.get(j - 1); q.ox = prev.ox + prev.sx[N]; q.oz = prev.oz + prev.sz[N]; }
      else { const next = chain.get(j + 1); q.ox = next.ox - q.sx[N]; q.oz = next.oz - q.sz[N]; }
      chain.set(j, q);
    }
    return chain.get(k);
  }
  function reanchor(k) {
    anchor = k; anchorY = height(k * L); chain.clear();
    const p = samples(k); chain.set(k, p);
    for (const sl of slots) sl.k = null;
  }
  // a point of the world: s along, d to the right, its height over the road's middle
  function at(s, d, out, up = 0) {
    const k = Math.floor(s / L), p = piece(k), f = ((s - k * L) / L) * N, i = Math.min(N - 1, Math.floor(f)), u = f - i, h = heading(s);
    out.x = p.ox + p.sx[i] + (p.sx[i + 1] - p.sx[i]) * u - cos(h) * d;
    out.z = p.oz + p.sz[i] + (p.sz[i + 1] - p.sz[i]) * u + sin(h) * d;
    out.y = height(s) - anchorY + up;
    return out;
  }

  // lays a bent copy over piece k, in the frame of its origin
  function bend(geo, k, hills) {
    const src = geo.userData.src.attributes, P = geo.attributes.position, Nn = geo.attributes.normal, p = piece(k), s0 = k * L, y0 = height(s0);
    for (let v = 0; v < P.count; v++) {
      const x = src.position.getX(v), y = src.position.getY(v), z = src.position.getZ(v);
      const a = Math.min(L, Math.max(0, x + L / 2)), s = s0 + a, h = heading(s), f = (a / L) * N, i = Math.min(N - 1, Math.floor(f)), u = f - i;
      const fx = sin(h), fz = cos(h), rx = -cos(h), rz = sin(h);
      P.setXYZ(v, p.sx[i] + (p.sx[i + 1] - p.sx[i]) * u + rx * z, height(s) - y0 + y + (hills ? hill(s, z) : 0), p.sz[i] + (p.sz[i + 1] - p.sz[i]) * u + rz * z);
      const nx = src.normal.getX(v), ny = src.normal.getY(v), nz = src.normal.getZ(v);
      Nn.setXYZ(v, fx * nx + rx * nz, ny, fz * nx + rz * nz);
    }
    P.needsUpdate = true;
    if (hills) geo.computeVertexNormals(); else Nn.needsUpdate = true;
    geo.computeBoundingSphere();
  }

  // ---- what stands about: the trees' kinds and the drum, each laid flat at its own origin
  const kinds = [];
  if (treesG) treesG.scene.traverse((o) => { if (o.isMesh) kinds.push({ geometry: o.geometry, material: o.material, conifer: /fir_\d|tree_fir/.test(o.name) }); });
  let drum = null;
  if (drumG) drumG.scene.traverse((o) => { if (o.isMesh && !drum) drum = o; });
  const TREES = 9;
  const slots = [];
  for (let n = 0; n < POOL; n++) {
    const group = new THREE.Group();
    const road = new THREE.Mesh(bendable(base), roadMat), grass = new THREE.Mesh(bendable(skirt), roadMat);
    group.add(road, grass);
    const trees = [];
    if (kinds.length) for (let j = 0; j < TREES; j++) { const m = new THREE.Mesh(kinds[0].geometry, kinds[0].material); scene.add(m); trees.push(m); }
    const prop = drum ? new THREE.Mesh(drum.geometry, drum.material) : null;
    if (prop) scene.add(prop);
    scene.add(group);
    slots.push({ k: null, group, road, grass, trees, prop });
  }
  const tp = new THREE.Vector3();
  function lay(sl, k) {
    sl.k = k;
    const p = piece(k);
    bend(sl.road.geometry, k, false); bend(sl.grass.geometry, k, true);
    sl.group.position.set(p.ox, height(k * L) - anchorY, p.oz);
    // the trees: on the verges and the hills, never on the road or the pavement
    const r = mulberry32(k * 7919 + 13);
    sl.trees.forEach((m) => {
      const kind = kinds[Math.floor(r() * kinds.length)], side = r() < 0.5 ? -1 : 1, near = r() < 0.35;
      const d = side * (near ? 9 + r() * 14 : 24 + r() * 85), s = k * L + r() * L;
      m.geometry = kind.geometry; m.material = kind.material;
      at(s, d, m.position, 0.16 + hill(s, d) - 0.1);
      m.rotation.y = r() * TAU; m.scale.setScalar(0.75 + r() * 0.6);
    });
    if (sl.prop) {          // now and then a drum left on the verge
      const show = hash(k * 31 + 5) < 0.18, side = hash(k * 17) < 0.5 ? -1 : 1, s = k * L + hash(k * 3 + 1) * L;
      sl.prop.visible = show;
      if (show) {
        at(s, side * (7.2 + 2 * hash(k * 11)), sl.prop.position, 0.16);
        const fallen = hash(k * 13) < 0.5;
        sl.prop.rotation.set(fallen ? Math.PI / 2 : 0, hash(k * 19) * TAU, 0);
        sl.prop.position.y += fallen ? 0.35 : 0.2;
      }
    }
  }

  // ---- the board and the rider: skater (on the road, turned to the board's heading and the slope)
  // > lean (rolled into the turn about the wheels' line) > board, and rider (side on, facing the
  // board's right) > body (shifted so the ankles sit over the deck) > fafs
  const skater = new THREE.Group(); skater.rotation.order = 'YXZ'; scene.add(skater);
  const lean = new THREE.Group(); skater.add(lean);
  // ---- the snow slider: from the skate on a spring road to a snowboard on a snowed-in one. The
  // textures go white on top of their PS1 shading (ps1.js), keeping enough of their light and dark
  // to read as packed snow with the road's tracks in it: the verges' grass (anything green) all the
  // way, the road most of the way, the trees and the drum frosted. The board grows into a snowboard,
  // flatter and longer, riding sunk in the snow with its wheels under it; the stance a little wider.
  // Snow falls round the camera.
  const snowAmt = { value: 0 };
  function snowy(m, k, green) {
    if (!m || m.userData.snowy) return;
    m.userData.snowy = true;
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      prev.call(m, sh, r);
      sh.uniforms.snowAmt = snowAmt; sh.uniforms.snowK = { value: k }; sh.uniforms.snowG = { value: green };
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float snowAmt, snowK, snowG;')
        .replace('diffuseColor *= sampledDiffuseColor;', `diffuseColor *= sampledDiffuseColor;
    if (snowAmt > 0.0) {
      float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
      float grassy = snowG * smoothstep(0.0, 0.06, diffuseColor.g - max(diffuseColor.b, diffuseColor.r * 0.9));
      vec3 snowC = vec3(0.80, 0.84, 0.90) * (0.86 + 0.5 * (lum - 0.4));
      diffuseColor.rgb = mix(diffuseColor.rgb, snowC, clamp(snowAmt * mix(snowK, 1.0, grassy), 0.0, 1.0));
    }`);
    };
    m.customProgramCacheKey = () => 'ps1-snow';
    m.needsUpdate = true;
  }
  snowy(roadMat, 0.82, 1);
  for (const kd of kinds) snowy(kd.material, 0.5, 0);
  if (drum) snowy(drum.material, 0.35, 0);
  const FLAKES = 900, flakeBox = 36, flakeH = 18;
  const flakeG = new THREE.BufferGeometry(), flakeP = new Float32Array(FLAKES * 3), flakeSeed = new Float32Array(FLAKES * 3);
  { const r = mulberry32(99); for (let i = 0; i < FLAKES * 3; i++) flakeSeed[i] = r(); }
  flakeG.setAttribute('position', new THREE.BufferAttribute(flakeP, 3));
  const flakes = new THREE.Points(flakeG, new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false }));
  flakes.frustumCulled = false; flakes.visible = false; scene.add(flakes);
  const wrapIn = (v, size) => ((v % size) + size) % size - size / 2;
  function snowfall(t, k) {
    flakes.visible = k > 0.02; flakes.material.opacity = Math.min(1, k * 1.4);
    if (!flakes.visible) return;
    const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
    for (let i = 0; i < FLAKES; i++) {
      const a = flakeSeed[i * 3], b = flakeSeed[i * 3 + 1], c = flakeSeed[i * 3 + 2], fall = t * (0.9 + 0.6 * c);
      const x = a * flakeBox + 0.4 * sin(t * (0.5 + c) + b * 9), z = b * flakeBox + 0.4 * cos(t * (0.4 + a) + c * 9), y = c * flakeH - fall;
      flakeP[i * 3] = cx + wrapIn(x - cx, flakeBox); flakeP[i * 3 + 1] = cy + wrapIn(y - cy, flakeH); flakeP[i * 3 + 2] = cz + wrapIn(z - cz, flakeBox);
    }
    flakeG.attributes.position.needsUpdate = true;
  }
  let snowNow = 0;

  // the board hangs from its tail (TAIL behind its middle), so an ollie's pop pitches it up about there
  let board = null;
  const TAIL = 0.3, deck = new THREE.Group(); deck.position.z = -TAIL; lean.add(deck);
  if (boardG) {
    const b = boardG.scene;
    b.traverse((o) => { if (o.isMesh) o.position.set(0, 0, 0); });          // the file has it off to the side
    b.position.set(0, 0.081, TAIL); deck.add(b); board = b;
  }
  const rider = new THREE.Group(); rider.position.y = DECK; rider.rotation.y = -Math.PI / 2; lean.add(rider);
  const body = new THREE.Group(); rider.add(body);
  const rig = { bones: {}, all: [], ankleY: 0.08 };
  if (riderG) {
    const model = riderG.scene;
    model.updateMatrixWorld(true);
    model.traverse((o) => {
      if (o.isBone) {
        const W = o.getWorldQuaternion(new THREE.Quaternion());
        const b = { bone: o, rest: o.quaternion.clone(), W, Wi: W.clone().invert(), acc: new THREE.Quaternion(), used: false };
        rig.all.push(b); rig.bones[o.name] = b;
      }
      if (o.isMesh) o.frustumCulled = false;
    });
    const foot = rig.bones[THREE.PropertyBinding.sanitizeNodeName('foot.L')];
    if (foot) rig.ankleY = foot.bone.getWorldPosition(new THREE.Vector3()).y;          // the ankle over the sole
    body.add(model);
  }
  const qd = new THREE.Quaternion(), qt = new THREE.Quaternion(), eu = new THREE.Euler();
  const clean = {}, sane = (n) => clean[n] || (clean[n] = THREE.PropertyBinding.sanitizeNodeName(n));
  // a bone turned about the rig's axes, on top of its earlier turns this frame (choose_character)
  function turn(name, x, y = 0, z = 0) {
    const b = rig.bones[sane(name)];
    if (!b) return;
    b.acc.premultiply(qd.setFromEuler(eu.set(x, y, z, 'YXZ'))); b.used = true;
  }
  const LR = (name, x, y, z) => { turn(name + '.L', x, y, z); turn(name + '.R', x, -y, -z); };
  const footL = () => rig.bones[sane('foot.L')], footR = () => rig.bones[sane('foot.R')];

  // the stance and the balance. phi the lean (+ toe side, a right turn), vel how fast it changes,
  // t the time, v the speed, jolt from 1 just after a curb down to 0
  // An ollie u seconds in (OLLIE in sim.js): down into a crouch, the tail snapped (the board up on
  // its tail, nose high, the legs springing straight), the front foot dragging it level as the knees
  // come up to the chest at the top, then the legs reaching down for the landing and soaking it up.
  // Its board's height and pitch, how much more the knees bend (the front one more in the pop), and
  // the arms thrown up. A kickflip (flip) is the same with the front foot flicked out off the nose on
  // the way up, the board spinning a whole turn round its length under the feet (the heel edge going
  // down first, as it does for a regular rider), the feet held up out of its way (gap) until they
  // catch it level at the top and ride it down.
  const ol = { h: 0, pitch: 0, knee: 0, front: 0, arms: 0, back: 0, spin: 0, gap: 0, kick: 0 };
  function ollie(u, flip) {
    ol.h = ol.pitch = ol.knee = ol.front = ol.arms = ol.back = ol.spin = ol.gap = ol.kick = 0;
    if (!(u >= 0 && u < OLLIE.end)) return ol;
    const a = u - OLLIE.pop, air = OLLIE.land - OLLIE.pop;
    if (a < 0) { const c = smooth(u / OLLIE.pop); ol.knee = 0.45 * c; ol.back = 0.25 * c; ol.arms = -0.25 * c; return ol; }
    ol.h = ollieHeight(u);
    if (u < OLLIE.land) {
      const f = a / air;
      ol.pitch = a < 0.05 ? -0.5 * smooth(a / 0.05) : -0.5 * (1 - smooth((a - 0.05) / 0.17)) + 0.06 * smooth((f - 0.75) / 0.2);
      ol.knee = a < 0.06 ? 0.45 * (1 - smooth(a / 0.06)) - 0.3 * sin((Math.PI * a) / 0.06) : 0.55 * sin(Math.PI * Math.min(1, (a - 0.06) / (air - 0.12)));
      ol.front = 0.35 * Math.max(0, -ol.pitch) / 0.5;
      ol.arms = 0.55 * sin(Math.PI * f);
      ol.back = 0.15 * sin(Math.PI * f);
      if (flip) {
        const w = (x) => Math.min(1, Math.max(0, x));
        ol.spin = -TAU * smooth((a - 0.06) / 0.3);
        ol.gap = 0.14 * sin(Math.PI * w((a - 0.03) / 0.4));
        ol.kick = sin(Math.PI * w((a - 0.02) / 0.2));
        ol.pitch *= 0.7;
        ol.arms += 0.2 * ol.kick;
      }
    } else {
      const l = (u - OLLIE.land) / (OLLIE.end - OLLIE.land);
      ol.knee = 0.5 * sin(Math.PI * l); ol.back = 0.2 * sin(Math.PI * l); ol.arms = -0.2 * sin(Math.PI * l);
    }
    return ol;
  }

  function pose(phi, vel, t, v, jolt, o = ol) {
    for (const b of rig.all) { b.acc.identity(); b.used = false; }
    const toe = Math.max(0, phi), heel = Math.max(0, -phi), tuck = smooth((v - 9) / 7);
    const wob = (f, ph) => sin(TAU * f * t + ph);
    // the legs: knees bent over the toes, feet a little over shoulder width along the board; deeper
    // the harder it leans and the faster it goes
    const knee = 0.62 + 0.3 * toe + 0.4 * heel + 0.2 * tuck + 0.03 * wob(0.7, 0) + o.knee;
    for (const [side, k] of [['.L', Math.min(1.3, Math.max(0.1, knee + o.front - 0.7 * o.kick))], ['.R', Math.min(1.3, knee)]]) {
      turn('thigh' + side, -k); turn('shin' + side, 1.9 * k); turn('foot' + side, -0.9 * k);
    }
    const spread = 0.19 + 0.08 * snowNow;          // a snowboard's stance a little wider
    turn('thigh.L', 0, 0.2, spread); turn('thigh.R', 0, -0.05, -spread);          // spread, the front knee turned to the nose
    if (o.kick) turn('thigh.L', -0.35 * o.kick, 0, 0.35 * o.kick);          // the kickflip's flick: the front foot out forward off the nose
    turn('thigh.L', 0.25 * toe - 0.2 * heel); turn('thigh.R', 0.25 * toe - 0.2 * heel);
    // the hips and the back: bent forward, more on the heel side (sitting back, the chest over
    // the knees) and in a tuck; the shoulders opened to the nose
    turn('spine', -0.12 * heel, 0.06, 0.04 * wob(0.31, 1));
    turn('spine.001', 0.3 + 0.35 * heel + 0.12 * toe + 0.25 * tuck + o.back, 0.03);
    turn('spine.002', 0.05, 0.06, 0.05 * wob(0.37, 2) - 0.1 * vel);
    turn('spine.003', -0.1, 0.08 - 0.15 * phi, -0.08 * vel);
    // looking down the road, into the turn
    turn('spine.005', -0.15, 0.5 - 0.12 * phi);
    turn('spine.006', -0.15 + 0.12 * tuck, 0.85 - 0.25 * phi, 0.06 * wob(0.23, 0.4));
    // the arms out along the board, a little forward and soft at the elbow: reaching forward when
    // falling back on the heels, back when over the toes, up when the lean changes fast; a flail
    // after a knock on the curb
    const lift = 0.32 + 0.55 * Math.min(1, Math.abs(vel)) + 0.9 * jolt * (0.5 + 0.5 * wob(3.1, 0)) + o.arms;
    const reach = -0.1 - 0.7 * heel + 0.45 * toe - 0.5 * Math.max(0, o.arms);
    turn('upper_arm.L', reach + 0.08 * wob(0.41, 0), 0, lift + 0.06 * wob(0.53, 0.7) + 0.35 * vel);
    turn('upper_arm.R', reach + 0.08 * wob(0.47, 2), 0, -(lift + 0.06 * wob(0.59, 1.9) - 0.35 * vel + 0.7 * jolt * wob(2.3, 1)));
    LR('forearm', 0, -0.7 - 0.12 * wob(0.5, 0.3), 0.25);
    LR('hand', 0.2, 0, -0.2);
    for (const b of rig.all) b.bone.quaternion.copy(b.rest).multiply(b.used ? qt.copy(b.Wi).multiply(b.acc).multiply(b.W) : qt.identity());
    // the ankles over the deck, the lower one standing on it, their middle over the board's middle
    const fl = footL(), fr = footR();
    if (fl && fr) {
      body.position.set(0, 0, 0); body.updateMatrixWorld(true);
      const a = fl.bone.getWorldPosition(va), b = fr.bone.getWorldPosition(vb);
      rider.worldToLocal(a); rider.worldToLocal(b);
      body.position.set(-(a.x + b.x) / 2, rig.ankleY - Math.min(a.y, b.y), -(a.z + b.z) / 2);
      body.position.y += o.h + Math.max(0, -o.pitch) * 0.12 + o.gap;          // up with the board, off its raised deck, over its flip
    }
  }
  const va = new THREE.Vector3(), vb = new THREE.Vector3();

  // ---- the lettering (game-hud.js, its own hud slider): the mode and the speed, bottom left
  const hud = createHud(THREE, scene, camera), hc = hud.c, text = hud.text;
  function drawHud(s, p, manual, name) {
    const kmh = Math.round(s.v * 3.6), km = (s.s / 1000).toFixed(1);
    if (!hud.begin([kmh, km, manual, name].join(), camera, p)) return;
    const W = hud.W, H = hud.H;
    text(String(kmh), 10, H - 14, 22, '#ffe14a');
    text('KM/H', 12 + hc.measureText(String(kmh)).width, H - 14, 8, '#ffffff');
    text(km + ' KM', 10, H - 40, 8, '#ffffff');
    text(manual ? 'MANUAL' : 'AUTO', W - 10, H - 14, 9, manual ? '#ff7a4a' : '#9fe0ff', 'right');
    if (name) text('CAM ' + name, 10, 18, 9, '#ffffff');
    hud.end();
  }

  // ---- the cameras. Each puts the camera somewhere from the state alone (so both stages agree) and
  // says what it looks at; angle (and the jog) turns it round that, 0 behind, 180 in front.
  //   chase         behind and above on the road, following its bends
  //   filmer        a filmer on a board just behind, low, wide and a little shaky, as in a skate video
  //   lead          in front on the road, rolling ahead and looking back
  //   side          alongside, level with the skater, a tracking shot
  //   board         down at the wheels, on the board and the feet
  //   face          close on the face, wherever the head turns
  //   first person  from the eyes, down the road (the head hidden); angle turns the look
  //   trackside     on tripods along the verge, the skater rolling up and past, the lens zoomed to keep
  //                 it framed, then a cut to the next one down the road, each side in turn
  //   aerial        straight down from high above
  //   drone         high up ahead, swinging slowly from side to side
  //   orbit         circling round the skater
  //   auto          cuts between them, every four bars (eight seconds until a tempo is known)
  const VIEWS = ['CHASE', 'FILMER', 'LEAD', 'SIDE', 'BOARD', 'FACE', 'FIRST PERSON', 'TRACKSIDE', 'AERIAL', 'DRONE', 'ORBIT'];
  const AUTO = [0, 7, 4, 3, 5, 2, 8, 1, 6, 9, 10, 7, 5, 1];          // the auto camera's order
  const POST = 70;          // the trackside tripods' spacing
  const head = () => rig.bones[sane('spine.006')];
  const hq = new THREE.Quaternion(), hFront = new THREE.Vector3(), hUp = new THREE.Vector3(), face = new THREE.Vector3(), tgt = new THREE.Vector3();
  let shown = -1, shownAt = -10, clock = 0;
  // the camera at dist from the target, turned th from the world's +z (th = the board's heading: behind)
  function around(target, th, dist, y) { cam.set(target.x - sin(th) * dist, y, target.z - cos(th) * dist); }
  // the camera turned by yaw round a point on the ground (the road-following views)
  function swing(cx, cz, yaw) {
    if (!yaw) return;
    const dx = cam.x - cx, dz = cam.z - cz, cy = cos(yaw), sy = sin(yaw);
    cam.x = cx + dx * cy + dz * sy; cam.z = cz - dx * sy + dz * cy;
  }
  function lens(fov, near) {
    if (Math.abs(camera.fov - fov) > 1e-3 || Math.abs(camera.near - near) > 1e-4) { camera.fov = fov; camera.near = near; camera.updateProjectionMatrix(); }
  }
  function shoot(s, p, view) {
    const c = p.genC ?? 0.4, z = 0.6 + 0.9 * c;          // the camera slider: nearer or further, in every view
    const yaw = ((p.g_angle ?? 0) * Math.PI) / 180 + (s.camYaw || 0), h = heading(s.s) + s.psi;
    const facing = 1 - Math.min(1, Math.abs(Math.atan2(sin(yaw), cos(yaw))));          // 1 behind, 0 from the side round to the front
    let fov = 60, near = 0.1, roll = 0;
    look.set(pos.x, pos.y + 0.9, pos.z);
    if (view === 0) {          // chase
      const back = (3.2 + 5 * c + 0.12 * s.v) * (0.8 + 0.2 * z), up = 1.4 + 2.4 * c;
      at(s.s - back, s.camD * 0.85, cam, up); swing(pos.x, pos.z, yaw);
      at(s.s + 3 + 0.3 * s.v, s.d * 0.6 + s.camD * 0.4, ahead, 0.9);
      look.lerp(ahead, 0.55 * facing); look.y = pos.y + 0.9 + (ahead.y - pos.y) * 0.4 * facing;
      roll = -0.08 * s.lean;
    } else if (view === 1) {          // filmer
      at(s.s - 1.6 * z, s.d + 0.5 * z, cam, 0.5 + 0.05 * sin(s.t * 2.3)); swing(pos.x, pos.z, yaw);
      cam.x += 0.04 * sin(s.t * 3.1 + 1); cam.y += 0.03 * sin(s.t * 4.7); cam.z += 0.04 * sin(s.t * 2.7);
      look.y = pos.y + 0.8; fov = 88; near = 0.05; roll = -0.12 * s.lean + 0.03 * sin(s.t * 1.7);
    } else if (view === 2) {          // lead
      at(s.s + 3.2 * z + 0.1 * s.v, s.camD * 0.85, cam, 1.1 + 0.5 * c); swing(pos.x, pos.z, yaw);
      look.y = pos.y + 0.85; fov = 55; roll = 0.05 * s.lean;
    } else if (view === 3) {          // side: from the middle of the road's side, so the skater is between the camera and the verge
      at(s.s + 0.4, s.camD - 3.6 * z, cam, 0.95); swing(pos.x, pos.z, yaw);
      at(s.s + 1.2, s.d, look, 0.8); fov = 55;
    } else if (view === 4) {          // board: from its front, off the toe side
      skater.localToWorld(tgt.set(0, 0.12, 0.05));
      around(tgt, h + 2.3 + yaw, 1.05 * z, pos.y + 0.16);
      look.copy(tgt); fov = 50; near = 0.03;
    } else if ((view === 5 || view === 6) && head()) {          // face, first person: from the head bone
      const hb = head();
      hb.bone.getWorldQuaternion(hq).multiply(hb.Wi);          // the rig's axes as the head carries them now
      hFront.set(0, 0, 1).applyQuaternion(hq); hUp.set(0, 1, 0).applyQuaternion(hq);
      hb.bone.getWorldPosition(face).addScaledVector(hUp, 0.1).addScaledVector(hFront, 0.04);
      if (view === 5) {
        const th = Math.atan2(-hFront.x, -hFront.z) + yaw;          // in front of the face
        around(face, th, 0.75 * z, face.y + 0.04);
        look.copy(face); fov = 45; near = 0.03;
      } else {
        cam.copy(face).addScaledVector(hFront, 0.1).addScaledVector(hUp, 0.02);
        const th = h + yaw, dy = height(s.s + 10) - height(s.s);
        look.set(cam.x + sin(th) * 10, cam.y + dy - 1.2, cam.z + cos(th) * 10);
        fov = 85; near = 0.05; roll = -0.6 * s.lean;
      }
    } else if (view === 7) {          // trackside
      const k = Math.floor((s.s + 22) / POST), side = k % 2 ? 1 : -1;
      at(k * POST + 26, side > 0 ? 8.2 : -7.4, cam, 1.55 + 0.16);
      const dist = cam.distanceTo(look);
      fov = Math.min(60, Math.max(9, (2 * Math.atan(2.2 / dist) * 180) / Math.PI));
    } else if (view === 8) {          // aerial
      cam.set(pos.x - sin(h) * 2, pos.y + 10 * z, pos.z - cos(h) * 2); swing(pos.x, pos.z, yaw);
      look.y = pos.y; fov = 50;
    } else if (view === 9) {          // drone
      around(pos, h + Math.PI * 0.82 + 0.7 * sin(s.t * 0.11) + yaw, 10 * z, pos.y + 4.5 * z + 1.2 * sin(s.t * 0.07));
      look.y = pos.y + 1;
    } else {          // orbit (and face or first person without a rig)
      around(pos, h + s.t * 0.35 + yaw, 3.6 * z, pos.y + 1.3 + 0.4 * sin(s.t * 0.21));
      look.y = pos.y + 0.85;
    }
    lens(fov, near);
    camera.position.copy(cam);
    camera.lookAt(look);
    if (roll) camera.rotateZ(roll);
  }

  // ---- every frame
  const pos = new THREE.Vector3(), ahead = new THREE.Vector3(), cam = new THREE.Vector3(), look = new THREE.Vector3();
  function update(s, dt, p) {
    s = s || { t: 0, s: 0, d: 2.6, psi: 0, v: 7, lean: 0, leanVel: 0, roll: 0, camD: 2.6, camYaw: 0, scrape: -10, cut: 0 };
    const kc = Math.floor(s.s / L);
    if (anchor === null || Math.abs(kc - anchor) > REANCHOR) reanchor(kc);
    // the pool: every piece from BEHIND back to the rest ahead laid, the ones fallen out of it taken
    const lo = kc - BEHIND, hi = lo + POOL - 1, have = new Set();
    for (const sl of slots) if (sl.k !== null && sl.k >= lo && sl.k <= hi) have.add(sl.k);
    let free = 0;
    for (let k = lo; k <= hi; k++) {
      if (have.has(k)) continue;
      while (slots[free].k !== null && slots[free].k >= lo && slots[free].k <= hi) free++;
      lay(slots[free], k);
    }
    for (const k of chain.keys()) if (k < lo - 2 || k > hi + 2) if (k !== anchor) chain.delete(k);

    // the skater
    at(s.s, s.d, pos);
    const slope = (height(s.s + 0.5) - height(s.s - 0.5));
    skater.position.copy(pos);
    // the snow slider: the board from a skate to a snowboard, sunk in the snow up to its deck
    snowNow = Math.min(1, Math.max(0, p.g_snow ?? 0));
    const sn = snowNow, sz = 1 + 0.95 * sn;
    if (board) { board.scale.set(1 + 0.3 * sn, 1 - 0.4 * sn, sz); board.position.set(0, 0.081 * (1 - sn), TAIL * sz); }
    deck.position.z = -TAIL * sz;
    rider.position.y = DECK + (0.022 - DECK) * sn;
    snowAmt.value = sn;
    skater.position.y += (1 - 0.8 * sn) * (0.0025 * sin(s.roll * 9.3) + 0.0015 * sin(s.roll * 23.1));          // the grain of the tarmac
    skater.rotation.set(Math.atan(-slope), heading(s.s) + s.psi, 0);
    lean.rotation.z = s.lean;
    const jolt = Math.max(0, 1 - (s.t - s.scrape) / 0.8);
    let view = Math.round(p.g_view ?? 0);
    if (!(view >= 0 && view < VIEWS.length)) view = AUTO[(((s.cut || 0) % AUTO.length) + AUTO.length) % AUTO.length];
    const hb = head();
    if (hb) hb.bone.scale.setScalar(view === 6 ? 0.001 : 1);          // first person: the head out of the way
    // the ollie: the board up and pitched about its tail
    ollie(s.t - (s.ollie ?? -10), !!s.flip);
    deck.position.y = ol.h; deck.rotation.x = ol.pitch;
    if (board) board.rotation.z = ol.spin;
    pose(s.lean, s.leanVel, s.t, s.v, jolt);
    skater.updateMatrixWorld(true);

    // the sky
    const skyK = Math.min(1, Math.max(0, p.g_sky ?? 0));
    skyNow.copy(SKY).lerp(SNOWSKY, snowNow);
    sky.copy(skyNow).multiplyScalar(skyK); scene.fog.color.copy(sky);
    if (skyK >= 1) scene.background = sky;
    else { scene.background = null; renderer.setClearColor(skyNow, skyK); }
    hemi.groundColor.setRGB(0.29 + 0.5 * snowNow, 0.35 + 0.45 * snowNow, 0.2 + 0.65 * snowNow);          // the light off the ground: grass, then snow          // the grey coming up over the other deck as the slider goes to 1

    shoot(s, p, view);
    snowfall(s.t, snowNow);
    sun.position.set(pos.x + 30, pos.y + 60, pos.z + 20); sun.target.position.copy(pos);
    // the lettering, sized to the view; the camera's name for two seconds after it changes
    clock += dt;
    if (view !== shown) { shown = view; shownAt = clock; }
    drawHud(s, p, !!p.g_manual, clock - shownAt < 2 ? VIEWS[view] : '');
  }
  function dispose() { flakeG.dispose(); flakes.material.dispose(); hud.dispose(); skirt.dispose(); }
  return { update, dispose };
}
