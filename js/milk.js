// MilkDrop on a deck. Butterchurn (vendor/butterchurn, MIT) is MilkDrop 2 for WebGL: a preset is a
// small program of its own (equations for every frame and every point of a mesh, the last frame
// fed back and warped, waveforms and shapes on top), nothing a generator's one shader could be.
// So it draws on a canvas of its own, in a WebGL context of its own, and the deck takes that
// canvas as its picture every frame, the way it takes a video's.
//
// What that costs (measured 2026-12-11, HD 520): about 100 MB of memory an instance whatever the
// size, about 2 MB more for every preset shown once, and 2 to 17 ms of the page's time a frame
// depending on the preset. So an instance exists only while a deck shows it, and only on the
// player: the controller's preview shows a card in its place.
//
// The library and the preset pack are fetched when first needed, not at start.

import { MILK_PRESETS } from './milkdrop-presets.js';

let loading = null, live = 0;
function script(src) {
  return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('could not load ' + src)); document.head.appendChild(s); });
}
function library() {
  loading = loading || Promise.all([script(new URL('../vendor/butterchurn/butterchurn.min.js', import.meta.url).href), script(new URL('../vendor/butterchurn/butterchurnPresetsMinimal.min.js', import.meta.url).href)]).then(() => {
    const bc = window.butterchurn.default || window.butterchurn, pack = window.butterchurnPresetsMinimal.default || window.butterchurnPresetsMinimal;
    return { bc, presets: pack.getPresets() };
  });
  return loading;
}

const SILENCE = new Uint8Array(1024).fill(128);

// One instance: { canvas, ready, frames, size(w, h), preset(index, blendSeconds), draw(wave, seconds), dispose() }.
// canvas is what the deck reads; frames counts the pictures drawn, so the deck knows when there is a new one.
export function createMilk(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const m = { canvas, ready: false, failed: null, frames: 0, viz: null, presets: null, want: null, shown: -1, gone: false };
  live++;
  library().then(({ bc, presets }) => {
    if (m.gone) return;
    // an audio context is asked for only to make the analysers the library wants; no sound goes through it (an offline one, which a page may make without being clicked)
    const ac = new (window.OfflineAudioContext || window.AudioContext)(1, 1024, 44100);
    m.viz = bc.createVisualizer(ac, canvas, { width: canvas.width, height: canvas.height, pixelRatio: 1 });
    m.presets = presets; m.ready = true;
    if (m.want) m.preset(...m.want);
  }).catch((e) => { m.failed = String(e.message || e); console.error('MilkDrop could not start', e); });
  m.size = (nw, nh) => { if (nw === canvas.width && nh === canvas.height) return; canvas.width = nw; canvas.height = nh; if (m.viz) m.viz.setRendererSize(nw, nh); };
  m.preset = (index, blend) => {
    m.want = [index, blend];
    if (!m.ready || index === m.shown) return;
    const name = MILK_PRESETS[Math.max(0, Math.min(MILK_PRESETS.length - 1, index | 0))];
    m.viz.loadPreset(m.presets[name], m.shown < 0 ? 0 : Math.max(0, blend || 0));
    m.shown = index;
  };
  // wave: 1024 bytes of the sound as it is right now, round 128 (what the controller hears), or nothing; seconds: how much of the generator's time has passed
  m.draw = (wave, seconds) => {
    if (!m.ready) return;
    const a = wave && wave.length ? wave : SILENCE;
    m.viz.render({ audioLevels: { timeByteArray: a, timeByteArrayL: a, timeByteArrayR: a }, elapsedTime: Math.max(1e-3, Math.min(0.25, seconds)) });
    m.frames++;
  };
  m.dispose = () => {
    if (m.gone) return;
    m.gone = true; live--;
    try { const gl = canvas.getContext('webgl2'); const ext = gl && gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); } catch { /* never had one */ }
    canvas.width = canvas.height = 1; m.viz = null; m.presets = null;
  };
  return m;
}

// The card a stage without MilkDrop (the controller's preview, a library thumbnail) shows in its place.
// What a stage without MilkDrop shows for it (the controller's preview: the visualiser itself runs in the player only).
export function milkCard(canvas, index) {
  canvas.width = 640; canvas.height = 360;
  const c = canvas.getContext('2d');
  const g = c.createLinearGradient(0, 0, 640, 360); g.addColorStop(0, '#241046'); g.addColorStop(0.5, '#0d2a4a'); g.addColorStop(1, '#3a0f2e');
  c.fillStyle = g; c.fillRect(0, 0, 640, 360);
  c.strokeStyle = 'rgba(255, 181, 71, 0.5)'; c.lineWidth = 2;
  for (let i = 0; i < 9; i++) { c.beginPath(); c.ellipse(320, 180, 40 + i * 34, 22 + i * 19, 0.2 * i, 0, Math.PI * 2); c.stroke(); }
  // the preset's still, made ahead of time (tests/milk_thumbs.py), in place of words: `shown` tells the stage to take the canvas anew
  const i = Math.max(0, Math.min(MILK_PRESETS.length - 1, index | 0)), img = new Image();
  canvas.cardFor = i; canvas.shown = 0;
  img.onload = () => { if (canvas.cardFor !== i) return; c.drawImage(img, 0, 0, 640, 360); canvas.shown = 1; };
  img.src = new URL(`../vendor/butterchurn/thumbs/${i}.jpg`, import.meta.url).href;
  return canvas;
}

export const milkLive = () => live;
