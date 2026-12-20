// A game generator's picture (games.js): a three.js scene drawn on a canvas of its own, in a WebGL
// context of its own, which the deck takes as its picture every frame, the way it takes MilkDrop's
// (milk.js). So every deck look, the crossfader and the master work on it unchanged.
//
// Unlike MilkDrop it is drawn on the controller's preview too: the game runs in the controller and
// both stages draw the same state. The canvas is small, a few hundred lines high (the deck's
// "lines" setting), and the generator's shader scales it up without smoothing.
//
// three.js (vendor/three, MIT) is fetched when a game is first loaded, through the import map of
// player.html and controller.html.
//
// The canvas has an alpha channel: a game that clears to transparent (choose_character's environment
// slider) is see-through there, and the deck lays it over the other one (gl.js render).

import { GAME_BY_ID, gameUrl } from './games.js';
import { createPs1 } from './ps1.js';

let loading = null, live = 0;
function library() {
  loading = loading || Promise.all([import('three'), import('three/addons/loaders/GLTFLoader.js')]).then(([THREE, gltf]) => ({ THREE, GLTFLoader: gltf.GLTFLoader }));
  return loading;
}

// { canvas, ready, failed, frames, render(state, dt, params, aspect), dispose() }. frames counts the
// pictures drawn, so the deck knows when there is a new one to take.
export function createThreeView(gameId) {
  const canvas = document.createElement('canvas');
  canvas.width = 320; canvas.height = 240;
  const v = { canvas, ready: false, failed: null, frames: 0, gone: false, renderer: null, scene: null, camera: null, game: null };
  live++;
  if (!GAME_BY_ID[gameId]) v.failed = `unknown game "${gameId}"`;
  else {
    Promise.all([library(), import(gameUrl(gameId, 'view.js'))]).then(async ([{ THREE, GLTFLoader }, mod]) => {
      if (v.gone) return;
      const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(1);
      const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, canvas.width / canvas.height, 0.1, 400);
      const ps1 = createPs1(THREE), loader = new GLTFLoader();
      const load = (file) => loader.loadAsync(gameUrl(gameId, file)).then((g) => { ps1.apply(g.scene); return g; });
      v.renderer = renderer; v.scene = scene; v.camera = camera; v.ps1 = ps1;          // before createView, so a dispose meanwhile frees them
      const game = await mod.createView({ THREE, scene, camera, renderer, load, ps1, base: gameUrl(gameId, '') });
      if (v.gone) { free(game); return; }
      v.game = game; v.ready = true;
    }).catch((e) => { v.failed = String(e.message || e); console.error('game ' + gameId + ' could not start', e); });
  }
  v.render = (state, dt, params = {}, aspect = 16 / 9) => {
    if (!v.ready) return;
    const lines = Math.max(90, Math.min(1080, Number(params.g_pLines) || 240)), h = lines, w = Math.max(2, Math.round(lines * aspect));
    if (canvas.width !== w || canvas.height !== h) {
      v.renderer.setSize(w, h, false);
      v.camera.aspect = w / h; v.camera.updateProjectionMatrix();
    }
    const u = v.ps1.uniforms;
    u.ps1Res.value.set(w, h);
    u.ps1Snap.value = params.g_pSnap ?? 1;
    u.ps1Affine.value = params.g_pAffine ?? 1;
    u.ps1Dither.value = (params.g_pDither ?? true) ? 1 : 0;
    try { v.game.update(state, dt, params); } catch (e) { if (!v.warned) { v.warned = true; console.error('game update failed', e); } }
    v.renderer.render(v.scene, v.camera);
    v.frames++;
  };
  function free(game) {
    try { if (game && game.dispose) game.dispose(); } catch (e) { console.error(e); }
    if (v.scene) v.scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      for (const m of [].concat(o.material || [])) { for (const k of Object.keys(m)) if (m[k] && m[k].isTexture) m[k].dispose(); m.dispose(); }
    });
    if (v.renderer) { v.renderer.dispose(); v.renderer.forceContextLoss(); }
    v.renderer = v.scene = v.camera = v.game = null;
    canvas.width = canvas.height = 1;
  }
  v.dispose = () => {
    if (v.gone) return;
    v.gone = true; v.ready = false; live--;
    free(v.game);
  };
  return v;
}

// The card a game shows until its scene is ready (and on its library card): its name, and why not, if it failed.
export function gameCard(canvas, gameId, note) {
  canvas.width = 640; canvas.height = 360;
  const c = canvas.getContext('2d'), g = GAME_BY_ID[gameId];
  c.fillStyle = '#101018'; c.fillRect(0, 0, 640, 360);
  c.fillStyle = '#1d1d2c';
  for (let y = 0; y < 360; y += 24) for (let x = (y / 24) % 2 ? 0 : 24; x < 640; x += 48) c.fillRect(x, y, 24, 24);
  c.strokeStyle = '#ffb347'; c.lineWidth = 3;
  c.beginPath(); c.moveTo(320, 70); c.lineTo(370, 110); c.lineTo(345, 160); c.lineTo(295, 160); c.lineTo(270, 110); c.closePath(); c.stroke();          // a low-poly gem
  c.beginPath(); c.moveTo(270, 110); c.lineTo(370, 110); c.moveTo(320, 70); c.lineTo(295, 160); c.moveTo(320, 70); c.lineTo(345, 160); c.stroke();
  c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = '700 40px system-ui, sans-serif'; c.fillText(g ? g.title : gameId, 320, 215);
  c.font = '16px system-ui, sans-serif'; c.fillStyle = 'rgba(255, 255, 255, 0.65)';
  c.fillText(note || 'game', 320, 260, 600);
  return canvas;
}

export const threeLive = () => live;
