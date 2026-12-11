// Listening to the music: the microphone or the line input, turned into four numbers a slider can
// follow. low, mid and high are how loud the bass, the middle and the top are right now (0..1);
// beat jumps to 1 when a bass hit lands and falls away again.
//
// A room is loud or quiet, a line input hot or weak, so nothing here trusts absolute loudness:
// each band is measured against its own recent quietest and loudest (the range drifts slowly
// towards what comes in), and a beat is a bass level that stands clear of its own last second.
// The sensitivity only scales the result.

const BANDS = { low: [30, 150], mid: [150, 2000], high: [2000, 10000] };
const TICK = 33;                 // ms between readings: thirty a second

export function createSound(onLevels, onBeat) {
  const s = {
    on: false, error: null, gain: 1, device: '',
    ctx: null, stream: null, analyser: null, bins: null, timer: 0,
    floor: { low: 0, mid: 0, high: 0 }, peak: { low: 0.1, mid: 0.1, high: 0.1 },
    levels: { low: 0, mid: 0, high: 0, beat: 0 },
    recent: [], lastBeat: 0, last: 0,
  };

  function band(name) {
    const hz = s.ctx.sampleRate / s.analyser.fftSize, [lo, hi] = BANDS[name];
    let sum = 0, n = 0;
    for (let i = Math.max(1, Math.round(lo / hz)); i <= Math.min(s.bins.length - 1, Math.round(hi / hz)); i++) { sum += s.bins[i]; n++; }
    return n ? sum / n / 255 : 0;
  }
  function read() {
    const now = performance.now(), dt = Math.min(0.2, (now - (s.last || now)) / 1000); s.last = now;
    s.analyser.getByteFrequencyData(s.bins);
    if (s.wantWave) s.analyser.getByteTimeDomainData(s.waveAll);          // the sound itself, for MilkDrop: only read while something wants it
    const out = s.levels;
    let bass = 0;
    for (const name of ['low', 'mid', 'high']) {
      const raw = band(name);
      if (name === 'low') bass = raw;
      // the range this band moves in: its ends give way slowly (over some ten seconds), and at once when passed
      s.peak[name] = Math.max(raw, s.peak[name] - (s.peak[name] - s.floor[name]) * dt * 0.08, s.floor[name] + 0.04);
      s.floor[name] = Math.min(raw, s.floor[name] + (s.peak[name] - s.floor[name]) * dt * 0.05);
      const v = Math.min(1, Math.max(0, (raw - s.floor[name]) / (s.peak[name] - s.floor[name])) * s.gain);
      out[name] = v > out[name] ? v : Math.max(v, out[name] - dt * 4);          // up at once, down over a quarter second
    }
    // a beat: the bass well above its own average of the last second, and not within a quarter second of the one before
    s.recent.push(bass); if (s.recent.length > 30) s.recent.shift();
    const avg = s.recent.reduce((a, b) => a + b, 0) / s.recent.length;
    out.beat *= Math.exp(-dt * 7);
    if (s.recent.length > 8 && bass > avg * 1.3 + 0.02 && bass - s.floor.low > (s.peak.low - s.floor.low) * 0.45 && now - s.lastBeat > 250) { s.lastBeat = now; out.beat = 1; if (onBeat) onBeat(Date.now()); }
    onLevels(out, s.wantWave ? s.wave : null);
  }

  async function start(device) {
    stop();
    s.device = device || '';
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { s.error = 'this browser gives no sound input here'; return false; }
    try {
      // as it comes in: a browser's echo and noise handling is made for speech and flattens music
      s.stream = await navigator.mediaDevices.getUserMedia({ video: false, audio: { deviceId: s.device ? { exact: s.device } : undefined, echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch (e) {
      s.error = e && e.name === 'NotAllowedError' ? 'sound input was not allowed' : e && (e.name === 'NotFoundError' || e.name === 'OverconstrainedError') ? 'no sound input found' : 'sound input: ' + ((e && e.message) || e);
      return false;
    }
    s.ctx = new (window.AudioContext || window.webkitAudioContext)();
    s.analyser = s.ctx.createAnalyser(); s.analyser.fftSize = 2048; s.analyser.smoothingTimeConstant = 0.3;
    s.ctx.createMediaStreamSource(s.stream).connect(s.analyser);          // to the analyser only: nothing is played back
    s.bins = new Uint8Array(s.analyser.frequencyBinCount);
    s.waveAll = new Uint8Array(s.analyser.fftSize); s.wave = s.waveAll.subarray(0, 1024);
    s.recent = []; s.last = 0; s.error = null; s.on = true;
    if (s.ctx.state === 'suspended') s.ctx.resume().catch(() => {});
    s.timer = setInterval(read, TICK);
    return true;
  }
  function stop() {
    clearInterval(s.timer); s.timer = 0;
    if (s.stream) for (const t of s.stream.getTracks()) t.stop();
    if (s.ctx) s.ctx.close().catch(() => {});
    s.stream = s.ctx = s.analyser = null; s.on = false;
    s.levels = { low: 0, mid: 0, high: 0, beat: 0 };
    onLevels(s.levels);
  }
  async function inputs() {
    try { return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput' && d.deviceId).map((d, i) => ({ id: d.deviceId, name: d.label || `Input ${i + 1}` })); }
    catch { return []; }
  }
  return { state: s, start, stop, inputs, setGain: (g) => { s.gain = g; } };
}
