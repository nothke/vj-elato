// Gem walk, as it looks (see sim.js for the game). Everything is made here in code, so the demo
// needs no files: a walker that is a real SkinnedMesh (seven bones, each box of it bound rigidly to
// one, as on the console) with a walk and an idle AnimationClip played through an AnimationMixer
// at the times the state gives, so both stages show the same pose. A game with modelled assets does
// the same with load('walker.glb'): its skinned mesh, its clips and its textures come in PS1 materials.

import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ARENA } from './sim.js';
import { createHud } from '../../js/game-hud.js';

function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export async function createView({ THREE, scene, camera, ps1 }) {
  // ---- the meadow: a checker of grass, finely cut so the texture warp bends but does not tear
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const c = cv.getContext('2d'), rnd = mulberry32(3);
  for (let y = 0; y < 64; y += 32) for (let x = 0; x < 64; x += 32) { c.fillStyle = (x + y) % 64 ? '#4f8a3a' : '#467f35'; c.fillRect(x, y, 32, 32); }
  for (let i = 0; i < 90; i++) { c.fillStyle = rnd() < 0.5 ? '#5c9a46' : '#3c6e2f'; c.fillRect(rnd() * 64 | 0, rnd() * 64 | 0, 2, 2); }
  const grass = ps1.texture(new THREE.CanvasTexture(cv));
  grass.wrapS = grass.wrapT = THREE.RepeatWrapping; grass.repeat.set(17, 17); grass.colorSpace = THREE.SRGBColorSpace;
  // a grid of 4 x 4 squares, as the console's games cut their floors: affine mapping bends a texture
  // the more the bigger the triangle, and over one long thin triangle it smears
  const ground = new THREE.Mesh(new THREE.PlaneGeometry((ARENA + 30) * 2, (ARENA + 30) * 2, 34, 34), ps1.material({ map: grass }));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);
  // trees and rocks around and about, the same every time
  const trunk = ps1.material({ color: 0x6b4a2b, flatShading: true }), leaves = ps1.material({ color: 0x2e6b34, flatShading: true }), stone = ps1.material({ color: 0x8a8580, flatShading: true });
  const coneG = new THREE.ConeGeometry(1.3, 3, 6), trunkG = new THREE.CylinderGeometry(0.2, 0.25, 1.2, 5), rockG = new THREE.DodecahedronGeometry(0.7, 0);
  const place = mulberry32(11);
  for (let i = 0; i < 70; i++) {
    const a = place() * Math.PI * 2, r = i < 40 ? ARENA + 2 + place() * 20 : 6 + place() * (ARENA - 8), x = Math.sin(a) * r, z = Math.cos(a) * r, k = 0.7 + place() * 0.8;
    if (i % 3) {
      const t = new THREE.Mesh(trunkG, trunk); t.position.set(x, 0.6 * k, z); t.scale.setScalar(k); scene.add(t);
      const l = new THREE.Mesh(coneG, leaves); l.position.set(x, (1.2 + 1.5) * k, z); l.scale.setScalar(k); l.rotation.y = place() * 6; scene.add(l);
    } else {
      const s = new THREE.Mesh(rockG, stone); s.position.set(x, 0.3 * k, z); s.scale.set(k, k * 0.7, k); s.rotation.set(place(), place() * 6, place()); scene.add(s);
    }
  }

  // ---- the walker: boxes bound to bones, one bone each
  const BONES = [          // name, parent, position in its parent
    ['hips', -1, [0, 1.0, 0]], ['chest', 0, [0, 0.1, 0]], ['head', 1, [0, 0.55, 0]],
    ['legL', 0, [0.15, 0, 0]], ['legR', 0, [-0.15, 0, 0]], ['armL', 1, [0.33, 0.5, 0]], ['armR', 1, [-0.33, 0.5, 0]],
  ];
  const bones = BONES.map(([name]) => { const b = new THREE.Bone(); b.name = name; return b; });
  BONES.forEach(([, parent, p], i) => { bones[i].position.set(...p); if (parent >= 0) bones[parent].add(bones[i]); });
  const PARTS = [          // bone, size, centre (in the bind pose, world), colour
    [0, [0.42, 0.22, 0.26], [0, 0.98, 0], '#2b3f8c'],
    [1, [0.5, 0.6, 0.28], [0, 1.38, 0], '#c8402e'],
    [2, [0.32, 0.32, 0.32], [0, 1.83, 0], '#f0c8a0'],
    [2, [0.22, 0.08, 0.06], [0, 1.86, 0.17], '#202020'],          // the eyes' band, so the front shows
    [3, [0.18, 0.9, 0.2], [0.15, 0.5, 0], '#2b3f8c'], [4, [0.18, 0.9, 0.2], [-0.15, 0.5, 0], '#2b3f8c'],
    [3, [0.2, 0.1, 0.3], [0.15, 0.05, 0.05], '#1a1a1a'], [4, [0.2, 0.1, 0.3], [-0.15, 0.05, 0.05], '#1a1a1a'],
    [5, [0.14, 0.62, 0.14], [0.33, 1.3, 0], '#c8402e'], [6, [0.14, 0.62, 0.14], [-0.33, 1.3, 0], '#c8402e'],
  ];
  const geos = PARTS.map(([bone, size, at, col]) => {
    const g = new THREE.BoxGeometry(...size).toNonIndexed(); g.translate(...at);
    const n = g.attributes.position.count, colour = new THREE.Color(col);
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [colour.r, colour.g, colour.b]).flat(), 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array(n * 4).fill(0).map((_, k) => (k % 4 ? 0 : bone)), 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Array(n * 4).fill(0).map((_, k) => (k % 4 ? 0 : 1)), 4));
    return g;
  });
  const body = new THREE.SkinnedMesh(mergeGeometries(geos), ps1.material({ vertexColors: true, flatShading: true }));
  geos.forEach((g) => g.dispose());
  body.add(bones[0]);
  body.updateMatrixWorld(true);          // the bones' bind pose, which the skeleton inverts
  body.bind(new THREE.Skeleton(bones));
  const walker = new THREE.Group(); walker.add(body); scene.add(walker);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.45, 8), ps1.material({ basic: true, color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.02; scene.add(shadow);

  // its clips: a stride a second, and breathing over three
  const X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1), q = new THREE.Quaternion();
  const swing = (name, axis, amp, phase, n, len) => {
    const times = [], values = [];
    for (let i = 0; i <= n; i++) { const t = i / n * len; times.push(t); q.setFromAxisAngle(axis, amp * Math.sin((t / len + phase) * Math.PI * 2)); values.push(q.x, q.y, q.z, q.w); }
    return new THREE.QuaternionKeyframeTrack(name + '.quaternion', times, values);
  };
  const bob = (len, n) => { const t = [], v = []; for (let i = 0; i <= n; i++) { t.push(i / n * len); v.push(0, 1.0 + 0.05 * Math.abs(Math.cos(i / n * Math.PI * 2)), 0); } return new THREE.VectorKeyframeTrack('hips.position', t, v); };
  const walkClip = new THREE.AnimationClip('walk', 1, [
    swing('legL', X, 0.6, 0, 16, 1), swing('legR', X, 0.6, 0.5, 16, 1), swing('armL', X, 0.5, 0.5, 16, 1), swing('armR', X, 0.5, 0, 16, 1), swing('chest', Z, 0.05, 0.25, 16, 1), bob(1, 16),
  ]);
  const idleClip = new THREE.AnimationClip('idle', 3, [swing('chest', X, 0.04, 0, 12, 3), swing('armL', Z, 0.06, 0, 12, 3), swing('armR', Z, -0.06, 0, 12, 3), swing('head', new THREE.Vector3(0, 1, 0), 0.25, 0.1, 12, 3)]);
  const mixer = new THREE.AnimationMixer(body);
  const walk = mixer.clipAction(walkClip), idle = mixer.clipAction(idleClip);
  walk.play(); idle.play();

  // ---- the gems: spinning, glowing (unlit), a burst of light when one is picked up
  const gemG = new THREE.OctahedronGeometry(0.35, 0), gems = [];
  const sky = new THREE.Color(), tmp = new THREE.Color();
  scene.fog = new THREE.Fog(0x88aacc, 18, 70);
  scene.add(new THREE.HemisphereLight(0xcfe3ff, 0x40502a, 1.4));
  const sun = new THREE.DirectionalLight(0xfff0d8, 2.2); sun.position.set(20, 30, 10); scene.add(sun);

  // ---- the lettering (game-hud.js, its own hud slider): the gems picked up, and +1 as one is
  const hud = createHud(THREE, scene, camera);
  function drawHud(s, p) {
    const fresh = s.t - s.picked < 0.8, hue = Math.round(((p.genC ?? 0.5) * 360 + 180) % 360);
    if (!hud.begin([s.score, fresh, hue].join(), camera, p)) return;
    hud.text('GEM WALK', 8, 16, 10, '#ffffff');
    hud.text('GEMS', 8, hud.H - 12, 8, '#ffffff');
    hud.text(String(s.score).padStart(3, '0'), 36, hud.H - 12, 16, `hsl(${hue}, 90%, 65%)`);
    if (fresh) hud.text('+1', hud.W / 2, hud.H / 2 - 30, 18, '#ffe14a', 'center');
    hud.end();
  }

  const look = new THREE.Vector3();
  function update(s, dt, p) {
    s = s || { t: 0, x: 0, z: 0, heading: 0, speed: 0, phase: 0, camYaw: 0, score: 0, gems: [], picked: -10 };
    const hue = p.genC ?? 0.5;
    sky.setHSL((0.58 + hue - 0.5 + 1) % 1, 0.45, 0.68);
    const flash = Math.max(0, 1 - (s.t - s.picked) / 0.35);
    scene.background = tmp.copy(sky).lerp(new THREE.Color(1, 1, 0.85), flash * 0.6);
    scene.fog.color.copy(scene.background);
    // the walker and its pose
    walker.position.set(s.x, 0, s.z); walker.rotation.y = s.heading;
    shadow.position.set(s.x, 0.02, s.z);
    const moving = Math.min(1, Math.abs(s.speed) / 1.5);
    walk.time = ((s.phase % 1) + 1) % 1; idle.time = s.t % 3;
    walk.setEffectiveWeight(moving); idle.setEffectiveWeight(1 - moving);
    mixer.update(0);
    // the gems
    while (gems.length < s.gems.length) { const m = new THREE.Mesh(gemG, ps1.material({ basic: true, color: 0xffffff })); scene.add(m); gems.push(m); }
    gems.forEach((m, i) => {
      const g = s.gems[i]; m.visible = !!g;
      if (!g) return;
      m.position.set(g[0], 0.7 + 0.15 * Math.sin(s.t * 2 + i), g[1]); m.rotation.y = s.t * 1.5 + i;
      m.material.color.setHSL((hue + i * 0.13) % 1, 0.9, 0.6);
    });
    // the camera: behind and above, turned by the jog
    const a = s.heading + s.camYaw, dist = 6, h = 1.5 + 6 * (p.genB ?? 0.5);
    camera.position.set(s.x - Math.sin(a) * dist, h, s.z - Math.cos(a) * dist);
    camera.lookAt(look.set(s.x, 1.1, s.z));
    drawHud(s, p);
  }
  function dispose() { mixer.stopAllAction(); hud.dispose(); }
  return { update, dispose };
}
