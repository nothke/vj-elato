// Choose your character, the game: the intro screen of a PS1 game, nine characters standing in a
// ring on a dark stage and a camera inside it, swinging from one to the next. Run in the controller
// (games.js); no three.js here, only numbers.
//
//   genA (character)      which one: the slider (or the knob on it) cut in nine
//   g_style (style)       the idle of the one in focus: 0 its own, 1.. one of the nine; only a turn
//                         of it changes anything, and each keeps what it was given (state.styles,
//                         -1 own), so moving on to the next leaves that one as it was
//   g_dance (dance)       all of them off their pedestals into a line, dancing together; eased
//                         (about a second and a half all the way), so a quick turn makes them hop over
//   stickY (pitch fader)  the camera in (+, towards you) and out
//   throttle (bass knob)  half time, the tempo, double time (in three steps, so it stays on the beat)
//   jog                   the camera round the one in focus; it drifts back when let go
// The camera is a spring on the ring, so a quick turn of the knob swings it past and back.
//
// Everything moves to the music: state.phase counts beats (of the time the bass knob picks). It runs
// at the deck's BPM, and once a tempo is tapped or followed it is pulled onto the beat and onto the
// bar (four beats), so a move that falls on a whole number falls on the beat.

export const COUNT = 9;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const MULT = [0.5, 1, 2];

export function createSim() {
  let s;
  function restart() { s = { t: 0, phase: 0, sel: -1, cam: 4, camVel: 0, picked: -10, orbit: 0, zoom: 0, styles: new Array(COUNT).fill(-1), styleKnob: null, dance: 0, danceVel: 0, bpm: 120 }; }
  restart();

  function step(dt, input, params = {}) {
    s.t += dt;
    // the knob, cut in nine, with a little hysteresis so a knob on a border does not flicker
    const a = clamp(params.genA ?? 0.5, 0, 1) * COUNT;
    if (s.sel < 0) { s.sel = clamp(Math.floor(a), 0, COUNT - 1); s.cam = s.sel; }
    else if (a < s.sel - 0.08 || a > s.sel + 1.08) { s.sel = clamp(Math.floor(a), 0, COUNT - 1); s.picked = s.t; }
    // the style knob: a change of it restyles the one in focus
    const style = Math.round(params.g_style ?? 0);
    if (s.styleKnob !== null && style !== s.styleKnob) s.styles[s.sel] = clamp(style, 0, COUNT) - 1;
    s.styleKnob = style;
    // the camera: a spring a little under critical damping, so it overshoots and settles
    const k = 38, c = 8;
    s.camVel += (k * (s.sel - s.cam) - c * s.camVel) * dt;
    s.cam += s.camVel * dt;
    // the beat: run at the tempo, and with a beat to go by, slide onto it (and onto the bar) a little every step
    const tempo = input.tempo || {}, mult = MULT[clamp(Math.floor((input.throttle ?? 0.5) * 3), 0, 2)];
    s.bpm = clamp(tempo.bpm || 120, 20, 300);
    s.phase += dt * (s.bpm / 60) * mult;
    if (tempo.beat != null && Number.isFinite(tempo.beat)) {
      const want = tempo.beat * mult, err = ((((want - s.phase) % 4) + 6) % 4) - 2;          // -2..2 beats
      s.phase += err * Math.min(1, dt * 3);
    }
    // the dance: toward the knob at most 0.7 a second, eased at the ends
    const target = clamp(params.g_dance ?? 0, 0, 1), d0 = s.dance;
    const gap = target - s.dance, sp = 0.7 * Math.min(1, Math.abs(gap) * 6 + 0.15);
    s.dance = Math.abs(gap) <= sp * dt ? target : s.dance + Math.sign(gap) * sp * dt;
    s.danceVel = dt > 0 ? (s.dance - d0) / dt : 0;
    s.orbit = clamp(s.orbit + (input.jog || 0) * 0.025, -1.4, 1.4) * Math.exp(-dt * 0.6);
    s.zoom += (clamp(input.stickY || 0, -1, 1) - s.zoom) * (1 - Math.exp(-dt * 4));
  }
  const state = () => ({ t: s.t, phase: s.phase, sel: s.sel, cam: s.cam, camVel: s.camVel, picked: s.picked, orbit: s.orbit, zoom: s.zoom, styles: s.styles, dance: s.dance, danceVel: s.danceVel, bpm: s.bpm });
  return { step, state, restart };
}
