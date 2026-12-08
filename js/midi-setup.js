// Guided setup for a MIDI controller the tool has no device file for.
//
// A DJ controller of any make has the same parts: two decks with a wheel, transport and pad
// buttons and a pitch fader, and a mixer between them. What differs is which message each part
// sends. This page asks for one control after the other ("press PLAY on the left deck"), listens
// for what arrives, and writes a device file in the form of midi/numark-mixtrack-pro.json. What
// each control then does is not decided here: the roles are copied from that file, the reference
// mapping, so every controller behaves alike and there is one place to change a role.
//
// The file is kept in this browser (localStorage) and, when the page runs from the local server,
// in the library folder too; an open controller page takes it up at once.

const $ = (s, el = document) => el.querySelector(s);
const STORE = 'vj-elato-midi-devices';
const REFERENCE = 'midi/numark-mixtrack-pro.json';

// ---------- what to ask for ----------
// type: button | fader | knob | encoder | jog. core: asked for in the short run too.
// end / want: where an absolute control is left, and what that end means (1 = full, 0 = none),
// so that a fader built the other way round still works the right way.
const mixer = [
  { id: 'xfader', type: 'fader', core: true, name: 'CROSSFADER', ask: 'Slide the crossfader all the way to the LEFT and leave it there.', does: 'blends between deck A (left) and deck B (right)', want: 0 },
  { id: 'A.fader', type: 'fader', core: true, name: 'left channel fader', ask: 'Push the LEFT channel fader (volume) all the way UP and leave it there.', does: 'opacity of deck A', want: 1 },
  { id: 'B.fader', type: 'fader', core: true, name: 'right channel fader', ask: 'Push the RIGHT channel fader (volume) all the way UP and leave it there.', does: 'opacity of deck B', want: 1 },
  ...['A', 'B'].flatMap((d) => [['treble', 'TREBLE (HIGH)', 'hue'], ['mid', 'MID', 'saturation'], ['bass', 'BASS (LOW)', 'contrast']].map(([k, n, what]) => (
    { id: `${d}.${k}`, type: 'knob', name: `${side(d)} ${n} knob`, ask: `Turn the ${side(d).toUpperCase()} channel's ${n} knob fully CLOCKWISE and leave it there.`, does: `${what} of deck ${d}`, want: 1 }))),
  { id: 'A.cue', type: 'button', name: 'left headphone cue', ask: 'Press the LEFT channel\'s headphone button (often marked CUE or PFL, near the channel fader).', does: 'hold for blackout' },
  { id: 'B.cue', type: 'button', name: 'right headphone cue', ask: 'Press the RIGHT channel\'s headphone button (CUE or PFL).', does: 'hold for a strobe burst' },
  { id: 'cuegain', type: 'knob', name: 'headphone volume knob', ask: 'Turn the headphone VOLUME (cue gain) knob fully CLOCKWISE and leave it there.', does: 'feedback trail', want: 1 },
  { id: 'cuemix', type: 'knob', name: 'headphone mix knob', ask: 'Turn the headphone MIX (cue mix) knob fully CLOCKWISE and leave it there.', does: 'strobe rate', want: 1 },
];
const browse = [
  { id: 'browse.turn', type: 'encoder', core: true, name: 'BROWSE knob', ask: 'Turn the BROWSE knob (the one that scrolls the track list) CLOCKWISE, a few clicks.', does: 'walks the clip library' },
  { id: 'browse.press', type: 'button', core: true, name: 'BROWSE knob, pressed', ask: 'PRESS the BROWSE knob.', does: 'goes into a tab, opens a clip' },
  { id: 'back', type: 'button', name: 'BACK', ask: 'Press BACK (beside the browse knob).', does: 'one level up in the library' },
  { id: 'A.load', type: 'button', core: true, name: 'LOAD left', ask: 'Press LOAD for the LEFT deck (LOAD A, or LOAD 1).', does: 'loads the clip under the cursor to deck A' },
  { id: 'B.load', type: 'button', core: true, name: 'LOAD right', ask: 'Press LOAD for the RIGHT deck (LOAD B, or LOAD 2).', does: 'loads the clip under the cursor to deck B' },
];
function side(d) { return d === 'A' ? 'left' : 'right'; }
function deck(d) {
  const S = side(d).toUpperCase(), on = `on the ${S} deck`;
  return [
    { id: `${d}.play`, type: 'button', core: true, name: 'PLAY', ask: `Press PLAY ${on}.`, does: `plays and pauses deck ${d}` },
    { id: `${d}.cuebtn`, type: 'button', core: true, name: 'CUE', ask: `Press CUE ${on} (beside PLAY).`, does: 'restarts the clip' },
    { id: `${d}.jog`, type: 'jog', core: true, name: 'jog wheel', ask: `Turn the big WHEEL ${on} CLOCKWISE, about a quarter turn. Hold it by its edge.`, does: 'moves through the clip; with SCRATCH held: fine control of the effect under the cursor' },
    { id: `${d}.scratch`, type: 'button', core: true, name: 'SCRATCH', ask: `Press SCRATCH ${on} (also marked VINYL, or SHIFT if there is no such button).`, does: 'held: the second layer of the wheel, the EQ knobs and the pads' },
    { id: `${d}.pitch`, type: 'fader', core: true, name: 'pitch fader', ask: `Pull the PITCH (tempo) fader ${on} all the way DOWN, towards you, and leave it there.`, does: 'speed of the clip', want: 1 },
    { id: `${d}.select`, type: 'encoder', core: true, name: 'effect SELECT knob', ask: `Turn the effect SELECT knob ${on} CLOCKWISE, a few clicks. (No such knob: any endless knob of that deck.)`, does: 'moves the effect cursor along the deck\'s sliders' },
    { id: `${d}.ctrl1`, type: 'encoder', core: true, name: 'effect knob 1', ask: `Turn the first effect CONTROL knob ${on} CLOCKWISE (beside SELECT).`, does: 'turns the effect under the cursor' },
    { id: `${d}.ctrl2`, type: 'encoder', name: 'effect knob 2', ask: `Turn the second effect CONTROL knob ${on} CLOCKWISE.`, does: 'turns the next effect' },
    { id: `${d}.selectpress`, type: 'button', name: 'effect SELECT, pressed', ask: `PRESS the effect SELECT knob ${on}.`, does: 'opens a dropdown, resets a slider' },
    { id: `${d}.fx`, type: 'button', name: 'effect ON', ask: `Press the effect ON button ${on}.`, does: 'hold for kaleidoscope' },
    { id: `${d}.keylock`, type: 'button', name: 'KEYLOCK', ask: `Press KEYLOCK ${on} (also marked MASTER TEMPO).`, does: 'sends that side\'s effect knobs to the master effects' },
    { id: `${d}.sync`, type: 'button', name: 'SYNC', ask: `Press SYNC ${on}.`, does: 'loop on and off' },
    { id: `${d}.stutter`, type: 'button', name: 'STUTTER', ask: `Press STUTTER ${on} (a third transport button beside PLAY and CUE, if there is one).`, does: 'hold to invert the picture' },
    { id: `${d}.bend-`, type: 'button', name: 'pitch bend minus', ask: `Press PITCH BEND MINUS ${on}.`, does: 'kaleidoscope one step down' },
    { id: `${d}.bend+`, type: 'button', name: 'pitch bend plus', ask: `Press PITCH BEND PLUS ${on}.`, does: 'kaleidoscope one step up' },
    { id: `${d}.hot1`, type: 'button', name: 'hot cue 1', ask: `Press HOT CUE 1 ${on} (the first pad).`, does: 'mirror left-right' },
    { id: `${d}.hot2`, type: 'button', name: 'hot cue 2', ask: `Press HOT CUE 2 ${on}.`, does: 'mirror top-bottom' },
    { id: `${d}.hot3`, type: 'button', name: 'hot cue 3', ask: `Press HOT CUE 3 ${on}.`, does: 'mirror both' },
    { id: `${d}.delete`, type: 'button', name: 'DELETE', ask: `Press DELETE ${on} (the button that clears a hot cue).`, does: 'resets the deck\'s effects' },
    { id: `${d}.mode`, type: 'button', name: 'loop MODE', ask: `Press the loop MODE button ${on} (also MANUAL / AUTO).`, does: 'cover or contain' },
    { id: `${d}.loopin`, type: 'button', name: 'loop IN', ask: `Press LOOP IN ${on}.`, does: 'hold for zoom 1.5' },
    { id: `${d}.loopout`, type: 'button', name: 'loop OUT', ask: `Press LOOP OUT ${on}.`, does: 'hold for zoom 2.5' },
    { id: `${d}.reloop`, type: 'button', name: 'RELOOP', ask: `Press RELOOP ${on} (also EXIT).`, does: 'zoom and rotation back to rest' },
  ];
}
export const GROUPS = [
  { title: 'Mixer', steps: mixer },
  { title: 'Library', steps: browse },
  { title: 'Left deck', steps: deck('A') },
  { title: 'Right deck', steps: deck('B') },
];
const ALL = GROUPS.flatMap((g) => g.steps.map((s) => ({ ...s, group: g.title })));

// ---------- state ----------
const st = {
  access: null, input: null, output: null, ref: null,
  short: true, steps: [], at: 0,
  found: {},            // id -> control { type, msg, num, ch, rel?, reverse?, high? }
  skipped: new Set(),
  lights: null,         // true / false once asked
  listening: null,      // the capture in progress
};
const keyOf = (c) => `${c.msg}:${c.ch}:${c.num}`;
const taken = (c, but) => Object.entries(st.found).find(([id, f]) => id !== but && keyOf(f) === keyOf(c));

// ---------- reading one control ----------
// Every message since the step began is kept; what the step is after is told from the whole of
// it, not from the first message, because a fader shakes by itself and a wheel sends a touch too.
function parse(data) {
  const [s, d1, d2] = data, type = s >> 4, ch = (s & 0xF) + 1;
  if (type === 0x9) return { msg: 'note', ch, num: d1, val: d2 };
  if (type === 0x8) return { msg: 'note', ch, num: d1, val: 0 };
  if (type === 0xB) return { msg: 'cc', ch, num: d1, val: d2 };
  if (type === 0xE) return { msg: 'pb', ch, num: 0, val: d2 };          // a 14-bit pitch fader: the coarse seven bits are enough
  return null;
}
function capture(step, done, say) {
  const seen = new Map();          // key -> { m, vals: [], t }
  let settle = 0;
  const judge = () => {
    for (const [, s] of seen) {
      const c = { type: step.type, msg: s.m.msg, ch: s.m.ch, num: s.m.num }, v = s.vals, distinct = new Set(v).size;
      const other = taken(c, step.id);
      if (step.type === 'button') {
        const press = s.m.msg === 'note' ? v.some((x) => x > 0) : (distinct <= 2 && v.some((x) => x >= 64));
        if (!press) continue;
        if (other) { say(`That one is already taken as "${nameOf(other[0])}". Press the one asked for.`); seen.clear(); return; }
        return done(c);
      }
      if (s.m.msg === 'note') continue;
      if (step.type === 'fader' || step.type === 'knob') {
        if (v.length < 6 || distinct < 5 || Math.max(...v) - Math.min(...v) < 24) continue;
        if (other) { say(`That one is already taken as "${nameOf(other[0])}". Move the one asked for.`); seen.clear(); return; }
        return done({ ...c, high: v[v.length - 1] >= 64 });          // where it was left: the high or the low end of what it sends
      }
      // encoder, jog: the same few values over and over. Which values tells how it counts.
      if (s.m.msg !== 'cc' || v.length < 4) continue;
      if (other) { say(`That one is already taken as "${nameOf(other[0])}". Turn the one asked for.`); seen.clear(); return; }
      if (distinct >= 6 && Math.max(...v) - Math.min(...v) > 24) { say('This one sends a position, not movement: it has stops at both ends. An endless knob is needed here. Try another, or skip.'); seen.clear(); return; }
      const bucket = (x) => (x >= 1 && x <= 31 ? 'twos+' : x >= 97 ? 'twos-' : x >= 65 && x <= 96 ? 'offset+' : x >= 32 && x <= 63 ? 'offset-' : '');
      const tally = {}; for (const x of v) { const b = bucket(x); if (b) tally[b] = (tally[b] || 0) + 1; }
      const best = Object.entries(tally).sort((a, b) => b[1] - a[1])[0];
      if (!best) continue;
      const out = { ...c };
      if (best[0].startsWith('offset')) out.rel = 'offset';          // 65 = one step clockwise, 63 = one back
      if (best[0].endsWith('-')) out.reverse = true;                 // it counts down when turned clockwise
      return done(out);
    }
  };
  return (data) => {
    const m = parse(data); if (!m) return;
    const k = keyOf(m), s = seen.get(k) || { m, vals: [] };
    s.vals.push(m.val); seen.set(k, s);
    clearTimeout(settle);
    // a button is known at once; a fader or knob when it has come to rest; a wheel after a few ticks
    settle = setTimeout(judge, step.type === 'button' ? 60 : step.type === 'fader' || step.type === 'knob' ? 700 : 250);
  };
}
const nameOf = (id) => { const s = ALL.find((x) => x.id === id); return s ? `${s.group}: ${s.name}` : id; };

// ---------- the device file ----------
export function buildDevice(name, port, found, lights, ref) {
  const controls = {}, roles = {};
  for (const s of ALL) {
    const f = found[s.id]; if (!f) continue;
    const c = { label: `${s.group}: ${s.name}`, type: f.type, msg: f.msg, num: f.num, ch: f.ch };
    if (f.rel) c.rel = f.rel;
    if (f.reverse) c.reverse = true;
    if (!lights || f.msg !== 'note') c.noLed = true;
    controls[s.id] = c;
    const role = JSON.parse(JSON.stringify((ref.roles || {})[s.id] || { do: 'none' }));
    if ('want' in s && 'high' in f) {                     // which way round this unit's fader or knob is built
      const invert = (f.high ? 1 : 0) !== s.want;
      for (const r of [role, role.shift]) if (r && (r.do === 'param' || r.do === 'master')) { if (invert) r.invert = true; else delete r.invert; }
    }
    if (s.type === 'encoder' || s.type === 'jog') for (const r of [role, role.shift]) if (r) delete r.invert;      // the reference unit's own quirk; here clockwise is already known
    roles[s.id] = role;
  }
  return {
    device: name, match: [port], captured: new Date().toISOString().slice(0, 10), by: 'guided setup',
    led: { on: 127, off: 0 },
    notes: ['Written by the guided setup (midi-setup.html). The controls were learnt from the unit; the roles are those of the reference mapping, midi/numark-mixtrack-pro.json.'],
    controls, roles,
  };
}
export const slug = (name) => (name || 'controller').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'controller';
export function stored() { try { return JSON.parse(localStorage.getItem(STORE) || '{}'); } catch { return {}; } }
async function save(dev) {
  const all = stored(); all[slug(dev.device)] = dev;
  localStorage.setItem(STORE, JSON.stringify(all));          // an open controller page hears this change and takes the file up
  let where = 'in this browser';
  try {
    const r = await fetch(new URL('midi/user', location.href), { method: 'POST', body: JSON.stringify(dev) });
    if (r.ok && (await r.json()).saved) where = 'in this browser and in the library folder';
  } catch { /* no local server: the browser's copy is the one */ }
  return where;
}

// ---------- the page ----------
const el = { pick: $('#pick'), run: $('#run'), end: $('#end'), ports: $('#ports'), status: $('#status'), group: $('#group'), ask: $('#ask'), does: $('#does'), note: $('#note'), count: $('#count'), list: $('#list'), bar: $('#bar') };
const show = (name) => { for (const k of ['pick', 'run', 'end']) el[k].classList.toggle('hidden', k !== name); };

async function start() {
  try { st.ref = await (await fetch(new URL(REFERENCE, location.href), { cache: 'no-store' })).json(); }
  catch { st.ref = { roles: {} }; }
  if (!navigator.requestMIDIAccess) { el.status.textContent = 'This browser has no Web MIDI. Use Chrome, Edge or Firefox.'; return; }
  try { st.access = await navigator.requestMIDIAccess({ sysex: false }); }
  catch (e) { el.status.textContent = 'The browser did not allow MIDI: ' + e.message; return; }
  st.access.onstatechange = ports; ports();
}
function ports() {
  const ins = [...st.access.inputs.values()];
  el.ports.innerHTML = '';
  el.status.textContent = ins.length ? 'Pick your controller:' : 'No MIDI controller found. Plug it in (straight into the computer, not through a hub) and it shows up here.';
  for (const p of ins) {
    const b = document.createElement('button'); b.textContent = p.name; b.className = 'port';
    b.addEventListener('click', () => begin(p));
    el.ports.appendChild(b);
  }
}
function begin(port) {
  st.input = port; st.output = [...st.access.outputs.values()].find((o) => o.name === port.name) || null;
  st.short = $('#short').checked;
  st.steps = ALL.filter((s) => !st.short || s.core);
  st.at = 0; st.found = {}; st.skipped.clear();
  port.onmidimessage = (e) => { if (st.listening) st.listening(e.data); else if (!el.end.classList.contains('hidden')) tried(e.data); };
  $('#device-name').value = port.name;
  show('run'); step();
}
function step() {
  const s = st.steps[st.at];
  if (!s) return finish();
  el.group.textContent = s.group; el.ask.textContent = s.ask; el.does.textContent = 'In the tool: ' + s.does; el.note.textContent = '';
  el.count.textContent = `${st.at + 1} of ${st.steps.length}`;
  el.bar.style.width = (st.at / st.steps.length * 100) + '%';
  $('#skip-group').textContent = `skip the rest of "${s.group}"`;
  st.listening = capture(s, (c) => {
    st.listening = null; st.found[s.id] = c; st.skipped.delete(s.id);
    el.note.textContent = `Got it: ${describe(c)}`; el.note.className = 'note ok';
    setTimeout(() => { st.at++; step(); }, 550);
  }, (text) => { el.note.textContent = text; el.note.className = 'note warn'; });
}
const describe = (c) => `${c.msg === 'note' ? 'note' : c.msg === 'pb' ? 'pitch bend' : 'control'} ${c.msg === 'pb' ? '' : c.num + ' '}on channel ${c.ch}${c.rel ? ', counts from 64' : ''}${c.reverse ? ', turned the other way' : ''}`;
const toList = () => { if (!st.one) return false; st.one = false; st.listening = null; st.at = st.steps.length; show('end'); paint(); return true; };
$('#skip').addEventListener('click', () => { if (toList()) return; st.listening = null; st.skipped.add(st.steps[st.at].id); st.at++; step(); });
$('#skip-group').addEventListener('click', () => { if (toList()) return; const g = st.steps[st.at].group; st.listening = null; while (st.steps[st.at] && st.steps[st.at].group === g) { st.skipped.add(st.steps[st.at].id); st.at++; } step(); });
$('#back').addEventListener('click', () => { if (toList()) return; if (st.at > 0) { st.listening = null; st.at--; delete st.found[st.steps[st.at].id]; step(); } });

function finish() {
  st.listening = null; el.bar.style.width = '100%';
  show('end'); paint();
  const notes = Object.values(st.found).filter((c) => c.msg === 'note');
  const q = $('#lights');
  if (!st.output || !notes.length) { st.lights = false; q.classList.add('hidden'); return; }
  q.classList.remove('hidden');
  for (const c of notes) st.output.send([0x90 | (c.ch - 1), c.num, 127]);          // most units light a button when its own note is sent back
}
function lightsAnswer(yes) {
  st.lights = yes; $('#lights').classList.add('hidden');
  for (const c of Object.values(st.found)) if (c.msg === 'note' && st.output) st.output.send([0x90 | (c.ch - 1), c.num, 0]);
}
$('#lights-yes').addEventListener('click', () => lightsAnswer(true));
$('#lights-no').addEventListener('click', () => lightsAnswer(false));
function paint() {
  const n = Object.keys(st.found).length;
  $('#summary').textContent = `${n} control${n === 1 ? '' : 's'} learnt${st.skipped.size ? `, ${st.skipped.size} skipped` : ''}. Touch any control to see it light up below; click a line to learn that one again.`;
  el.list.innerHTML = '';
  for (const s of st.steps) {
    const c = st.found[s.id], row = document.createElement('button');
    row.className = 'row' + (c ? '' : ' none'); row.dataset.id = s.id;
    row.innerHTML = `<span class="g"></span><span class="n"></span><span class="m"></span>`;
    $('.g', row).textContent = s.group; $('.n', row).textContent = s.name; $('.m', row).textContent = c ? describe(c) : 'skipped';
    row.addEventListener('click', () => { st.at = st.steps.indexOf(s); show('run'); stepOne(); });
    el.list.appendChild(row);
  }
}
// one control learnt again from the list: back to the list afterwards, not on through the rest
function stepOne() {
  const s = st.steps[st.at];
  el.group.textContent = s.group; el.ask.textContent = s.ask; el.does.textContent = 'In the tool: ' + s.does; el.note.textContent = ''; el.count.textContent = 'one control';
  $('#skip-group').textContent = 'leave it as it was';
  st.one = true;                    // skip and back from here both lead to the list
  st.listening = capture(s, (c) => { st.found[s.id] = c; toList(); }, (text) => { el.note.textContent = text; el.note.className = 'note warn'; });
}
function tried(data) {
  const m = parse(data); if (!m) return;
  const hit = Object.entries(st.found).find(([, c]) => keyOf(c) === keyOf(m));
  if (!hit) return;
  const row = $(`.row[data-id="${CSS.escape(hit[0])}"]`, el.list); if (!row) return;
  row.classList.add('hit'); clearTimeout(row._t); row._t = setTimeout(() => row.classList.remove('hit'), 400);
}
$('#save').addEventListener('click', async () => {
  const dev = buildDevice($('#device-name').value.trim() || st.input.name, st.input.name, st.found, !!st.lights, st.ref);
  const where = await save(dev);
  $('#saved').textContent = `Saved ${where}. An open controller page is using it now; otherwise open the controller and the unit is ready. If it works well, send the downloaded file to the project so the next owner of this model needs no setup.`;
  const a = $('#download'); a.href = URL.createObjectURL(new Blob([JSON.stringify(dev, null, 1)], { type: 'application/json' })); a.download = slug(dev.device) + '.json'; a.classList.remove('hidden');
});
$('#again').addEventListener('click', () => { show('pick'); ports(); });

window.vjSetup = { st, buildDevice, stored };          // for tests
start();
