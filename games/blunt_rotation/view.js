// Blunt rotation, as it looks (see sim.js). A low basement of cinder block covered in graffiti, three
// worn couches in a U round a crate table, a bare bulb, a TV hissing in the corner, and the nine of
// choose_character (the same glTFs, on the same Rigify rig: spine .. spine.006 the head, upper_arm,
// forearm, thigh, shin, foot, .L and .R) slumped on them, passing a joint round.
// Nothing here is a model but the characters and the lighter (skate's): the room, the couches and
// the props are boxes and cylinders, their textures (block, graffiti, fabric, rug, concrete) drawn
// on canvases from fixed seeds, so every stage draws the same room.
//
// The legs and the spine are posed as choose_character poses: by turning bones about the rig's own
// axes (x the character's left, y up, z its front). The arms are not: each hand is put where it
// should be (the lap, the mouth, out toward the next one) by a two-bone IK on upper_arm and forearm,
// so a pass meets in the middle whoever the two are. When the two are too far apart (across the open
// end of the U) the joint is tossed over.
//
// The environment slider fades everything but the characters, the joint and the smoke out to
// see-through, as choose_character's does; the hotbox slider is how much of the smoke hangs in the
// room as haze (state.haze). The follow slider takes the camera from the wide shot onto the one
// holding it.

import { COUNT, FRESH, STAGE } from './sim.js';

const CHARS = [['bogi', 'BOGI'], ['bole', 'BOLE'], ['fafs', 'FAFS'], ['marija', 'MARIJA'], ['matvej', 'MATVEJ'], ['miros', 'MIROS'], ['rade', 'RADE'], ['rea', 'REA'], ['skoki', 'SKOKI']];
const TAU = Math.PI * 2, sin = Math.sin, cos = Math.cos;
const smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const ramp = (u, a, b) => smooth((u - a) / (b - a));
const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const hash = (n) => { let x = Math.imul(n | 0, 0x9e3779b1); x ^= x >>> 15; x = Math.imul(x, 0x85ebca6b); x ^= x >>> 13; return ((x >>> 0) % 100000) / 100000; };
function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---- the room (metres): x across, z from the back wall toward the camera, y up
const ROOM = { x: 2.8, back: -2.2, front: 5.4, h: 2.5 };
const SEATW = 0.78, SEAT_H = 0.45;          // a seat's width, the cushion's top
// the couches: where, which way they face (rotation about y; 0 faces +z), their fabric. Seats go
// along each couch's own x (its sitters' left), so round the U they run: left couch front to back,
// back couch left to right, right couch back to front, and back over the open end to the first.
const COUCHES = [
  { x: -1.8, z: 0.45, rot: Math.PI / 2, fabric: 'cord' },
  { x: 0, z: -1.4, rot: 0, fabric: 'plaid' },
  { x: 1.8, z: 0.45, rot: -Math.PI / 2, fabric: 'floral' },
];
const TABLE = { x: 0, z: 0.1, top: 0.43 };
const TV = { x: 2.2, z: 2.6 };
const CENTER = [0, 0.75, -0.1];
const GRIP = 0.07;          // from the wrist to between the fingers
const JOINT = 0.11;          // the joint's length, fresh          // what the wide shot looks at

export async function createView({ THREE, scene, camera, renderer, load, ps1 }) {
  const V3 = THREE.Vector3, Y = new V3(0, 1, 0);
  const envMeshes = [];
  const envMat = (opts) => ps1.material({ transparent: true, ...opts });
  const add = (mesh, parent = scene) => { parent.add(mesh); envMeshes.push(mesh); return mesh; };
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
  const tex = (cv, repeat) => {
    const t = ps1.texture(new THREE.CanvasTexture(cv));
    t.colorSpace = THREE.SRGBColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  };
  // a box whose texture keeps its size on every face (dens repeats a metre)
  function boxGeo(w, h, d, dens = 2) {
    const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] * dens, uv.getY(i) * dims[f][1] * dens); }
    return g;
  }
  const box = (w, h, d, mat, x, y, z, parent, dens) => { const m = new THREE.Mesh(boxGeo(w, h, d, dens), mat); m.position.set(x, y, z); return add(m, parent); };

  // ---- textures, drawn
  const R = mulberry32(420);
  const FONT = '"Arial Black", Impact, "Helvetica Neue", sans-serif';
  // a bubble-letter piece: each letter bounced and turned a little, a 3D shadow, two outlines, a
  // gradient fill, shine and drips
  function piece(c, word, x, y, size, [fill1, fill2, line2, shadow], rnd) {
    c.save(); c.translate(x, y); c.rotate((rnd() - 0.5) * 0.25);
    c.font = `900 ${size}px ${FONT}`; c.textBaseline = 'middle'; c.textAlign = 'center'; c.lineJoin = 'round';
    const ws = [...word].map((ch) => c.measureText(ch).width * 0.86), total = ws.reduce((a, b) => a + b, 0);
    const letters = []; let at = -total / 2;
    for (let k = 0; k < ws.length; k++) { letters.push({ ch: word[k], x: at + ws[k] / 2, y: (rnd() - 0.5) * size * 0.22, r: (rnd() - 0.5) * 0.35, s: 0.9 + rnd() * 0.25 }); at += ws[k]; }
    const each = (fn) => { for (const L of letters) { c.save(); c.translate(L.x, L.y); c.rotate(L.r); c.scale(L.s, L.s); fn(L); c.restore(); } };
    c.strokeStyle = shadow; c.lineWidth = size * 0.34; each((L) => c.strokeText(L.ch, size * 0.07, size * 0.08));
    c.strokeStyle = '#0b0b0d'; c.lineWidth = size * 0.3; each((L) => c.strokeText(L.ch, 0, 0));
    c.strokeStyle = line2; c.lineWidth = size * 0.17; each((L) => c.strokeText(L.ch, 0, 0));
    const gr = c.createLinearGradient(0, -size * 0.5, 0, size * 0.5); gr.addColorStop(0, fill1); gr.addColorStop(1, fill2);
    c.fillStyle = gr; each((L) => c.fillText(L.ch, 0, 0));
    c.fillStyle = 'rgba(255,255,255,0.85)';
    for (const L of letters) if (rnd() < 0.6) { c.fillRect(L.x - size * 0.12, L.y - size * 0.3, size * 0.07, size * 0.07); c.fillRect(L.x - size * 0.02, L.y - size * 0.32, size * 0.04, size * 0.04); }
    c.fillStyle = fill2;
    for (let k = 0; k < 3 + rnd() * 5; k++) {
      const dx = (rnd() - 0.5) * total * 0.9, len = 4 + rnd() * size * 0.7;
      c.fillRect(dx, size * 0.28, 1.5, len); c.fillRect(dx - 0.5, size * 0.28 + len, 2.5, 2);
    }
    c.restore();
  }
  function tag(c, name, x, y, size, col, rnd) {
    c.save(); c.translate(x, y); c.rotate((rnd() - 0.5) * 0.5 - 0.1);
    c.font = `italic 700 ${size}px "Comic Sans MS", "Brush Script MT", cursive`; c.textBaseline = 'middle';
    c.strokeStyle = col; c.lineWidth = Math.max(1, size / 9); c.lineJoin = 'round';
    c.strokeText(name, 0, 0);
    const w = c.measureText(name).width;
    c.beginPath(); c.moveTo(-2, size * 0.45); c.quadraticCurveTo(w * 0.5, size * (0.7 + rnd() * 0.4), w + 4, size * 0.1); c.stroke();
    if (rnd() < 0.4) { c.beginPath(); c.moveTo(w * 0.2, -size * 0.55); c.lineTo(w * 0.3, -size * 0.95); c.lineTo(w * 0.42, -size * 0.65); c.lineTo(w * 0.55, -size * 0.95); c.lineTo(w * 0.66, -size * 0.55); c.stroke(); }          // a crown
    c.restore();
  }
  function symbol(c, x, y, s, col, kind) {
    c.save(); c.translate(x, y); c.strokeStyle = col; c.fillStyle = col; c.lineWidth = Math.max(1, s / 8); c.lineCap = 'round';
    if (kind === 0) { c.beginPath(); for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU - Math.PI / 2, r = k % 2 ? s * 0.4 : s; c.lineTo(cos(a) * r, sin(a) * r); } c.closePath(); c.stroke(); }          // a star
    else if (kind === 1) { c.beginPath(); c.arc(0, 0, s, 0, TAU); c.stroke(); c.fillRect(-s * 0.4, -s * 0.35, s * 0.18, s * 0.3); c.fillRect(s * 0.22, -s * 0.35, s * 0.18, s * 0.3); c.beginPath(); c.arc(0, s * 0.1, s * 0.55, 0.2, Math.PI - 0.2); c.stroke(); }          // a smiley
    else if (kind === 2) { c.beginPath(); c.moveTo(-s, 0); c.lineTo(s, 0); c.moveTo(s * 0.4, -s * 0.5); c.lineTo(s, 0); c.lineTo(s * 0.4, s * 0.5); c.stroke(); }          // an arrow
    else if (kind === 3) { c.beginPath(); c.moveTo(-s, -s); c.lineTo(s, s); c.moveTo(s, -s); c.lineTo(-s, s); c.stroke(); }          // an X
    else { c.beginPath(); c.arc(0, 0, s, 0, TAU); c.stroke(); c.font = `900 ${s * 1.5}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('A', 0, s * 0.08); }          // the circled A
    c.restore();
  }
  const PALETTES = [
    ['#ffe14a', '#ff7a1a', '#e8f0ff', '#2a0b4a'], ['#7af7ff', '#1a6bff', '#ffffff', '#08142e'], ['#ff5ad1', '#8a1aff', '#ffe14a', '#1a0420'],
    ['#9bff5a', '#119a3a', '#111111', '#04200c'], ['#ff4040', '#7a0a0a', '#ffd0a0', '#1a0000'], ['#f0f0f0', '#a0a0b0', '#ff3fa0', '#101018'],
  ];
  const TAGCOL = ['#111', '#111', '#d8d8d8', '#c8202a', '#1e46c8', '#e8d020', '#20a040', '#ff50b0'];
  // a wall: cinder block, damp and grime, old buffed patches, then pieces, tags and symbols
  function wall(seed, wM, words, extra) {
    const PX = 64, W = Math.round(wM * PX), H = Math.round(ROOM.h * PX), [cv, c] = canvas(W, H), rnd = mulberry32(seed);
    c.fillStyle = '#5c5953'; c.fillRect(0, 0, W, H);
    const bw = 25, bh = 13;
    for (let r = 0; r * bh < H; r++) for (let k = -1; k * bw < W; k++) {
      const x = k * bw + (r % 2 ? bw / 2 : 0), l = 30 + rnd() * 9;
      c.fillStyle = `hsl(35, 5%, ${l}%)`; c.fillRect(x + 1, r * bh + 1, bw - 1, bh - 1);
      if (rnd() < 0.15) { c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(x + 2 + rnd() * 16, r * bh + 2 + rnd() * 6, 3, 2); }
    }
    for (let k = 0; k < 6; k++) { c.fillStyle = `hsl(35, 6%, ${34 + rnd() * 10}%)`; c.fillRect(rnd() * W, H * (0.2 + rnd() * 0.5), 30 + rnd() * 60, 18 + rnd() * 30); }          // buffed
    for (const [k, w] of words.entries()) {
      const slot = W / words.length, size = Math.min(w.size || 34 + rnd() * 14, (slot * 0.9) / (w.text.length * 0.8 + 0.3));
      const x = slot * (k + 0.5) + (rnd() - 0.5) * slot * 0.1, y = H * (0.38 + rnd() * 0.25);
      piece(c, w.text, x, y, size, PALETTES[(seed + k * 3) % PALETTES.length], rnd);
    }
    for (let k = 0; k < 16; k++) tag(c, CHARS[Math.floor(rnd() * COUNT)][1], rnd() * W * 0.95, H * (0.1 + rnd() * 0.8), 7 + rnd() * 9, TAGCOL[Math.floor(rnd() * TAGCOL.length)], rnd);
    for (let k = 0; k < 7; k++) symbol(c, rnd() * W, H * (0.1 + rnd() * 0.75), 4 + rnd() * 8, TAGCOL[Math.floor(rnd() * TAGCOL.length)], Math.floor(rnd() * 5));
    if (extra) extra(c, W, H, rnd);
    for (let k = 0; k < 40; k++) {          // grime over all of it
      const x = rnd() * W, y = rnd() * H, r = 5 + rnd() * 30, g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(18,14,8,${0.15 + rnd() * 0.25})`); g.addColorStop(1, 'rgba(18,14,8,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    for (let k = 0; k < 14; k++) { c.fillStyle = `rgba(30,24,15,${0.1 + rnd() * 0.2})`; c.fillRect(rnd() * W, 0, 1 + rnd() * 3, H * (0.2 + rnd() * 0.6)); }          // water down from the top
    const damp = c.createLinearGradient(0, H * 0.82, 0, H); damp.addColorStop(0, 'rgba(25,35,15,0)'); damp.addColorStop(1, 'rgba(25,35,15,0.6)');
    c.fillStyle = damp; c.fillRect(0, 0, W, H);
    return tex(cv);
  }
  function poster(c, x, y, w, h, title, sub, col) {
    c.save(); c.translate(x, y); c.rotate(-0.04);
    c.fillStyle = col; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(w * 0.6, 0, w * 0.4, h * 0.3);
    c.fillStyle = '#111'; c.font = `900 ${w * 0.2}px ${FONT}`; c.textAlign = 'center'; c.fillText(title, w / 2, h * 0.55);
    c.font = `700 ${w * 0.1}px sans-serif`; c.fillText(sub, w / 2, h * 0.8);
    c.fillStyle = '#ccc'; c.fillRect(w / 2 - 1, -1, 3, 3);          // the tack
    c.restore();
  }
  function concrete(seed, base, size = 128) {
    const [cv, c] = canvas(size, size), rnd = mulberry32(seed);
    c.fillStyle = base; c.fillRect(0, 0, size, size);
    for (let k = 0; k < 900; k++) { c.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,255,255'},${rnd() * 0.08})`; c.fillRect(rnd() * size, rnd() * size, 1 + rnd() * 2, 1 + rnd() * 2); }
    for (let k = 0; k < 8; k++) {
      const x = rnd() * size, y = rnd() * size, r = 6 + rnd() * 26, g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(20,15,10,${0.1 + rnd() * 0.3})`); g.addColorStop(1, 'rgba(20,15,10,0)'); c.fillStyle = g; c.fillRect(0, 0, size, size);
    }
    c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 1;
    for (let k = 0; k < 3; k++) { c.beginPath(); let x = rnd() * size, y = rnd() * size; c.moveTo(x, y); for (let j = 0; j < 6; j++) { x += (rnd() - 0.5) * 20; y += (rnd() - 0.3) * 14; c.lineTo(x, y); } c.stroke(); }
    return tex(cv, true);
  }
  function fabric(kind) {
    const [cv, c] = canvas(32, 32), rnd = mulberry32(kind.length * 77);
    if (kind === 'plaid') {
      c.fillStyle = '#6b4a2a'; c.fillRect(0, 0, 32, 32);
      for (const [p, w, col] of [[4, 6, 'rgba(230,150,60,0.55)'], [18, 3, 'rgba(240,220,170,0.5)'], [25, 2, 'rgba(30,20,10,0.6)']]) { c.fillStyle = col; c.fillRect(0, p, 32, w); c.fillRect(p, 0, w, 32); }
    } else if (kind === 'cord') {
      for (let x = 0; x < 32; x++) { c.fillStyle = x % 3 === 0 ? '#2f4a22' : x % 3 === 1 ? '#4a6a33' : '#3d5a2a'; c.fillRect(x, 0, 1, 32); }
    } else {
      c.fillStyle = '#5e1f28'; c.fillRect(0, 0, 32, 32);
      for (const [x, y] of [[8, 8], [24, 22], [24, 6], [8, 24]]) {
        c.fillStyle = '#c98a4a'; for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) c.fillRect(x + dx - 1, y + dy - 1, 2, 2);
        c.fillStyle = '#e8d070'; c.fillRect(x - 1, y - 1, 2, 2);
      }
    }
    for (let k = 0; k < 30; k++) { c.fillStyle = `rgba(0,0,0,${rnd() * 0.15})`; c.fillRect(rnd() * 32, rnd() * 32, 2, 2); }          // wear
    return tex(cv, true);
  }
  function rug() {
    const [cv, c] = canvas(128, 96);
    c.fillStyle = '#7a1418'; c.fillRect(0, 0, 128, 96);
    c.fillStyle = '#1a2450'; c.fillRect(6, 6, 116, 84); c.fillStyle = '#7a1418'; c.fillRect(12, 12, 104, 72);
    c.fillStyle = '#d0a050'; for (let x = 8; x < 120; x += 6) { c.fillRect(x, 8, 3, 3); c.fillRect(x, 85, 3, 3); } for (let y = 14; y < 84; y += 6) { c.fillRect(8, y, 3, 3); c.fillRect(117, y, 3, 3); }
    c.fillStyle = '#1a2450'; c.beginPath(); c.moveTo(64, 20); c.lineTo(100, 48); c.lineTo(64, 76); c.lineTo(28, 48); c.closePath(); c.fill();
    c.fillStyle = '#d0a050'; c.beginPath(); c.moveTo(64, 32); c.lineTo(84, 48); c.lineTo(64, 64); c.lineTo(44, 48); c.closePath(); c.fill();
    c.fillStyle = '#7a1418'; c.fillRect(60, 44, 8, 8);
    const rnd = mulberry32(9);
    for (let k = 0; k < 160; k++) { c.fillStyle = `rgba(0,0,0,${rnd() * 0.25})`; c.fillRect(rnd() * 128, rnd() * 96, 1 + rnd() * 3, 1 + rnd() * 3); }
    c.fillStyle = 'rgba(15,10,5,0.5)'; c.beginPath(); c.arc(90, 30, 7, 0, TAU); c.fill();          // a spill
    return tex(cv);
  }

  // ---- the room's shell: every surface faces inward, so a camera swung outside sees through it
  const floorM = envMat({ map: concrete(1, '#4a4743') }); floorM.map.repeat.set(4, 5);
  const floor = add(new THREE.Mesh(new THREE.PlaneGeometry(ROOM.x * 2, ROOM.front - ROOM.back, 16, 16), floorM));
  floor.rotation.x = -Math.PI / 2; floor.position.z = (ROOM.front + ROOM.back) / 2;
  const ceilM = envMat({ map: concrete(2, '#3a3835') }); ceilM.map.repeat.set(3, 4);
  const ceil = add(new THREE.Mesh(new THREE.PlaneGeometry(ROOM.x * 2, ROOM.front - ROOM.back, 8, 8), ceilM));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(0, ROOM.h, (ROOM.front + ROOM.back) / 2);
  const depth = ROOM.front - ROOM.back, midZ = (ROOM.front + ROOM.back) / 2;
  const walls = [
    { w: ROOM.x * 2, pos: [0, ROOM.h / 2, ROOM.back], rot: 0, seed: 11, words: [{ text: 'PUFF' }, { text: 'ELATO', size: 50 }, { text: 'PASS' }],
      extra: (c, W, H, rnd) => poster(c, W * 0.05, H * 0.12, 34, 46, 'NO', 'SLEEP', '#e8d840') },
    { w: depth, pos: [-ROOM.x, ROOM.h / 2, midZ], rot: Math.PI / 2, seed: 23, words: [{ text: 'BLUNT', size: 52 }, { text: 'HIGH' }, { text: 'ZZZ' }] },
    { w: depth, pos: [ROOM.x, ROOM.h / 2, midZ], rot: -Math.PI / 2, seed: 37, words: [{ text: '420' }, { text: 'ROTATION', size: 44 }, { text: 'VJ' }],
      extra: (c, W, H) => poster(c, W * 0.82, H * 0.15, 30, 40, 'RAVE', 'SAT', '#40c0e0') },
    { w: ROOM.x * 2, pos: [0, ROOM.h / 2, ROOM.front], rot: Math.PI, seed: 51, words: [{ text: 'NO COPS' }, { text: 'BASS' }],
      extra: (c, W, H) => { c.fillStyle = '#3a2a1c'; c.fillRect(W * 0.42, H * 0.2, 56, H * 0.8); c.fillStyle = '#c0a040'; c.fillRect(W * 0.42 + 46, H * 0.6, 4, 4); } },          // the door up
  ];
  for (const w of walls) {
    const m = add(new THREE.Mesh(new THREE.PlaneGeometry(w.w, ROOM.h, 12, 6), envMat({ map: wall(w.seed, w.w, w.words, w.extra) })));
    m.position.set(...w.pos); m.rotation.y = w.rot;
  }
  // the ceiling's joists and pipes
  const wood = envMat({ color: 0x4a3626, flatShading: true }), pipeM = envMat({ color: 0x6a6e70, flatShading: true }), rust = envMat({ color: 0x7a4a2a, flatShading: true });
  for (let z = ROOM.back + 0.4; z < ROOM.front; z += 0.9) box(ROOM.x * 2, 0.14, 0.08, wood, 0, ROOM.h - 0.07, z, scene, 4);
  for (const [x, r, m] of [[-1.2, 0.05, pipeM], [-1.05, 0.03, rust], [1.6, 0.08, pipeM]]) {
    const p = add(new THREE.Mesh(new THREE.CylinderGeometry(r, r, depth, 6), m)); p.rotation.x = Math.PI / 2; p.position.set(x, ROOM.h - 0.2, midZ);
  }

  // ---- the couches
  const FAB = { plaid: fabric('plaid'), cord: fabric('cord'), floral: fabric('floral') };
  const legM = envMat({ color: 0x221a12 });
  function couch({ x, z, rot, fabric: f }, rnd) {
    const g = new THREE.Group(), m = envMat({ map: FAB[f] }), arm = 0.2, W = 3 * SEATW, D = 0.92;
    g.position.set(x, 0, z); g.rotation.y = rot; scene.add(g);
    box(W + 2 * arm, 0.22, D, m, 0, 0.19, 0, g);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.07, 0.08, 0.07, legM, sx * (W / 2 + arm - 0.06), 0.04, sz * (D / 2 - 0.06), g);
    box(W + 2 * arm, 0.56, 0.22, m, 0, 0.58, -D / 2 + 0.11, g);
    for (const sx of [-1, 1]) box(arm, 0.54, D, m, sx * (W / 2 + arm / 2), 0.35, 0, g);
    for (let k = 0; k < 3; k++) {
      const cx = (k - 1) * SEATW, seat = box(SEATW - 0.03, 0.15, 0.66, m, cx, SEAT_H - 0.075, D / 2 - 0.33, g);
      seat.rotation.z = (rnd() - 0.5) * 0.04; seat.rotation.x = -0.03;
      const back = box(SEATW - 0.05, 0.42, 0.16, m, cx + (rnd() - 0.5) * 0.04, SEAT_H + 0.22, -D / 2 + 0.3, g);
      back.rotation.x = -0.2 - rnd() * 0.08; back.rotation.z = (rnd() - 0.5) * 0.1;
    }
    return g;
  }
  const cr = mulberry32(3);
  COUCHES.forEach((c) => couch(c, cr));
  const seats = [];
  for (const c of COUCHES) for (let k = 0; k < 3; k++) {
    const lx = (k - 1) * SEATW;
    seats.push({ x: c.x + cos(c.rot) * lx, z: c.z - sin(c.rot) * lx, rot: c.rot, left: new V3(cos(c.rot), 0, -sin(c.rot)), fwd: new V3(sin(c.rot), 0, cos(c.rot)) });
  }

  // ---- the table and what is on it, the rug under it, the TV, a speaker, the bulb
  const rugM = add(new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.7, 6, 6), envMat({ map: rug() })));
  rugM.rotation.x = -Math.PI / 2; rugM.position.set(TABLE.x, 0.005, TABLE.z + 0.1);
  const crateM = envMat({ color: 0x8a6a40, flatShading: true }), crateD = envMat({ color: 0x5a4228, flatShading: true });
  function crate(x, y, z, s, parent = scene) {
    box(s, s, s, crateD, x, y + s / 2, z, parent);
    for (const dy of [0.2, 0.55, 0.88]) for (const sz of [-1, 1]) { box(s + 0.01, s * 0.18, 0.012, crateM, x, y + s * dy, z + sz * (s / 2 + 0.003), parent); box(0.012, s * 0.18, s + 0.01, crateM, x + sz * (s / 2 + 0.003), y + s * dy, z, parent); }
  }
  crate(TABLE.x - 0.38, 0, TABLE.z, 0.37); crate(TABLE.x + 0.38, 0, TABLE.z, 0.37);
  box(1.15, 0.05, 0.62, envMat({ color: 0x6a4a2a, flatShading: true }), TABLE.x, TABLE.top - 0.025, TABLE.z, scene, 3);
  const ashtray = new V3(TABLE.x + 0.3, TABLE.top, TABLE.z + 0.12);
  const ashG = add(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.03, 8), envMat({ color: 0x2a2a2e, flatShading: true })));
  ashG.position.copy(ashtray).y += 0.015;
  const butt = envMat({ color: 0xd8cfb8 });
  for (let k = 0; k < 6; k++) { const b = add(new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.03, 4), butt)); b.rotation.set(Math.PI / 2, 0, cr() * TAU); b.position.set(ashtray.x + (cr() - 0.5) * 0.07, ashtray.y + 0.032, ashtray.z + (cr() - 0.5) * 0.07); }
  const bottleM = envMat({ color: 0x2a6a2a }), bottleB = envMat({ color: 0x5a3010 });
  for (const [bx, bz, m, down] of [[-0.35, -0.1, bottleM, 0], [-0.22, 0.15, bottleB, 0], [0.05, -0.18, bottleM, 0], [0.6, 0.6, bottleB, 1]]) {
    const b = new THREE.Group(); b.position.set(TABLE.x + bx, down ? 0 : TABLE.top, TABLE.z + bz); scene.add(b);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.16, 6), m), b).position.y = 0.08;
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.03, 0.08, 6), m), b).position.y = 0.2;
    if (down) { b.rotation.z = Math.PI / 2; b.position.y = 0.035; b.rotation.y = 0.7; }
  }
  const pizza = box(0.36, 0.04, 0.36, envMat({ color: 0xb08850, flatShading: true }), TABLE.x - 0.1, TABLE.top + 0.02, TABLE.z + 0.05);
  pizza.rotation.y = 0.3;
  // the TV, on a crate in the near corner, turned to the couches
  const tvG = new THREE.Group(); tvG.position.set(TV.x, 0, TV.z); tvG.rotation.y = Math.atan2(CENTER[0] - TV.x, CENTER[2] - TV.z); scene.add(tvG);
  crate(0, 0, 0, 0.5, tvG);
  box(0.62, 0.48, 0.5, envMat({ color: 0x2a2826, flatShading: true }), 0, 0.74, -0.04, tvG);
  const [tvCv, tvC] = canvas(32, 24), tvTex = tex(tvCv);
  const screen = add(new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.36), envMat({ basic: true, map: tvTex })), tvG);
  screen.position.set(-0.03, 0.75, 0.215);
  const tvLight = new THREE.PointLight(0x6a8cff, 3, 5, 1.4); tvLight.position.set(TV.x, 0.8, TV.z); tvLight.position.lerp(new V3(...CENTER), 0.12); scene.add(tvLight);
  const tvAt = new V3(TV.x, 0.75, TV.z);
  // a speaker in the back right corner, its cone pumping
  const spk = new THREE.Group(); spk.position.set(2.35, 0, -1.85); spk.rotation.y = -0.6; scene.add(spk);
  box(0.42, 0.75, 0.38, envMat({ color: 0x18181a, flatShading: true }), 0, 0.375, 0, spk);
  const coneM = envMat({ color: 0x3a3a40, flatShading: true }), cones = [];
  for (const [cy, r] of [[0.25, 0.14], [0.58, 0.07]]) { const c = add(new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.5, 0.04, 10), coneM), spk); c.rotation.x = Math.PI / 2; c.position.set(0, cy, 0.2); cones.push(c); }
  // the LED strip along the back wall's top, in the colour
  const ledM = envMat({ basic: true, color: 0xff3fa0, fog: false });
  box(ROOM.x * 2 - 0.2, 0.025, 0.025, ledM, 0, ROOM.h - 0.25, ROOM.back + 0.03);
  const led = new THREE.PointLight(0xff3fa0, 4, 6, 1.3); led.position.set(0, ROOM.h - 0.4, ROOM.back + 0.4); scene.add(led);
  // the bulb, hanging on its cord over the table
  const bulbPivot = new THREE.Group(); bulbPivot.position.set(TABLE.x, ROOM.h, TABLE.z - 0.3); scene.add(bulbPivot);
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.45, 4), envMat({ color: 0x111111 })), bulbPivot).position.y = -0.225;
  const bulbM = envMat({ basic: true, color: 0xfff0b0, fog: false });
  add(new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 4), bulbM), bulbPivot).position.y = -0.48;
  const bulb = new THREE.PointLight(0xffc070, 7, 7, 1.2); bulb.position.y = -0.5; bulbPivot.add(bulb);
  const hemi = new THREE.HemisphereLight(0x6a6070, 0x1a1410, 0.5); scene.add(hemi);

  // ---- the joint: paper and an ember, along +y from its filter end; and the lighter
  const joint = new THREE.Group(); scene.add(joint);
  const paper = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.006, 1, 5).translate(0, 0.5, 0), ps1.material({ color: 0xeee8d8 }));
  const filter = new THREE.Mesh(new THREE.CylinderGeometry(0.0062, 0.0062, 0.018, 5).translate(0, 0.009, 0), ps1.material({ color: 0xd8c8a0 }));
  const emberM = ps1.material({ basic: true, color: 0xff6020 });
  const ember = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.009, 0.012, 5), emberM);
  joint.add(paper, filter, ember);
  const emberLight = new THREE.PointLight(0xff5010, 0, 1.4, 1.5); scene.add(emberLight);
  const lighterG = await load('../skate/lighter.glb').catch(() => null);
  const lighter = new THREE.Group(); scene.add(lighter);
  if (lighterG) lighter.add(lighterG.scene); else lighter.add(new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.1, 0.016), ps1.material({ color: 0xd02020 })));
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.03, 5).translate(0, 0.015, 0), ps1.material({ basic: true, color: 0xffb030, transparent: true, opacity: 0.9 }));
  flame.position.y = 0.052; lighter.add(flame);
  const flameLight = new THREE.PointLight(0xffa040, 0, 2, 1.5); scene.add(flameLight);
  const lighterRest = new V3(TABLE.x + 0.15, TABLE.top + 0.008, TABLE.z - 0.15);

  // ---- smoke: sprites, decoration (moved by dt)
  const [smCv, smC] = canvas(16, 16), BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const r = Math.hypot(x - 7.5, y - 7.5) / 7.5, a = Math.max(0, 1 - r) ** 1.3;
    if (a * 16 > BAYER[(x % 4) + (y % 4) * 4] * 0.9) { smC.fillStyle = `rgba(255,255,255,${Math.min(1, a * 1.6).toFixed(2)})`; smC.fillRect(x, y, 1, 1); }
  }
  const smTex = tex(smCv), puffs = [];
  for (let k = 0; k < 220; k++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: smTex, color: 0xd8d4cc, transparent: true, opacity: 0, depthWrite: false, fog: true }));
    sp.visible = false; sp.renderOrder = 3; scene.add(sp);
    puffs.push({ sp, pos: new V3(), vel: new V3(), age: 0, life: 1, s0: 0.05, s1: 0.4, a: 0.5 });
  }
  let nextPuff = 0;
  const carry = { mouth: 0, cough: 0, tip: 0 };
  const srnd = mulberry32(77);
  function emit(n, at, vel, spread, life, s0, s1, a) {
    for (let k = 0; k < n; k++) {
      const p = puffs[nextPuff]; nextPuff = (nextPuff + 1) % puffs.length;
      p.pos.copy(at); p.vel.copy(vel).add(new V3((srnd() - 0.5) * spread, (srnd() - 0.5) * spread, (srnd() - 0.5) * spread));
      p.age = 0; p.life = life * (0.7 + srnd() * 0.6); p.s0 = s0; p.s1 = s1 * (0.7 + srnd() * 0.6); p.a = a; p.rot = srnd() * TAU; p.sp.visible = true;
    }
  }

  // ---- the characters, on their seats
  const loaded = await Promise.all(CHARS.map(([file]) => load('../choose_character/' + file + '.glb').catch((e) => { console.error('blunt_rotation: ' + file, e); return null; })));
  const qd = new THREE.Quaternion(), qt = new THREE.Quaternion(), eu = new THREE.Euler();
  const clean = {}, sane = (n) => clean[n] || (clean[n] = THREE.PropertyBinding.sanitizeNodeName(n));
  const chars = loaded.map((g, i) => {
    if (!g) return null;
    const model = g.scene;
    model.updateMatrixWorld(true);
    const bones = {}, all = [];
    model.traverse((o) => {
      if (o.isBone) {
        const W = o.getWorldQuaternion(new THREE.Quaternion());
        const b = { bone: o, rest: o.quaternion.clone(), W, Wi: W.clone().invert(), acc: new THREE.Quaternion(), used: false };
        all.push(b); bones[o.name] = b;
      }
      if (o.isMesh) o.frustumCulled = false;
    });
    const at = (n) => { const b = bones[sane(n)]; return b ? b.bone.getWorldPosition(new V3()) : null; };
    const thigh = at('thigh.L'), shin = at('shin.L'), foot = at('foot.L'), sh = at('upper_arm.L'), headB = bones[sane('spine.006')];
    if (!thigh || !shin || !foot || !sh || !headB) return null;
    // sitting: the hip a little into the cushion, the knees just past its edge, the shins leaning
    // out to the feet on the floor (the thighs tilted up or down to make them reach)
    const T = thigh.distanceTo(shin), S = shin.distanceTo(foot), PHI = 0.22, hipY = SEAT_H + 0.05;
    const th = Math.asin(clamp((foot.y + S * cos(PHI) - hipY) / T, -0.6, 0.6));
    const hipZ = 0.46 + 0.05 - T * cos(th);
    // the mouth and the face's forward, in the head's own space: measured in the rest pose, the model still at the origin
    const arm = (s) => ({ ua: bones[sane('upper_arm.' + s)].bone, fa: bones[sane('forearm.' + s)].bone, ha: bones[sane('hand.' + s)].bone });
    const nose = findNose(model, headB.bone), hw = headB.bone.getWorldPosition(new V3());
    const mouth = headB.bone.worldToLocal(headB.bone.localToWorld(nose.clone()).add(new V3(0, -0.045, -0.02)));
    const fwdL = new V3(0, 0, 1).applyQuaternion(headB.bone.getWorldQuaternion(new THREE.Quaternion()).invert());
    const body = new THREE.Group(); body.add(model); body.position.set(0, hipY - thigh.y, hipZ - thigh.z);
    const holder = new THREE.Group(); holder.add(body); scene.add(holder);
    const seat = seats[i]; holder.position.set(seat.x, 0, seat.z); holder.rotation.y = seat.rot;
    return {
      i, holder, body, bones, all, head: headB.bone, mouthL: mouth, fwdL, seat, th, PHI,
      hipY, hipZ, shY: sh.y + body.position.y, headY: hw.y + body.position.y, headZ: hw.z + body.position.z, shX: Math.abs(sh.x),
      arms: { 1: arm('L'), [-1]: arm('R') }, look: { yaw: 0, pitch: 0 },
      vibe: hash(i * 13 + 5), slump: hash(i * 7 + 2),
    };
  });
  function findNose(model, headBone) {
    const hp = headBone.getWorldPosition(new V3()), v = new V3();
    let best = null, bz = -Infinity;
    model.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      const hi = o.skeleton.bones.indexOf(headBone), g = o.geometry.attributes;
      if (hi < 0 || !g.skinIndex) return;
      for (let k = 0; k < g.position.count; k++) {
        let wt = 0; for (let j = 0; j < 4; j++) if (g.skinIndex.getComponent(k, j) === hi) wt += g.skinWeight.getComponent(k, j);
        if (wt < 0.5) continue;
        o.localToWorld(v.fromBufferAttribute(g.position, k));
        if (v.y < hp.y + 0.03 || v.y > hp.y + 0.24 || Math.abs(v.x - hp.x) > 0.05) continue;
        if (v.z > bz) { bz = v.z; best = v.clone(); }
      }
    });
    return headBone.worldToLocal(best || hp.clone().add(new V3(0, 0.12, 0.1)));
  }

  // a bone turned about the rig's axes, on top of its earlier turns this frame (choose_character)
  function turn(ch, name, x, y = 0, z = 0) {
    const b = ch.bones[sane(name)];
    if (!b) return;
    b.acc.premultiply(qd.setFromEuler(eu.set(x, y, z, 'YXZ'))); b.used = true;
  }
  const LR = (ch, name, x, y, z) => { turn(ch, name + '.L', x, y, z); turn(ch, name + '.R', x, -y, -z); };

  // a two-bone IK: upper_arm and forearm turned so the hand is at t, the elbow toward pole
  const iA = new V3(), iB = new V3(), iC = new V3(), iD = new V3(), iE = new V3(), iN = new V3(), iF = new V3(), iT = new V3(), wq = new THREE.Quaternion(), pq = new THREE.Quaternion();
  function aim(bone, from, to) {
    qd.setFromUnitVectors(from.normalize(), to.normalize());
    bone.getWorldQuaternion(wq); bone.parent.getWorldQuaternion(pq);
    bone.quaternion.copy(pq.invert().multiply(qd).multiply(wq));
    bone.updateMatrixWorld(true);
  }
  // t is where the grip goes (between the fingers, GRIP past the wrist along the forearm)
  function ik(arm, t, pole) {
    arm.ua.getWorldPosition(iA); arm.fa.getWorldPosition(iB); arm.ha.getWorldPosition(iC);
    iC.addScaledVector(iF.subVectors(iC, iB).normalize(), GRIP);
    const l1 = iA.distanceTo(iB), l2 = iB.distanceTo(iC);
    iD.subVectors(t, iA); const d = clamp(iD.length(), 0.08, (l1 + l2) * 0.995); iD.normalize();
    const ca = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), sa = Math.sqrt(1 - ca * ca);
    iN.subVectors(pole, iA); iN.addScaledVector(iD, -iN.dot(iD));
    if (iN.lengthSq() < 1e-8) iN.set(0, -1, 0);
    iN.normalize();
    iE.copy(iA).addScaledVector(iD, l1 * ca).addScaledVector(iN, l1 * sa);
    aim(arm.ua, iF.subVectors(iB, iA), iT.subVectors(iE, iA));
    arm.fa.getWorldPosition(iB); arm.ha.getWorldPosition(iC);
    iC.addScaledVector(iF.subVectors(iC, iB).normalize(), GRIP);
    aim(arm.fa, iF.subVectors(iC, iB), iT.copy(iA).addScaledVector(iD, d).sub(iB));
  }

  // which hand of i is toward j: 1 the left, -1 the right, 0 straight ahead
  function sideOf(i, j) {
    const a = seats[i], b = seats[j], d = (b.x - a.x) * a.left.x + (b.z - a.z) * a.left.z;
    return Math.abs(d) < 0.3 ? 0 : Math.sign(d);
  }

  // ---- the lettering
  const hud = document.createElement('canvas'), hc = hud.getContext('2d');
  const hudTex = new THREE.CanvasTexture(hud);
  hudTex.magFilter = hudTex.minFilter = THREE.NearestFilter; hudTex.generateMipmaps = false; hudTex.colorSpace = THREE.SRGBColorSpace;
  const hudMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: hudTex, transparent: true, depthTest: false, depthWrite: false, fog: false }));
  hudMesh.renderOrder = 10; hudMesh.position.z = -1; hudMesh.frustumCulled = false;
  camera.add(hudMesh); scene.add(camera); envMeshes.push(hudMesh);
  let hudKey = '';
  function text(str, x, y, size, col, align = 'left') {
    hc.font = `900 ${size}px ${FONT}`; hc.textAlign = align; hc.textBaseline = 'alphabetic';
    hc.fillStyle = '#000'; hc.fillText(str, x + 1.5, y + 1.5); hc.fillStyle = col; hc.fillText(str, x, y);
  }
  function drawHud(s, aspect, hue, label, burn) {
    const H = 180, W = Math.round(H * aspect), key = [W, s.holder, label, Math.round(burn * 20), Math.floor(s.turnNo / COUNT), hue.toFixed(2)].join();
    if (key === hudKey) return;
    hudKey = key;
    if (hud.width !== W || hud.height !== H) { hud.width = W; hud.height = H; }
    hc.clearRect(0, 0, W, H);
    const accent = `hsl(${Math.round(hue * 360)}, 90%, 65%)`;
    text('BLUNT ROTATION', 8, 16, 10, '#9be05a');
    text('ROUND ' + (Math.floor(s.turnNo / COUNT) + 1), W - 8, 16, 8, accent, 'right');
    hc.fillStyle = 'rgba(0,0,0,0.55)'; hc.fillRect(8, H - 34, 120, 26);
    text(CHARS[s.holder][1], 13, H - 20, 12, '#ffffff');
    text(label, 13, H - 11, 7, accent);
    hc.fillStyle = '#eee8d8'; hc.fillRect(W - 58, H - 16, 50 * burn, 4); hc.fillStyle = '#ff6020'; hc.fillRect(W - 58 + 50 * burn, H - 16, 3, 4);
    hudTex.needsUpdate = true;
  }

  // ---- every frame
  const jointAt = new V3(0, 0.6, 0), jointDir = new V3(0, 1, 0), tipAt = new V3();
  const look = new V3(), tmp = new V3(), tmp2 = new V3(), up = new V3(0, 1, 0);
  const P_ = (ch, x, y, z) => ch.holder.localToWorld(new V3(x, y, z));
  const lap = (ch, sd) => P_(ch, sd * 0.13, ch.hipY + 0.1, ch.hipZ + 0.25);
  const chest = (ch, sd, inward = 0) => P_(ch, sd * (0.1 - inward * 0.08), ch.shY - 0.28, ch.hipZ + 0.3);
  const hold = (ch, sd) => P_(ch, sd * 0.2, ch.hipY + 0.2, ch.hipZ + 0.36);
  const mouthW = (ch) => ch.head.localToWorld(tmp.copy(ch.mouthL)).clone();
  const headFwd = (ch) => ch.fwdL.clone().applyQuaternion(ch.head.getWorldQuaternion(qt));
  const mouthDir = (ch, sd) => headFwd(ch).multiplyScalar(0.85).addScaledVector(ch.seat.left, sd * 0.3).addScaledVector(up, -0.3).normalize();
  const atMouth = (ch, sd) => mouthW(ch).addScaledVector(mouthDir(ch, sd), 0.035).addScaledVector(up, -0.01);
  const shoulder = (ch, sd) => ch.arms[sd].ua.getWorldPosition(new V3());
  // where two hands meet to pass: between the shoulders and lower, each reaching at most 0.52
  function meet(g, sg, r, sr) {
    const a = shoulder(g, sg), b = shoulder(r, sr), m = a.clone().lerp(b, 0.5); m.y -= 0.14;
    const ga = m.clone().sub(a), rb = m.clone().sub(b);
    return { g: a.add(ga.clampLength(0, 0.52)), r: b.add(rb.clampLength(0, 0.52)), far: a.distanceTo(b) };
  }
  const grip = (ch, sd) => { const a = ch.arms[sd]; a.ha.getWorldPosition(iC); a.fa.getWorldPosition(iB); const d = iC.clone().sub(iB).normalize(); return { at: iC.clone().addScaledVector(d, GRIP), dir: d.addScaledVector(up, 0.25).normalize() }; };
  function seq(u, keys) {
    if (u <= keys[0][0]) return keys[0][1].clone();
    for (let k = 0; k < keys.length - 1; k++) if (u < keys[k + 1][0]) return keys[k][1].clone().lerp(keys[k + 1][1], ramp(u, keys[k][0], keys[k + 1][0]));
    return keys[keys.length - 1][1].clone();
  }
  let tvNext = 0;
  function drawTv(t) {
    const k = Math.floor(t * 6), r = mulberry32(k), show = hash(Math.floor(t / 7)) < 0.6;
    for (let y = 0; y < 24; y++) for (let x = 0; x < 32; x += 2) {
      const n = r();
      tvC.fillStyle = show ? `hsl(${((x >> 3) * 60 + k * 2) % 360}, 60%, ${25 + n * 30}%)` : `hsl(220, 10%, ${n * 70}%)`;
      tvC.fillRect(x, y, 2, 1);
    }
    tvTex.needsUpdate = true;
    return show;
  }
  let tvShow = true;

  function update(s, dt, p) {
    s = s || { t: 0, phase: 0, bpm: 120, holder: 0, next: 1, prev: 8, u: 0, turnNo: 0, haze: 0, orbit: 0, zoom: 0, beats: 8 };
    const u = s.u, h = s.holder, nx = s.next, dir = (nx - h + COUNT) % COUNT === 1 ? 1 : -1, pv = (h - dir + COUNT) % COUNT;
    const fresh = s.turnNo % FRESH === 0, stub = (s.turnNo + 1) % FRESH === 0;
    const stoned = clamp(p.genB ?? 0.5, 0, 1), hue = ((p.genC ?? 0.5) + 0.85) % 1;
    const env = clamp(p.g_env ?? 1, 0, 1), hotbox = clamp(p.g_hotbox ?? 0.5, 0, 1), follow = clamp(p.g_follow ?? 0, 0, 1);
    const cough = !stub && hash(s.turnNo * 7 + 3) < 0.12 + 0.35 * stoned;
    const P = sideOf(h, nx) || sideOf(h, pv) || 1, Rh = fresh ? P : sideOf(h, pv) || P;
    const Rn = sideOf(nx, h) || sideOf(nx, (nx + dir + COUNT) % COUNT) || 1;
    const Rp = sideOf(pv, h) || sideOf(pv, (pv - dir + COUNT) % COUNT) || 1;          // the hand the last one passed with (for the start of the turn)
    const mid = (STAGE.light + STAGE.swap) / 2, swaps = Rh !== P;
    // the light and the air
    const haze = s.haze * hotbox;
    if (!(scene.fog && scene.fog.isFogExp2)) scene.fog = new THREE.FogExp2(0x000000, 0.05);
    scene.fog.color.setHSL(0.08, 0.08, 0.05 + 0.22 * haze); scene.fog.density = (0.04 + 0.26 * haze) * env;
    if (env >= 1) scene.background = scene.fog.color;
    else { scene.background = null; renderer.setClearColor(scene.fog.color, env); }
    for (const m of envMeshes) { m.visible = env > 0.004; m.material.opacity = env; }
    ledM.color.setHSL(hue, 0.9, 0.6); led.color.setHSL(hue, 0.9, 0.55);
    led.intensity = 3 + 1.5 * (0.5 + 0.5 * cos(TAU * s.phase / 4));
    const fl = hash(Math.floor(s.t * 10)) < 0.03 ? 0.3 : 1;          // the bulb flickers, now and then
    bulb.intensity = 7 * fl; bulbM.color.setRGB(fl, fl * 0.94, fl * 0.7);
    bulbPivot.rotation.set(0.05 * sin(s.t * 1.3), 0, 0.04 * sin(s.t * 0.9 + 1));
    if (s.t >= tvNext || s.t < tvNext - 1) { tvNext = s.t + 1 / 12; tvShow = drawTv(s.t); }
    tvLight.intensity = (tvShow ? 2.5 : 1.5) + hash(Math.floor(s.t * 12)) * 1.5;
    const pump = (0.5 + 0.5 * cos(TAU * s.phase)) ** 4;
    for (const c of cones) c.position.z = 0.2 + 0.015 * pump;
    // ---- pose: the legs, the spine, the head, from the rig's turns
    const giverLean = ramp(u, STAGE.exhale, STAGE.exhale + 0.06) * (1 - ramp(u, STAGE.hand, 1));
    const nextLean = ramp(u, STAGE.exhale + 0.02, STAGE.reach);
    const firstLean = fresh ? 0 : 1 - ramp(u, 0, 0.1);
    const inhale = (fresh ? ramp(u, 0.05, 0.1) * (1 - ramp(u, STAGE.light, STAGE.swap)) : 0) + ramp(u, STAGE.up, STAGE.up + 0.04) * (1 - ramp(u, STAGE.hit, STAGE.hit + 0.03));
    const ex = (u - STAGE.down) / (STAGE.exhale - STAGE.down), exhaling = u >= STAGE.down && u < STAGE.exhale;
    const spikes = cough && exhaling ? (0.5 - 0.5 * cos(TAU * 4 * ex)) ** 3 : 0;
    const farN = Math.hypot(seats[h].x - seats[nx].x, seats[h].z - seats[nx].z), farP = Math.hypot(seats[h].x - seats[pv].x, seats[h].z - seats[pv].z);
    chars.forEach((ch, i) => {
      if (!ch) return;
      for (const b of ch.all) { b.acc.identity(); b.used = false; }
      const th = ch.th, PHI = ch.PHI;
      LR(ch, 'thigh', -(Math.PI / 2 + th), 0, 0.1 + 0.12 * ch.vibe);
      LR(ch, 'shin', Math.PI / 2 + th - PHI, 0, 0);
      LR(ch, 'foot', PHI, 0, 0);
      const slump = (0.6 + 0.6 * stoned) * (0.6 + 0.8 * ch.slump);
      // the lean toward the one passing or taking it: forward and to that side, more the further
      let lean = 0, leanSide = 0, far = 0.8;
      if (i === h) { lean = giverLean + firstLean; leanSide = giverLean > firstLean ? P : Rh; far = giverLean > firstLean ? farN : farP; }
      else if (i === nx && !stub) { lean = nextLean; leanSide = Rn; far = farN; }
      lean = clamp(lean, 0, 1) * clamp(far / 1.4, 0.3, 1.2);
      turn(ch, 'spine.001', -0.12 * slump + 0.35 * lean, 0, -leanSide * 0.18 * lean);
      turn(ch, 'spine.002', -0.1 * slump + 0.2 * lean);
      turn(ch, 'spine.003', -0.08 * inhale * (i === h ? 1 : 0) + 0.3 * (i === h ? spikes : 0));
      LR(ch, 'upper_arm', 0, 0, -0.8);
      // the head: nodding to the beat (some on every other), looking at something
      const t = ch.vibe > 0.6 ? s.phase / 2 : s.phase, nod = (0.06 + 0.12 * ch.vibe) * (0.5 + 0.5 * cos(TAU * t)) ** 2 * (i === h ? 0.3 : 1);
      let target, tx = 0;
      if (i === h) {
        target = u > STAGE.exhale ? (stub ? ashtray : heads[nx]) : tmp2.copy(ch.seat.fwd).multiplyScalar(2).add(ch.holder.position).setY(1.1 + (exhaling && !cough ? 0.9 : 0));
        tx = exhaling ? (cough ? 0.3 * spikes : -0.25 * sin(Math.PI * ex)) : 0;
      } else if (i === nx) target = jointAt;
      else {
        const r = hash(i * 131 + s.turnNo * 17);
        target = r < 0.55 ? jointAt : r < 0.75 ? tvAt : r < 0.88 ? tmp2.copy(ch.seat.fwd).multiplyScalar(2).add(ch.holder.position).setY(0.4) : heads[(i + 1) % COUNT];
      }
      ch.holder.worldToLocal(tmp.copy(target || jointAt));
      const yaw = clamp(Math.atan2(tmp.x, tmp.z - ch.headZ), -1.1, 1.1), pitch = clamp(Math.atan2(tmp.y - ch.headY, Math.hypot(tmp.x, tmp.z - ch.headZ)), -0.6, 0.5);
      const k = dt > 0 ? 1 - Math.exp(-dt * 5) : 0;
      ch.look.yaw += (yaw - ch.look.yaw) * k; ch.look.pitch += (pitch - ch.look.pitch) * k;
      turn(ch, 'spine.004', 0, 0.3 * ch.look.yaw, 0);
      turn(ch, 'spine.006', 0.22 * slump - 0.8 * ch.look.pitch + nod + tx + 0.3 * slump * stoned, 0.7 * ch.look.yaw, 0.08 * sin(TAU * s.phase / 8 + i));
      for (const b of ch.all) b.bone.quaternion.copy(b.rest).multiply(b.used ? qt.copy(b.Wi).multiply(b.acc).multiply(b.W) : qt.identity());
      ch.holder.updateMatrixWorld(true);
    });
    // ---- the hands, by IK: where each one is meant to be
    const H = chars[h], N = chars[nx], Pv = chars[pv];
    const targets = new Map();
    const want = (ch, sd, at) => { if (ch) targets.set(ch.i * 2 + (sd > 0 ? 1 : 0), at); };
    let m = null, mp = null;
    if (H && N) m = meet(H, P, N, Rn);
    if (H && Pv) mp = meet(Pv, Rp, H, Rh);
    if (H) {
      const mo = atMouth(H, P), mouthKeys = [[STAGE.swap, chest(H, P, swaps ? 1 : 0)], [STAGE.up, mo], [STAGE.hit, mo], [STAGE.hit + 0.05, hold(H, P)], [STAGE.exhale, hold(H, P)]];
      const out = stub ? ashtray.clone().setY(TABLE.top + 0.06) : m.g;
      const tail = [[STAGE.exhale + 0.07, out], [STAGE.hand + 0.01, out], [1, lap(H, P)]];
      if (fresh) {
        const mr = atMouth(H, Rh);
        want(H, P, seq(u, [[0, lap(H, P)], [0.04, mr], ...mouthKeys.slice(1).map(([a, v], k) => [a, k < 2 ? mr : v]), ...tail]));
        tipAt.copy(jointAt).addScaledVector(jointDir, JOINT + 0.01);
        want(H, -P, seq(u, [[0, lap(H, -P)], [0.04, tipAt.clone().addScaledVector(up, -0.07)], [0.09, tipAt.clone().addScaledVector(up, -0.07)], [STAGE.light, lap(H, -P)]]));
      } else if (swaps) {
        want(H, Rh, seq(u, [[0, mp ? mp.r : chest(H, Rh)], [0.08, chest(H, Rh)], [STAGE.light, chest(H, Rh)], [STAGE.light + 0.04, chest(H, Rh, 1)], [mid + 0.01, chest(H, Rh, 1)], [STAGE.swap, lap(H, Rh)]]));
        want(H, P, seq(u, [[STAGE.light, lap(H, P)], [STAGE.light + 0.04, chest(H, P, 1)], ...mouthKeys, ...tail]));
      } else {
        want(H, P, seq(u, [[0, mp ? mp.r : chest(H, P)], [0.08, chest(H, P)], ...mouthKeys, ...tail]));
      }
      if (cough && exhaling) {          // the free hand up to the mouth
        const free = -P, fist = mouthW(H).addScaledVector(headFwd(H), 0.06).addScaledVector(up, -0.03);
        want(H, free, lap(H, free).lerp(fist, smooth(ex * 6) * (1 - smooth((ex - 0.85) * 6))));
      }
    }
    if (N && m && !stub) want(N, Rn, seq(u, [[STAGE.exhale + 0.02, lap(N, Rn)], [STAGE.reach, m.r]]));
    chars.forEach((ch) => {
      if (!ch) return;
      for (const sd of [1, -1]) {
        const at = targets.get(ch.i * 2 + (sd > 0 ? 1 : 0)) || lap(ch, sd);
        const pole = P_(ch, sd * (ch.shX + 0.4), ch.shY - 0.45, ch.hipZ - 0.2);
        ik(ch.arms[sd], at, pole);
      }
    });
    // ---- the joint: in a hand, at a mouth, in the air between two, or stubbed out
    let burn = 1 - 0.6 * ((s.turnNo % FRESH) + u) / FRESH, show = true, glow = 0.25;
    if (H) {
      const inHand = swaps && !fresh && u < mid ? Rh : P;
      const g = grip(H, inHand);
      const mw = fresh ? ramp(u, 0, 0.04) * (1 - ramp(u, STAGE.hit, STAGE.hit + 0.05)) : ramp(u, STAGE.swap, STAGE.up) * (1 - ramp(u, STAGE.hit, STAGE.hit + 0.05));
      const mo = mouthW(H);
      jointAt.copy(g.at).addScaledVector(g.dir, -0.02).lerp(mo, mw);
      jointDir.copy(g.dir).lerp(mouthDir(H, inHand), mw).normalize();
      if (u >= STAGE.reach) {
        const k = ramp(u, STAGE.reach, STAGE.hand);
        if (stub) { jointAt.lerp(ashtray.clone().setY(TABLE.top + 0.03), k).addScaledVector(up, 0.3 * sin(Math.PI * k)); jointDir.lerp(tmp.set(0.3, 0.1, 0.9).normalize(), k).normalize(); burn *= 1 - 0.5 * k; glow *= 1 - k; show = u < STAGE.hand; }
        else if (N) {
          const r = grip(N, Rn), arc = 0.12 + 0.35 * Math.max(0, jointAt.distanceTo(r.at) - 0.2);
          jointAt.lerp(r.at.addScaledVector(r.dir, -0.02), k).addScaledVector(up, arc * sin(Math.PI * k));
          jointDir.lerp(r.dir, k).normalize();
          if (k > 0 && k < 1) jointDir.applyAxisAngle(H.seat.left, TAU * k * Math.min(2, arc * 4));          // tumbling over, when tossed
        }
      }
      glow += 0.75 * inhale * (0.8 + 0.2 * sin(s.t * 40));
      if (fresh) glow *= ramp(u, 0.05, 0.08);
    }
    joint.visible = show && !!H;
    joint.position.copy(jointAt);
    joint.quaternion.setFromUnitVectors(Y, jointDir);
    const len = JOINT * burn;
    paper.scale.set(1, len, 1); ember.position.y = len + 0.004;
    emberM.color.setRGB(0.5 + 0.5 * glow, 0.12 + 0.45 * glow * glow, 0.05 + 0.2 * glow ** 3);
    tipAt.copy(jointAt).addScaledVector(jointDir, len + 0.008);
    emberLight.position.copy(tipAt); emberLight.intensity = joint.visible ? 0.15 + 1.6 * glow * glow : 0;
    // the lighter: in the free hand while a fresh one is lit, else on the table
    const lit = fresh && u < STAGE.light && H;
    if (lit) { const g = grip(H, -P); lighter.position.copy(g.at).addScaledVector(up, -0.02); lighter.rotation.set(0, H.seat.rot + 0.5, 0); }
    else { lighter.position.copy(lighterRest); lighter.rotation.set(Math.PI / 2, 0, 0.6); }
    const fon = lit && u > 0.035 && u < 0.095;
    flame.visible = !!fon; flame.scale.setScalar(0.8 + 0.4 * hash(Math.floor(s.t * 30)));
    flameLight.intensity = fon ? 2.5 : 0; lighter.getWorldPosition(flameLight.position).y += 0.07;
    // ---- smoke
    if (dt > 0) {
      const big = 0.6 + 0.8 * stoned;
      if (H && exhaling && !cough) {
        carry.mouth += dt * 70 * big * Math.sqrt(Math.max(0, 1 - ex));
        const n = Math.floor(carry.mouth); carry.mouth -= n;
        if (n) { const mo = mouthW(H), f = headFwd(H); emit(n, mo, f.multiplyScalar(1.1).addScaledVector(up, 0.35), 0.18, 2.8, 0.03, 0.55 * big, 0.4); }
      }
      if (H && spikes > 0.4) {
        carry.cough += dt * 90 * spikes;
        const n = Math.floor(carry.cough); carry.cough -= n;
        if (n) { const mo = mouthW(H), f = headFwd(H); emit(n, mo, f.multiplyScalar(1.1).addScaledVector(up, -0.1), 0.5, 1.6, 0.04, 0.35 * big, 0.5); }
      }
      if (joint.visible && glow > 0.1) {
        carry.tip += dt * (4 + 8 * glow);
        const n = Math.floor(carry.tip); carry.tip -= n;
        if (n) emit(n, tipAt, tmp.set(0, 0.12, 0), 0.03, 3, 0.015, 0.16, 0.3);
      }
      for (const q of puffs) {
        if (!q.sp.visible) continue;
        q.age += dt;
        if (q.age >= q.life) { q.sp.visible = false; continue; }
        q.vel.multiplyScalar(Math.exp(-dt * 1.6)); q.vel.y += dt * 0.05;
        q.vel.x += dt * 0.04 * sin(q.pos.y * 4 + q.rot); q.vel.z += dt * 0.04 * cos(q.pos.x * 4 + q.rot);
        q.pos.addScaledVector(q.vel, dt);
        if (q.pos.y > ROOM.h - 0.1) { q.pos.y = ROOM.h - 0.1; q.vel.y = 0; }
      }
    }
    for (const q of puffs) {
      if (!q.sp.visible) continue;
      const a = q.age / q.life, sz = q.s0 + (q.s1 - q.s0) * a ** 0.6;
      q.sp.position.copy(q.pos); q.sp.scale.set(sz, sz, 1); q.sp.material.rotation = q.rot + a;
      q.sp.material.opacity = q.a * (1 - a) ** 1.5 * Math.min(1, q.age * 5);
    }
    // ---- the camera: a wide shot from the open end of the U, or (follow) close on the one holding
    // it, going over to the next as it is passed; the jog swings it round, the pitch fader takes it in
    for (const ch of chars) if (ch) heads[ch.i] = ch.head.getWorldPosition(heads[ch.i] || new V3());
    const b = smooth((u - STAGE.exhale) / (1 - STAGE.exhale));
    const fH = heads[h] || tmp.set(...CENTER), fN = heads[nx] || fH;
    const ft = fH.clone().lerp(fN, b);
    const aH = Math.atan2(seats[h].fwd.x, seats[h].fwd.z), aN = Math.atan2(seats[nx].fwd.x, seats[nx].fwd.z);
    const fa = aH + wrap(aN - aH) * b;
    const fd = smooth(follow);
    look.set(...CENTER).lerp(ft, fd);
    const o = fa * fd + s.orbit + 0.03 * sin(s.t * 0.37), dist = (4.5 + (1.35 - 4.5) * fd) * Math.exp(-0.45 * s.zoom);
    camera.position.set(look.x + sin(o) * dist, 1.95 + (ft.y + 0.12 - 1.95) * fd + 0.02 * sin(s.t * 0.53), look.z + cos(o) * dist);
    if (Math.abs(camera.near - 0.05) > 1e-4) { camera.near = 0.05; camera.updateProjectionMatrix(); }
    camera.lookAt(look);
    camera.rotateZ(0.02 * sin(s.t * 0.29));
    // the lettering
    const label = fresh && u < STAGE.light ? 'LIGHTING UP' : u < STAGE.up ? 'PUFF' : u < STAGE.hit ? 'PUFF PUFF' : u < STAGE.down ? 'HOLD IT...' : u < STAGE.exhale ? (cough ? '*COUGH COUGH*' : 'AAAAAH') : stub ? 'STUB IT' : 'PASS > ' + CHARS[nx][1];
    const hh = 2 * Math.tan((camera.fov * Math.PI) / 360);
    hudMesh.scale.set(hh * camera.aspect, hh, 1);
    drawHud(s, camera.aspect, hue, label, burn);
  }
  const heads = [];
  function dispose() { hudTex.dispose(); smTex.dispose(); }
  return { update, dispose };
}
