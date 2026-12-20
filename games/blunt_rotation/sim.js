// Blunt rotation, the game: nine friends slumped on three old couches in a basement, a joint going
// round them. Run in the controller (games.js); no three.js here, only numbers.
//
// The joint goes from seat to seat round the U of couches (view.js has where they are), one turn
// each: it comes in, goes up to the mouth, a long hit, held, breathed out (or coughed out), then
// handed on to the next. state.holder has it, state.u is how far through the turn (0..1), state.next
// is who gets it. Every eighteenth turn (twice round) a fresh one is lit.
//
//   genA (turn)           how long a turn is: 4, 8 or 16 beats
//   genB (stoned)         how slumped and slow they are, how big the clouds, how often they cough
//   g_dir (reverse)       the other way round; it changes at the next hand-over
//   stickY (pitch fader)  the camera in (+, towards you) and out
//   throttle (bass knob)  half time, the tempo, double time (in three steps, so it stays on the beat)
//   jog                   the camera round the room; it drifts back when let go
//
// Everything moves to the music: state.phase counts beats (of the time the bass knob picks), pulled
// onto the beat and the bar once a tempo is tapped or followed, as in choose_character; a turn
// starts on a bar line when the turn's length is a whole number of bars.
// state.haze is the smoke hanging in the room: up with every breath out, slowly clearing.

export const COUNT = 9;
export const FRESH = 18;          // turns from one joint to the next
const TURN_BEATS = [4, 8, 16];
const MULT = [0.5, 1, 2];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// The stages of a turn, as shares of it (view.js poses them; the sim only needs the breaths).
export const STAGE = { light: 0.12, swap: 0.2, up: 0.26, hit: 0.48, down: 0.56, exhale: 0.76, reach: 0.88, hand: 0.94 };

export function createSim() {
  let s;
  function restart() { s = { t: 0, phase: 0, bpm: 120, holder: 0, next: 1, u: 0, turnNo: 0, haze: 0, orbit: 0, zoom: 0, beats: 8 }; }
  restart();

  function step(dt, input, params = {}) {
    s.t += dt;
    const tempo = input.tempo || {}, mult = MULT[clamp(Math.floor((input.throttle ?? 0.5) * 3), 0, 2)];
    s.bpm = clamp(tempo.bpm || 120, 20, 300);
    let dp = dt * (s.bpm / 60) * mult;
    if (tempo.beat != null && Number.isFinite(tempo.beat)) {
      const want = tempo.beat * mult, err = ((((want - (s.phase + dp)) % 4) + 6) % 4) - 2;          // -2..2 beats
      dp += err * Math.min(1, dt * 3);
    }
    s.phase += dp;
    // the turn: on with the beats, and gently onto the bar (the turn's start on a multiple of its length)
    s.beats = TURN_BEATS[clamp(Math.floor((params.genA ?? 0.5) * 3), 0, 2)];
    let du = Math.max(0, dp) / s.beats;
    const off = s.phase / s.beats - (s.turnNo + s.u + du), err = off - Math.round(off);          // -0.5..0.5 of a turn
    if (Math.abs(err) < 0.2) du += err * Math.min(1, dt * 0.5);
    const dir = params.g_dir ? -1 : 1;
    if (s.u < STAGE.exhale) s.next = (s.holder + dir + COUNT) % COUNT;          // who gets it, settled once they reach for it
    const wasExhaling = s.u >= STAGE.down && s.u < STAGE.exhale;
    s.u += Math.max(0, du);
    while (s.u >= 1) {
      s.u -= 1; s.turnNo++;
      s.holder = s.next; s.next = (s.holder + dir + COUNT) % COUNT;
    }
    // the haze: breathed out a little every step of the exhale, more the more stoned; clears in a minute or so
    const stoned = clamp(params.genB ?? 0.5, 0, 1);
    if (wasExhaling) s.haze += dt * (0.03 + 0.06 * stoned);          // a longer turn, a longer breath, as often fewer: it settles at about 0.7
    s.haze = clamp(s.haze * Math.exp(-dt / 60), 0, 1);
    s.orbit = clamp(s.orbit + (input.jog || 0) * 0.025, -1.5, 1.5) * Math.exp(-dt * 0.4);
    s.zoom += (clamp(input.stickY || 0, -1, 1) - s.zoom) * (1 - Math.exp(-dt * 4));
  }
  const state = () => ({ t: s.t, phase: s.phase, bpm: s.bpm, holder: s.holder, next: s.next, u: s.u, turnNo: s.turnNo, haze: s.haze, orbit: s.orbit, zoom: s.zoom, beats: s.beats });
  return { step, state, restart };
}
