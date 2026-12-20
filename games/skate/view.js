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

import { L, curve, heading, height } from './sim.js';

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

  // ---- the sky, the light
  const sky = new THREE.Color(0xa9b8c4);
  scene.background = sky;
  scene.fog = new THREE.Fog(sky, 45, 210);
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
  if (boardG) {
    const b = boardG.scene;
    b.traverse((o) => { if (o.isMesh) o.position.set(0, 0, 0); });          // the file has it off to the side
    b.position.y = 0.081; lean.add(b);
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
  function pose(phi, vel, t, v, jolt) {
    for (const b of rig.all) { b.acc.identity(); b.used = false; }
    const toe = Math.max(0, phi), heel = Math.max(0, -phi), tuck = smooth((v - 9) / 7);
    const wob = (f, ph) => sin(TAU * f * t + ph);
    // the legs: knees bent over the toes, feet a little over shoulder width along the board; deeper
    // the harder it leans and the faster it goes
    const knee = 0.62 + 0.3 * toe + 0.4 * heel + 0.2 * tuck + 0.03 * wob(0.7, 0);
    LR('thigh', -knee, 0, 0); LR('shin', 1.9 * knee, 0, 0); LR('foot', -0.9 * knee, 0, 0);
    turn('thigh.L', 0, 0.2, 0.19); turn('thigh.R', 0, -0.05, -0.19);          // spread, the front knee turned to the nose
    turn('thigh.L', 0.25 * toe - 0.2 * heel); turn('thigh.R', 0.25 * toe - 0.2 * heel);
    // the hips and the back: bent forward, more on the heel side (sitting back, the chest over
    // the knees) and in a tuck; the shoulders opened to the nose
    turn('spine', -0.12 * heel, 0.06, 0.04 * wob(0.31, 1));
    turn('spine.001', 0.3 + 0.35 * heel + 0.12 * toe + 0.25 * tuck, 0.03);
    turn('spine.002', 0.05, 0.06, 0.05 * wob(0.37, 2) - 0.1 * vel);
    turn('spine.003', -0.1, 0.08 - 0.15 * phi, -0.08 * vel);
    // looking down the road, into the turn
    turn('spine.005', -0.15, 0.5 - 0.12 * phi);
    turn('spine.006', -0.15 + 0.12 * tuck, 0.85 - 0.25 * phi, 0.06 * wob(0.23, 0.4));
    // the arms out along the board, a little forward and soft at the elbow: reaching forward when
    // falling back on the heels, back when over the toes, up when the lean changes fast; a flail
    // after a knock on the curb
    const lift = 0.32 + 0.55 * Math.min(1, Math.abs(vel)) + 0.9 * jolt * (0.5 + 0.5 * wob(3.1, 0));
    const reach = -0.1 - 0.7 * heel + 0.45 * toe;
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
    }
  }
  const va = new THREE.Vector3(), vb = new THREE.Vector3();

  // ---- the lettering: the mode and the speed, bottom left
  const hud = document.createElement('canvas'), hc = hud.getContext('2d');
  const hudTex = new THREE.CanvasTexture(hud);
  hudTex.magFilter = hudTex.minFilter = THREE.NearestFilter; hudTex.generateMipmaps = false; hudTex.colorSpace = THREE.SRGBColorSpace;
  const hudMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: hudTex, transparent: true, depthTest: false, depthWrite: false, fog: false }));
  hudMesh.renderOrder = 10; hudMesh.position.z = -1; hudMesh.frustumCulled = false;
  camera.add(hudMesh); scene.add(camera);
  let hudKey = '';
  function text(str, x, y, size, col, align = 'left') {
    hc.font = `900 ${size}px "Arial Black", Impact, sans-serif`; hc.textAlign = align;
    hc.fillStyle = '#000'; hc.fillText(str, x + 1.5, y + 1.5);
    hc.fillStyle = col; hc.fillText(str, x, y);
  }
  function drawHud(s, aspect, manual) {
    const H = 180, W = Math.round(H * aspect), kmh = Math.round(s.v * 3.6), km = (s.s / 1000).toFixed(1);
    const k = [W, kmh, km, manual].join();
    if (k === hudKey) return;
    hudKey = k;
    if (hud.width !== W || hud.height !== H) { hud.width = W; hud.height = H; }
    hc.clearRect(0, 0, W, H);
    text(String(kmh), 10, H - 14, 22, '#ffe14a');
    text('KM/H', 12 + hc.measureText(String(kmh)).width, H - 14, 8, '#ffffff');
    text(km + ' KM', 10, H - 40, 8, '#ffffff');
    text(manual ? 'MANUAL' : 'AUTO', W - 10, H - 14, 9, manual ? '#ff7a4a' : '#9fe0ff', 'right');
    hudTex.needsUpdate = true;
  }

  // ---- every frame
  const pos = new THREE.Vector3(), ahead = new THREE.Vector3(), cam = new THREE.Vector3(), look = new THREE.Vector3();
  function update(s, dt, p) {
    s = s || { t: 0, s: 0, d: 2.6, psi: 0, v: 7, lean: 0, leanVel: 0, roll: 0, camD: 2.6, camYaw: 0, scrape: -10 };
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
    skater.position.y += 0.0025 * sin(s.roll * 9.3) + 0.0015 * sin(s.roll * 23.1);          // the grain of the tarmac
    skater.rotation.set(Math.atan(-slope), heading(s.s) + s.psi, 0);
    lean.rotation.z = s.lean;
    const jolt = Math.max(0, 1 - (s.t - s.scrape) / 0.8);
    pose(s.lean, s.leanVel, s.t, s.v, jolt);

    // the camera: behind on the road, sliding across after the skater, a little higher and further
    // the further the camera slider; the jog takes it round
    const c = p.genC ?? 0.4, back = 3.2 + 5 * c + 0.12 * s.v, up = 1.4 + 2.4 * c;
    at(s.s - back, s.camD * 0.85, cam, up);
    if (s.camYaw) {
      const dx = cam.x - pos.x, dz = cam.z - pos.z, cy = cos(s.camYaw), sy = sin(s.camYaw);
      cam.x = pos.x + dx * cy + dz * sy; cam.z = pos.z - dx * sy + dz * cy;
    }
    at(s.s + 3 + 0.3 * s.v, s.d * 0.6 + s.camD * 0.4, ahead, 0.9);
    look.copy(pos).lerp(ahead, 0.55 * (1 - Math.min(1, Math.abs(s.camYaw)))); look.y = pos.y + 0.9 + (ahead.y - pos.y) * 0.4;
    camera.position.copy(cam);
    camera.lookAt(look);
    camera.rotateZ(-0.08 * s.lean);
    sun.position.set(pos.x + 30, pos.y + 60, pos.z + 20); sun.target.position.copy(pos);
    // the lettering, sized to the view
    const h = 2 * Math.tan((camera.fov * Math.PI) / 360);
    hudMesh.scale.set(h * camera.aspect, h, 1);
    drawHud(s, camera.aspect, !!p.g_manual);
  }
  function dispose() { hudTex.dispose(); skirt.dispose(); }
  return { update, dispose };
}
