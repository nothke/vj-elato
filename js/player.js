import { createBus } from './bus.js';
import { Stage } from './stage.js';
import { createLog } from './log.js';

const log = createLog('player');

const bus = createBus('player');
const canvas = document.getElementById('gl');
const black = document.getElementById('black');
const overlay = document.getElementById('overlay');

const stage = new Stage({
  videos: { A: document.getElementById('deckA'), B: document.getElementById('deckB') },
  canvas,
  onEvent: (e) => {
    if (e.type === 'loadfail') log.error('deck.loadfail', `deck ${e.deck}: ${e.why}`, { title: e.meta && e.meta.title, url: e.meta && e.meta.url });
    else if (e.type === 'error') log.error('deck.error', `deck ${e.deck}: ${e.why}`);
    else if (e.type === 'retry') log.warn('deck.retry', `deck ${e.deck}: ${e.why}`);
    else if (e.type === 'loaded') log.info('deck.loaded', `deck ${e.deck}: ${e.meta && e.meta.title}`);
  },
  layout: (st) => {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.round(window.innerWidth * dpr), h = Math.round(window.innerHeight * dpr);
    const s = st.master.scale || 1;
    return { canvas: [w, h], fbo: [w * s, h * s], panes: { out: [0, 0, w, h] } };
  },
});
window.addEventListener('resize', () => stage.relayout());
if (!stage.renderer) { console.warn('WebGL2 unavailable; running CSS-only'); log.warn('player.webgl', 'WebGL2 unavailable, CSS only'); }
else log.info('player.gpu', stage.info || 'webgl2');

let controllerSeen = 0;
function applyBlackout() { black.style.opacity = stage.master.blackout ? 1 : 0; }

// ---------- messages ----------
// id, since, visible: the controller follows one player when several are open, and tells them apart by these
const me = { id: Math.random().toString(36).slice(2, 10), since: Date.now() };
function status() {
  bus.send('status', { ...stage.status(), fullscreen: !!document.fullscreenElement, visible: document.visibilityState === 'visible', ...me });
}
setInterval(status, 250);

bus.on('*', () => { controllerSeen = Date.now(); overlay.classList.add('hidden'); });
bus.on('load', (m) => { log.info('deck.load', `deck ${m.deck} <- ${m.meta && m.meta.title}`, { kind: m.source.kind, via: m.source.via }); stage.load(m.deck, m.source, m.meta); });
// low frame rate for a while is worth a line
let lowSince = 0;
setInterval(() => {
  if (!stage.renderer) return;
  if (stage.fps && stage.fps < 20) { lowSince = lowSince || Date.now(); if (Date.now() - lowSince > 5000) { log.warn('player.fps', `${stage.fps} fps`, { gpu: stage.info }); lowSince = Date.now(); } }
  else lowSince = 0;
}, 2000);
bus.on('log?', () => bus.send('log', { entries: log.entries() }));
bus.on('play', (m) => stage.play(m.deck));
bus.on('pause', (m) => stage.pause(m.deck));
bus.on('restart', (m) => stage.restart(m.deck));
bus.on('seek', (m) => stage.seek(m.deck, m.time));
bus.on('deck', (m) => stage.setParams(m.deck, m.params));
bus.on('master', (m) => { stage.setMaster(m.params); applyBlackout(); });
bus.on('audio', (m) => stage.setAudio(m.levels));          // what the controller hears, thirty times a second
bus.on('mods', (m) => stage.setMods(m.mods));
bus.on('flight', (m) => stage.setFlight(m.deck, m));          // the plane of a flight generator, flown in the controller
bus.on('sync', (m) => {
  for (const name of ['A', 'B']) {
    const s = m.decks[name];
    if (!s) continue;
    stage.setParams(name, s.params || {});
    if (s.source) stage.load(name, s.source, { ...s.meta, time: s.time, paused: s.playing === false });
  }
  stage.setMaster(m.master || {});
  stage.setMods(m.mods || {});
  applyBlackout();
});
bus.on('ping', () => status());
bus.on('state?', () => { bus.send('state', { ...stage.status(), fullscreen: !!document.fullscreenElement, visible: document.visibilityState === 'visible', ...me }); });

// Is the controller still there? Silence does not say: a controller tab in the background or
// minimised has its timers throttled, down to one tick a minute, and is quiet while perfectly
// alive. The controller holds a Web Lock for as long as its tab is open, and that can be asked
// for directly. (Without Web Locks: only a silence too long for throttling counts.) The start
// panel shows until a controller first talks; after that a closed controller only puts a small
// line in the corner, and nothing at all in fullscreen.
const note = document.getElementById('note');
async function checkController() {
  let open = Date.now() - controllerSeen < 90000;
  if (navigator.locks && navigator.locks.query) {
    try { open = (await navigator.locks.query()).held.some((l) => l.name === 'vj-elato-controller'); } catch { /* keep the guess */ }
  }
  note.classList.toggle('hidden', !controllerSeen || open || !!document.fullscreenElement);
}
setInterval(checkController, 2000);

// ---------- cameras: allowed in this window? ----------
// A camera on a deck is opened by this window, and the browser asks first. In full screen the
// question cannot be seen (the address bar it hangs from is hidden), so it is best answered here,
// on the start panel, before the show: the panel says how things stand and has a button that
// makes the browser ask now. Firefox forgets the answer, and asks anew for a camera plugged in
// later, unless "Remember this decision" is ticked.
const camState = document.getElementById('cam-state'), camAllow = document.getElementById('cam-allow'), camCheck = document.getElementById('cam-check');
let camHere = false;      // allowed by the button in this visit, whatever the browser says it will remember
async function checkCameras() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { camState.textContent = 'Cameras: this browser gives no camera access here.'; camAllow.classList.add('hidden'); return; }
  let state = 'unknown';
  try { state = (await navigator.permissions.query({ name: 'camera' })).state; } catch { /* a browser that cannot say */ }
  camCheck.className = 'hint' + (state === 'granted' ? ' ok' : state === 'denied' ? ' bad' : '');
  camState.textContent = state === 'granted' ? 'Cameras are allowed in this window.'
    : state === 'denied' ? 'Cameras are blocked for this page: allow them in the browser\'s site settings, or no camera will show here.'
    : camHere ? 'Cameras are allowed in this window for now. To keep it so, and for a camera plugged in later, tick "Remember this decision" when the browser asks.'
    : 'Cameras are not allowed in this window yet. Allow them now: full screen hides the browser\'s question. In Firefox tick "Remember this decision".';
  camAllow.classList.toggle('hidden', state === 'granted' || state === 'denied');
  camAllow.textContent = camHere ? 'ask again' : 'allow cameras';
}
camAllow.addEventListener('click', async (e) => {
  e.stopPropagation();      // not a click for full screen
  try { const s = await navigator.mediaDevices.getUserMedia({ video: true, audio: false }); for (const t of s.getTracks()) t.stop(); camHere = true; log.info('cam.allowed', 'cameras allowed from the start panel'); }
  catch (err) { camHere = false; log.warn('cam.refused', `camera not allowed from the start panel: ${(err && err.name) || err}`); }
  checkCameras();
});
checkCameras();
if (navigator.permissions && navigator.permissions.query) navigator.permissions.query({ name: 'camera' }).then((p) => { p.onchange = checkCameras; }, () => {});

// ---------- local interaction ----------
function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen().catch(() => {});
}
// a click anywhere in the window goes full screen; it never leaves it (Esc or F does), so a stray click mid-show does nothing
document.addEventListener('click', () => { if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {}); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'f' || e.key === 'F') toggleFullscreen();
  if (e.key === 'h' || e.key === 'H') overlay.classList.toggle('hidden');
  if (e.key === 'b' || e.key === 'B') { stage.setMaster({ blackout: !stage.master.blackout }); applyBlackout(); }
});
let cursorTimer;
document.addEventListener('mousemove', () => {
  document.body.classList.add('show-cursor');
  clearTimeout(cursorTimer);
  cursorTimer = setTimeout(() => document.body.classList.remove('show-cursor'), 2000);
});

// A fresh player asks the controller for everything; the controller answers with a sync.
bus.send('hello');
