// Choose your character, as it looks (see sim.js). Nine characters, each a glTF of its own on the
// same Rigify rig (Blender's metarig: spine .. spine.006 the head, upper_arm, forearm, thigh, shin,
// foot, .L and .R), standing on pedestals in a ring and facing its middle, where the camera is.
// They come without animations: their idles are made here from the state's time, a different
// weird one each, by turning bones about the rig's own axes (x the character's left, y up, z its
// front), so the same few lines work on every bone whatever its roll.
// The style knob gives one another's idle (state.styles); the face knob takes the camera in until
// the nose fills the screen, following it as the head moves; angle turns them on their pedestals.
// The dance slider takes them off their pedestals into a line across the stage, all dancing the same
// routine, the camera pulled back in front of them. Everything moves to the music: the state's phase
// counts beats, and every move here is timed in them (a cycle of 1, 2, 4, 8 or 16).
// The environment slider fades everything but the characters out to see-through: the canvas has
// alpha, so on a deck the game is laid over the other one (gl.js).
// Over it all, the select screen's lettering: a canvas on a plane in front of the camera.

import { COUNT } from './sim.js';

const CHARS = [          // file, name, the idle, its style as the screen calls it
  ['bogi', 'BOGI', 'owl', 'OWL'],
  ['bole', 'BOLE', 'chicken', 'CHICKEN'],
  ['fafs', 'FAFS', 'ghost', 'GHOST'],
  ['marija', 'MARIJA', 'windmill', 'WINDMILL'],
  ['matvej', 'MATVEJ', 'disco', 'DISCO'],
  ['miros', 'MIROS', 'noodle', 'NOODLE'],
  ['rade', 'RADE', 'glitch', 'GLITCH'],
  ['rea', 'REA', 'balloon', 'BALLOON'],
  ['skoki', 'SKOKI', 'spring', 'SPRING'],
];
const STATS = ['VIBE', 'SOUP', 'WOBBLE', 'MYSTERY', 'TAXES', 'DRIP', 'GRAVITY', 'LORE', 'ELBOWS', 'FORKS', 'DAMP', 'RIZZ'];
const RING = 6, STEP = (Math.PI * 2) / COUNT, LIFT = 0.25;          // the ring's radius, the angle between two, the pedestal's height
const LINE_GAP = 0.95, LINE_Z = -0.5;          // the dance: side by side across the middle, facing +z
const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));

function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hash = (n) => { let x = Math.imul(n | 0, 0x9e3779b1); x ^= x >>> 15; x = Math.imul(x, 0x85ebca6b); x ^= x >>> 13; return ((x >>> 0) % 100000) / 100000; };
const TAU = Math.PI * 2, sin = Math.sin, cos = Math.cos;
const wave = (t, f, ph = 0) => sin(TAU * (f * t + ph));
const smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

export async function createView({ THREE, scene, camera, renderer, load, ps1 }) {
  // everything but the characters, faded by the environment slider: always transparent, so a change
  // of opacity needs no new shader
  const envMeshes = [];
  const envMat = (opts) => ps1.material({ transparent: true, ...opts });
  // ---- the stage: a checker floor, cut fine for the texture warp, fog into the dark
  const cv = document.createElement('canvas'); cv.width = cv.height = 32;
  const c = cv.getContext('2d');
  for (let y = 0; y < 32; y += 16) for (let x = 0; x < 32; x += 16) { c.fillStyle = (x + y) % 32 ? '#2a1f3d' : '#3b2a57'; c.fillRect(x, y, 16, 16); }
  c.fillStyle = '#4a3a6a'; c.fillRect(0, 0, 32, 1); c.fillRect(0, 0, 1, 32);
  const tiles = ps1.texture(new THREE.CanvasTexture(cv));
  tiles.wrapS = tiles.wrapT = THREE.RepeatWrapping; tiles.repeat.set(14, 14); tiles.colorSpace = THREE.SRGBColorSpace;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40, 30, 30), envMat({ map: tiles }));
  floor.rotation.x = -Math.PI / 2; scene.add(floor); envMeshes.push(floor);
  scene.fog = new THREE.Fog(0x120a20, 7, 22);
  const hemi = new THREE.HemisphereLight(0x8a7aff, 0x201028, 0.9); scene.add(hemi);
  const key = new THREE.PointLight(0xfff2d0, 30, 12, 1.5); scene.add(key);          // on the one in focus, from the camera's side
  const rim = new THREE.PointLight(0xff3fa0, 25, 10, 1.5); scene.add(rim);          // behind it, in the colour
  // pillars between them, a ring of tall ones further out, and stars that turn
  const pillarG = new THREE.CylinderGeometry(0.25, 0.3, 5, 6), stone = envMat({ color: 0x5a4a78, flatShading: true });
  for (let i = 0; i < COUNT; i++) {
    const a = (i + 0.5) * STEP, p = new THREE.Mesh(pillarG, stone);
    p.position.set(sin(a) * (RING + 1.2), 2.5, cos(a) * (RING + 1.2)); scene.add(p); envMeshes.push(p);
  }
  const stars = new THREE.Group(), starG = new THREE.OctahedronGeometry(0.12, 0), starM = envMat({ basic: true, color: 0xffffff, fog: false });
  const place = mulberry32(5);
  for (let i = 0; i < 120; i++) {
    const a = place() * TAU, y = 2 + place() * 14, r = 16 + place() * 4, m = new THREE.Mesh(starG, starM);
    m.position.set(sin(a) * r, y, cos(a) * r); m.scale.setScalar(0.5 + place() * 1.5); stars.add(m); envMeshes.push(m);
  }
  scene.add(stars);

  // ---- the pedestals and their beams of light
  const pedG = new THREE.CylinderGeometry(0.7, 0.85, LIFT, 8), beamG = new THREE.CylinderGeometry(0.2, 1.0, 7, 8, 1, true);
  beamG.translate(0, 3.5, 0);
  const slots = [];
  for (let i = 0; i < COUNT; i++) {
    const a = i * STEP, slot = new THREE.Group();
    slot.position.set(sin(a) * RING, 0, cos(a) * RING); slot.rotation.y = a + Math.PI;          // facing the middle
    const ped = new THREE.Mesh(pedG, envMat({ color: new THREE.Color().setHSL(i / COUNT, 0.5, 0.35), flatShading: true }));
    ped.position.y = LIFT / 2; slot.add(ped);
    const beam = new THREE.Mesh(beamG, ps1.material({ basic: true, color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    beam.renderOrder = 2; slot.add(beam); envMeshes.push(ped, beam);
    scene.add(slot);
    slots.push({ slot, ped, beam });
  }

  // ---- the characters
  const loaded = await Promise.all(CHARS.map(([file]) => load(file + '.glb').catch((e) => { console.error('choose_character: ' + file, e); return null; })));
  const qd = new THREE.Quaternion(), qt = new THREE.Quaternion(), eu = new THREE.Euler();
  const chars = loaded.map((g, i) => {
    if (!g) return null;
    const model = g.scene;
    model.updateMatrixWorld(true);
    const bones = {}, all = [], mats = [];
    model.traverse((o) => {
      if (o.isBone) {
        const W = o.getWorldQuaternion(new THREE.Quaternion());
        const b = { bone: o, rest: o.quaternion.clone(), W, Wi: W.clone().invert(), acc: new THREE.Quaternion(), used: false, accA: new THREE.Quaternion(), usedA: false };
        all.push(b); bones[o.name] = b;
      }
      if (o.isMesh) {
        o.frustumCulled = false;          // the bounds are the bind pose's; a ghost floats out of them
        for (const m of [].concat(o.material)) if (!mats.includes(m)) { mats.push(m); m.userData.base = m.color.clone(); }
      }
    });
    const head = bones[THREE.PropertyBinding.sanitizeNodeName('spine.006')];
    const body = new THREE.Group(); body.add(model); body.position.y = LIFT;
    // the holder carries it between its pedestal and its place in the line (update)
    const holder = new THREE.Group(); holder.add(body); scene.add(holder);
    return { holder, body, bones, all, mats, head, nose: head ? findNose(model, head.bone) : null };
  });

  // The tip of the nose, in the head bone's space: of the vertices that go mostly with the head, in
  // the face's height and near the middle, the one furthest forward (the rig faces +z). Without a
  // skinned head, a guess in front of the bone.
  function findNose(model, headBone) {
    const hp = headBone.getWorldPosition(new THREE.Vector3()), v = new THREE.Vector3();
    let best = null, bz = -Infinity;
    model.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      const hi = o.skeleton.bones.indexOf(headBone), g = o.geometry.attributes;
      if (hi < 0 || !g.skinIndex) return;
      for (let k = 0; k < g.position.count; k++) {
        const si = [g.skinIndex.getX(k), g.skinIndex.getY(k), g.skinIndex.getZ(k), g.skinIndex.getW(k)];
        const sw = [g.skinWeight.getX(k), g.skinWeight.getY(k), g.skinWeight.getZ(k), g.skinWeight.getW(k)];
        let wt = 0; for (let j = 0; j < 4; j++) if (si[j] === hi) wt += sw[j];
        if (wt < 0.5) continue;
        o.localToWorld(v.fromBufferAttribute(g.position, k));
        if (v.y < hp.y + 0.03 || v.y > hp.y + 0.24 || Math.abs(v.x - hp.x) > 0.05) continue;
        if (v.z > bz) { bz = v.z; best = v.clone(); }
      }
    });
    return headBone.worldToLocal(best || hp.clone().add(new THREE.Vector3(0, 0.12, 0.1)));
  }

  // a bone turned about the rig's axes (radians: x pitches forward (-) and back (+) a limb that hangs,
  // nods the head forward (+); y turns; z leans), on top of its earlier turns this frame and after
  // whatever its parents did. The turns D add up in rig space and the bone gets rest·W⁻¹·D·W, W its
  // rest orientation in the rig.
  // (three's loader drops the dots from node names: upper_arm.L is upper_armL in the scene)
  const clean = {}, sane = (n) => clean[n] || (clean[n] = THREE.PropertyBinding.sanitizeNodeName(n));
  function turn(ch, name, x, y = 0, z = 0) {
    const b = ch.bones[sane(name)];
    if (!b) return;
    b.acc.premultiply(qd.setFromEuler(eu.set(x, y, z, 'YXZ'))); b.used = true;
  }
  const LR = (ch, name, x, y, z) => { turn(ch, name + '.L', x, y, z); turn(ch, name + '.R', x, -y, -z); };
  const hang = (ch, by = 1) => { turn(ch, 'upper_arm.L', 0, 0, -0.9 * by); turn(ch, 'upper_arm.R', 0, 0, 0.9 * by); };          // from the A pose to the sides
  const crouch = (ch, d) => { LR(ch, 'thigh', -d, 0, 0); LR(ch, 'shin', 2 * d, 0, 0); LR(ch, 'foot', -d, 0, 0); ch.body.position.y -= 0.85 * (1 - cos(d)); };

  // ---- the idles: t in beats of the tempo, w how weird (the second slider)
  const IDLES = {
    // the head turns all the way round in jerks, a quarter on every beat, and the body bobs with it
    owl(ch, t, w) {
      hang(ch); LR(ch, 'upper_arm', 0, 0, 0.05 * wave(t, 0.5));
      const k = Math.floor(t), f = smooth((t - k) * 4);
      turn(ch, 'spine.006', 0.1 * wave(t, 0.5), (k + f) * (Math.PI / 2) * w, 0);
      turn(ch, 'spine.004', 0, 0, 0.15 * w * wave(t, 0.25));
      ch.body.position.y += 0.03 * Math.abs(wave(t, 0.5));
    },
    // pecking, wings flapping, knees bent
    chicken(ch, t, w) {
      hang(ch, 0.6); crouch(ch, 0.35);
      const flap = 0.5 + 0.5 * wave(t, 2);          // twice a beat
      turn(ch, 'upper_arm.L', 0, 0, 0.6 * w * flap); turn(ch, 'upper_arm.R', 0, 0, -0.6 * w * flap);
      turn(ch, 'forearm.L', 0, 0, -1.3); turn(ch, 'forearm.R', 0, 0, 1.3);
      const peck = Math.max(0, wave(t, 1, 0.25)) ** 3;          // down on the beat
      turn(ch, 'spine.002', 0.5 * w * peck); turn(ch, 'spine.006', 0.6 * w * peck - 0.2, 0.3 * wave(t, 0.25));
    },
    // floats and turns, limbs adrift in water
    ghost(ch, t, w) {
      hang(ch, 0.7);
      ch.body.position.y += 0.35 + 0.25 * w + 0.12 * wave(t, 0.25);          // a float a bar, a turn in four
      ch.body.rotation.y = 0.6 * w * wave(t, 1 / 16);
      ch.body.rotation.z = 0.12 * wave(t, 0.125);
      for (const [n, s] of [['thigh', 1], ['shin', -1], ['upper_arm', 1], ['forearm', -1], ['hand', 1]]) {
        turn(ch, n + '.L', 0.35 * w * wave(t, 0.25, s * 0.1), 0, 0.2 * w * wave(t, 0.125, 0.3));
        turn(ch, n + '.R', 0.35 * w * wave(t, 0.25, 0.5 + s * 0.1), 0, -0.2 * w * wave(t, 0.125, 0.7));
      }
      turn(ch, 'spine.006', 0.4 * wave(t, 0.125), 0, 0.5 * w * wave(t, 1 / 16, 0.2));
      turn(ch, 'spine.003', 0.2 * wave(t, 0.125, 0.4));
    },
    // both arms round and round, the other way each, a turn in two beats (in one when weirder)
    windmill(ch, t, w) {
      hang(ch);
      const a = TAU * t * (w > 1.2 ? 1 : 0.5);
      turn(ch, 'upper_arm.L', a, 0, -0.15); turn(ch, 'upper_arm.R', -a + 1, 0, 0.15);
      turn(ch, 'spine.003', 0, 0.25 * sin(a), 0.1 * cos(a));
      turn(ch, 'spine.006', 0, -0.3 * sin(a), 0);
      ch.body.position.y += 0.04 * Math.abs(sin(a));
    },
    // point up, point down, hips the other way
    disco(ch, t, w) {
      hang(ch);
      const beat = wave(t, 0.5, 0.25);          // up on one beat, down on the next
      turn(ch, 'upper_arm.R', 0, 0, -0.9 - 1.3 * (0.5 + 0.5 * beat) * w); turn(ch, 'upper_arm.R', -0.4, 0, 0);
      turn(ch, 'upper_arm.L', 0, 0, 0.2); turn(ch, 'forearm.L', 0, 0, 1.6); turn(ch, 'upper_arm.L', -0.3, 0, 0);
      turn(ch, 'spine', 0, 0, -0.18 * beat * w); turn(ch, 'spine.003', 0, 0.2 * beat, 0.25 * beat * w);
      LR(ch, 'thigh', 0, 0, 0.15 * beat);
      turn(ch, 'spine.006', 0.25 * Math.abs(wave(t, 0.5)), 0, -0.2 * beat);
    },
    // a wave up the spine, arms like noodles, the head pushed forward and back like a pigeon's
    noodle(ch, t, w) {
      hang(ch);
      ['spine.001', 'spine.002', 'spine.003', 'spine.004', 'spine.005'].forEach((n, k) => turn(ch, n, 0.06 * wave(t, 0.5, -k * 0.15), 0, 0.28 * w * wave(t, 0.5, -k * 0.15)));
      ['upper_arm', 'forearm', 'hand'].forEach((n, k) => {
        turn(ch, n + '.L', 0.4 * w * wave(t, 0.5, k * 0.2), 0, 0.5 * w * wave(t, 0.25, k * 0.18));
        turn(ch, n + '.R', 0.4 * w * wave(t, 0.5, 0.5 + k * 0.2), 0, 0.5 * w * wave(t, 0.25, 0.5 + k * 0.18));
      });
      const push = wave(t, 1);          // the pigeon's head, once a beat
      turn(ch, 'spine.005', 0.35 * push * w); turn(ch, 'spine.006', -0.35 * push * w);
    },
    // a broken tape: it holds a pose, then snaps to another, and every few seconds the head goes sideways
    glitch(ch, t, w) {
      hang(ch);
      const k = Math.floor(t * 4), r = (j) => (hash(k * 31 + j) - 0.5) * 2;          // a new pose every sixteenth
      const on = hash(Math.floor(t)) < 0.55;          // a beat of it, or a beat of calm
      const g = on ? w : 0.08 * w;
      turn(ch, 'spine.003', 0.4 * g * r(1), 0.6 * g * r(2), 0.4 * g * r(3));
      turn(ch, 'upper_arm.L', 1.2 * g * r(4), 0, 0.8 * g * r(5)); turn(ch, 'upper_arm.R', 1.2 * g * r(6), 0, 0.8 * g * r(7));
      turn(ch, 'forearm.L', 0, 0, -1.2 * g * Math.abs(r(8))); turn(ch, 'forearm.R', 0, 0, 1.2 * g * Math.abs(r(9)));
      const tilt = smooth((t % 4) - 2.6) * smooth(3.9 - (t % 4)) * 1.4;
      turn(ch, 'spine.006', 0.3 * g * r(10), 0.5 * g * r(11), tilt * w);
      ch.body.position.x = 0.06 * g * r(12);
      ch.body.rotation.y = on && hash(k * 7) < 0.15 ? Math.PI * w : 0;          // a frame now and then facing away
    },
    // breathes in until it swells and lifts off its feet, arms rising, then lets it all out
    balloon(ch, t, w) {
      const b = 0.5 + 0.5 * wave(t, 0.125), puff = b ** 2 * w;          // a breath in two bars
      hang(ch, 1 - 1.4 * puff);
      ch.body.scale.set(1 + 0.45 * puff, 1 - 0.12 * puff, 1 + 0.45 * puff);
      ch.body.position.y += 0.4 * puff ** 2 + 0.02 * wave(t, 4) * puff;
      turn(ch, 'spine.003', -0.25 * puff); turn(ch, 'spine.006', -0.4 * puff, 0.2 * wave(t, 0.5) * puff);
      LR(ch, 'thigh', 0, 0, 0.35 * puff); LR(ch, 'shin', 0, 0, -0.2 * puff);
    },
    // hops on the spot, knees down before each, arms up in the air, every third one a full turn
    spring(ch, t, w) {
      const T = 1, k = Math.floor(t / T), u = t / T - k, air = smooth((u - 0.25) / 0.05) * (1 - smooth((u - 0.9) / 0.06));
      const dip = u < 0.3 ? sin(u / 0.3 * Math.PI) : u > 0.88 ? sin((u - 0.88) / 0.12 * Math.PI) * 0.6 : 0;
      hang(ch, 1 - 2.6 * air);
      crouch(ch, 0.55 * dip);
      const up = u > 0.25 && u < 0.92 ? sin((u - 0.25) / 0.67 * Math.PI) : 0;
      ch.body.position.y += up * (0.3 + 0.6 * w);
      if (k % 3 === 2) ch.body.rotation.y = TAU * smooth((u - 0.25) / 0.65);
      LR(ch, 'thigh', -0.3 * up, 0, 0.1 * up); LR(ch, 'shin', 0.5 * up, 0, 0);
      turn(ch, 'spine.006', 0.3 * dip - 0.2 * up);
    },
  };

  // ---- the dance, all together: four bars over and over, every move on the beat. Knees down on each
  // beat and the head nodding all through; bars 1 and 2 raise the roof (both arms up, pumping), bar 3
  // a wave of arms up running down the line, bar 4 a step side to side and on its last beat all of
  // them turning round at once
  function dance(ch, t, w, i) {
    const bar = Math.floor(t / 4) % 4, b = t - Math.floor(t / 4) * 4;
    const dip = (0.5 + 0.5 * cos(TAU * t)) ** 2;          // 1 on the beat
    crouch(ch, 0.3 * dip);
    turn(ch, 'spine.001', 0, 0.1 * sin(Math.PI * t), 0.1 * w * sin(Math.PI * t));          // the hips, over two beats
    turn(ch, 'spine.006', 0.25 * dip, 0, -0.1 * sin(Math.PI * t));
    if (bar < 2) {
      hang(ch, 1 - 2.4 * (0.75 + 0.25 * dip));
      turn(ch, 'forearm.L', 0, 0, 0.8 * w * dip); turn(ch, 'forearm.R', 0, 0, -0.8 * w * dip);
    } else if (bar === 2) {
      const up = sin(Math.PI * Math.min(1, Math.max(0, (b - i * 0.3) / 1.3)));
      hang(ch, 1 - 2.6 * up); ch.body.position.y += 0.2 * w * up;
    } else {
      const side = sin(Math.PI * (t + 0.5));          // over one way on a beat, back on the next
      ch.body.position.x += 0.16 * w * side;
      hang(ch, 0.7); turn(ch, 'upper_arm.L', 0, 0, 0.6 * side); turn(ch, 'upper_arm.R', 0, 0, 0.6 * side);
      turn(ch, 'spine.003', 0, 0, -0.15 * side);
      if (b >= 3) ch.body.rotation.y = TAU * smooth(b - 3);
    }
  }

  const styleOf = (s, i) => (s.styles && s.styles[i] >= 0 ? s.styles[i] : i);          // an index into CHARS
  const rest = () => {};
  function run(ch, fn) {
    for (const b of ch.all) { b.acc.identity(); b.used = false; }
    ch.body.position.set(0, LIFT, 0); ch.body.rotation.set(0, 0, 0); ch.body.scale.setScalar(1);
    fn();
  }
  const bodyA = { p: new THREE.Vector3(), r: new THREE.Vector3(), s: new THREE.Vector3() };
  function pose(ch, i, s, w, angle) {
    const d = smooth(s.dance || 0), idle = IDLES[CHARS[styleOf(s, i)][2]];
    const t = s.phase + i;          // each its own place in its loop, a whole beat apart, so still on the beat
    run(ch, d < 1 ? () => idle(ch, t, w) : rest);
    if (d > 0) {          // the dance, blended over the idle: each bone's turn and the body's place
      for (const b of ch.all) { b.accA.copy(b.acc); b.usedA = b.used; }
      bodyA.p.copy(ch.body.position); bodyA.r.set(ch.body.rotation.x, ch.body.rotation.y, ch.body.rotation.z); bodyA.s.copy(ch.body.scale);
      run(ch, () => dance(ch, s.phase, w, i));
      if (d < 1) {
        for (const b of ch.all) if (b.used || b.usedA) { b.acc.slerpQuaternions(b.accA, b.acc, d); b.used = true; }
        ch.body.position.lerpVectors(bodyA.p, ch.body.position, d);
        ch.body.rotation.set(bodyA.r.x + (ch.body.rotation.x - bodyA.r.x) * d, bodyA.r.y + (ch.body.rotation.y - bodyA.r.y) * d, bodyA.r.z + (ch.body.rotation.z - bodyA.r.z) * d);
        ch.body.scale.lerpVectors(bodyA.s, ch.body.scale, d);
      }
    }
    for (const b of ch.all) b.bone.quaternion.copy(b.rest).multiply(b.used ? qt.copy(b.Wi).multiply(b.acc).multiply(b.W) : qt.identity());
    // the one just picked jumps and spins
    const u = (s.t - s.picked) / 0.9;
    if (i === s.sel && u >= 0 && u < 1) { ch.body.position.y += 0.7 * sin(u * Math.PI); ch.body.rotation.y += TAU * smooth(u); }
    ch.body.rotation.y += angle;          // the turntable
  }

  // ---- the lettering: a canvas the height of a few hundred lines, on a plane filling the view
  const hud = document.createElement('canvas'), hc = hud.getContext('2d');
  const hudTex = new THREE.CanvasTexture(hud);
  hudTex.magFilter = hudTex.minFilter = THREE.NearestFilter; hudTex.generateMipmaps = false; hudTex.colorSpace = THREE.SRGBColorSpace;
  const hudMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: hudTex, transparent: true, depthTest: false, depthWrite: false, fog: false }));
  hudMesh.renderOrder = 10; hudMesh.position.z = -1; hudMesh.frustumCulled = false;
  camera.add(hudMesh); scene.add(camera); envMeshes.push(hudMesh);
  let hudKey = '';
  function text(str, x, y, size, col, align = 'left') {
    hc.font = `900 ${size}px "Arial Black", Impact, sans-serif`; hc.textAlign = align; hc.textBaseline = 'alphabetic';
    hc.fillStyle = '#000'; hc.fillText(str, x + 2, y + 2);
    hc.fillStyle = col; hc.fillText(str, x, y);
  }
  function drawHud(s, aspect, hue) {
    const H = 180, W = Math.round(H * aspect), blink = Math.floor(s.t * 2) % 2, sel = Math.max(0, s.sel);
    const party = (s.dance || 0) > 0.5, bpm = Math.round(s.bpm || 120);
    const own = styleOf(s, sel) === sel, k = [W, sel, blink, hue.toFixed(2), styleOf(s, sel), party, bpm].join();
    if (k === hudKey) return;
    hudKey = k;
    if (hud.width !== W || hud.height !== H) { hud.width = W; hud.height = H; }
    hc.clearRect(0, 0, W, H);
    const accent = `hsl(${Math.round(hue * 360)}, 90%, 62%)`;
    // the title, across the top
    hc.fillStyle = 'rgba(0, 0, 0, 0.55)'; hc.fillRect(0, 6, W, 22);
    text(party ? 'PARTY MODE' : 'CHOOSE YOUR CHARACTER', W / 2, 23, 15, '#ffe14a', 'center');
    text(bpm + ' BPM', W - 8, 40, 8, accent, 'right');
    // the name, its style and three stats, bottom left
    const name = CHARS[sel][1], style = CHARS[styleOf(s, sel)][3] + (own ? '' : '*');
    hc.fillStyle = 'rgba(0, 0, 0, 0.55)'; hc.fillRect(8, H - 74, 132, 66);
    text('P1', 14, H - 60, 9, accent);
    text(name, 14, H - 42, 20, '#ffffff');
    text('STYLE: ' + style, 14, H - 31, 8, accent);
    for (let j = 0; j < 3; j++) {
      const label = STATS[Math.floor(hash(sel * 13 + j * 101) * STATS.length + j * 4) % STATS.length], v = 2 + Math.floor(hash(sel * 7 + j * 3 + 1) * 9);
      text(label, 14, H - 21 + j * 6, 6, '#c8c0e0');
      for (let b = 0; b < 10; b++) { hc.fillStyle = b < v ? accent : 'rgba(255, 255, 255, 0.15)'; hc.fillRect(56 + b * 8, H - 26 + j * 6, 6, 4); }
    }
    // the roster, bottom right: one box each, the one in focus lit
    const bx = W - 8 - COUNT * 15;
    for (let i = 0; i < COUNT; i++) {
      const x = bx + i * 15, on = i === sel;
      hc.fillStyle = on ? accent : 'rgba(0, 0, 0, 0.6)'; hc.fillRect(x, H - 24, 13, 16);
      hc.strokeStyle = on ? '#fff' : 'rgba(255, 255, 255, 0.35)'; hc.lineWidth = 1; hc.strokeRect(x + 0.5, H - 23.5, 12, 15);
      text(CHARS[i][1][0], x + 6.5, H - 12, 9, on ? '#000' : '#bbb', 'center');
    }
    if (blink) text('PRESS START', W - 8 - COUNT * 7.5, H - 32, 9, '#ffffff', 'center');
    hudTex.needsUpdate = true;
  }

  // ---- every frame
  const look = new THREE.Vector3(), sky = new THREE.Color(), headAt = new THREE.Vector3(), hv = new THREE.Vector3();
  // where the nose is, between the two the camera is between, as the head moves now
  function faceAt(cam) {
    const i0 = Math.max(0, Math.min(COUNT - 1, Math.floor(cam))), i1 = Math.min(COUNT - 1, i0 + 1), f = Math.max(0, Math.min(1, cam - i0));
    headAt.set(0, 0, 0);
    for (const [i, wt] of [[i0, 1 - f], [i1, f]]) {
      const ch = chars[i], a = i * STEP;
      if (ch && ch.head) { ch.holder.updateMatrixWorld(true); ch.head.bone.localToWorld(hv.copy(ch.nose)); }
      else hv.set(sin(a) * RING, 1.72 + LIFT, cos(a) * RING);
      headAt.addScaledVector(hv, wt);
    }
    return headAt;
  }
  function update(s, dt, p) {
    s = s || { t: 0, phase: 0, sel: 4, cam: 4, camVel: 0, picked: -10, orbit: 0, zoom: 0, styles: null, dance: 0, danceVel: 0, bpm: 120 };
    const dd = smooth(s.dance || 0);
    const w = 0.3 + 1.4 * (p.genB ?? 0.5), hue = ((p.genC ?? 0.5) + 0.42) % 1;
    const env = Math.min(1, Math.max(0, p.g_env ?? 1)), angle = ((p.g_angle ?? 0) * Math.PI) / 180;
    sky.setHSL(hue, 0.55, 0.06); scene.fog.color.copy(sky);
    // the environment: below 1 the sky is cleared to see-through and the rest fades with it
    if (env >= 1) scene.background = sky;
    else { scene.background = null; renderer.setClearColor(sky, env); }
    for (const m of envMeshes) { m.visible = env > 0.004; m.material.opacity = env; }
    rim.color.setHSL(hue, 0.9, 0.55); hemi.color.setHSL(hue, 0.5, 0.6);
    stars.rotation.y = s.t * 0.02;
    chars.forEach((ch, i) => {
      const focus = Math.max(0, 1 - Math.abs(s.cam - i));
      const sl = slots[i];
      sl.beam.material.opacity = env * (1 - dd) * 0.25 * focus * (0.85 + 0.15 * wave(s.phase, 1, 0.25));
      sl.beam.material.color.setHSL(hue, 0.6, 0.6);
      sl.ped.rotation.y = s.t * 0.5 * focus;
      if (!ch) return;
      // from its pedestal to its place in the line, hopping while it goes; the one in focus a step ahead
      const a = i * STEP, ry = a + Math.PI;
      ch.holder.position.set(sin(a) * RING, 0, cos(a) * RING).lerp(look.set((i - (COUNT - 1) / 2) * LINE_GAP, -LIFT, LINE_Z + 0.4 * focus), dd);
      ch.holder.position.y += Math.min(0.6, Math.abs(s.danceVel || 0) * 0.9) * sin(Math.PI * dd);
      ch.holder.rotation.y = ry + wrap(-ry) * dd;
      pose(ch, i, s, w, angle);
      for (const m of ch.mats) m.color.copy(m.userData.base).multiplyScalar(0.35 + 0.65 * focus + (0.4 - 0.4 * focus) * dd);
    });
    // the camera: in the ring's middle, looking out at the one in focus; swung out and rolled as it
    // travels. The face knob takes it in, by the same share of the way at every step of the knob,
    // from the whole body (3.1) to 5 cm off the nose, where the nose fills the picture; the look
    // goes over from the chest to the nose in the first part of it and then follows the nose
    // (up a jump, along a float). The pitch fader's zoom works on top.
    const a = s.cam * STEP, speed = Math.min(1.5, Math.abs(s.camVel)), face = Math.min(1, Math.max(0, p.g_face ?? 0));
    // with the dance it goes over to a wide shot of the line from the front
    const ox = sin(a) * RING, oz = cos(a) * RING;          // the one in focus (or between two)
    const ringO = a + Math.PI + s.orbit, o = ringO + wrap(s.orbit - ringO) * dd;
    look.set(ox, 1.1 + LIFT, oz).lerp(hv.set(0, 0.95, LINE_Z), dd);
    const whole = 3.1 + (5.8 - 3.1) * dd;
    let dist = whole * Math.pow(0.05 / whole, face) * Math.exp(-0.45 * s.zoom), camY = 1.35 + 0.1 * dd;
    if (face > 0) {
      const nose = faceAt(s.cam), k = smooth(face * 1.6);
      look.lerp(nose, k); camY += (nose.y - camY) * k;
    }
    dist += 1.2 * speed;
    const near = Math.min(0.1, Math.max(0.003, dist * 0.25));
    if (Math.abs(camera.near - near) > 1e-4) { camera.near = near; camera.updateProjectionMatrix(); }
    camera.position.set(look.x + sin(o) * dist, camY + 0.25 * speed, look.z + cos(o) * dist);
    camera.lookAt(look);
    camera.rotateZ(-0.12 * Math.max(-1.5, Math.min(1.5, s.camVel)));
    key.position.set(look.x + sin(o) * 2.2, 2.6, look.z + cos(o) * 2.2);
    key.distance = 12 + 6 * dd;
    rim.position.set(sin(a) * (RING + 1.4), 2.2, cos(a) * (RING + 1.4)).lerp(hv.set(0, 2.4, LINE_Z - 2.5), dd);
    // the lettering, sized to the view
    const h = 2 * Math.tan((camera.fov * Math.PI) / 360);
    hudMesh.scale.set(h * camera.aspect, h, 1);
    drawHud(s, camera.aspect, hue);
  }
  function dispose() { hudTex.dispose(); }
  return { update, dispose };
}
