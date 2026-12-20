// Games: generators that are a little game in a three.js scene, made of meshes (skinned ones too)
// and drawn in the look of the first PlayStation (ps1.js). Each lives in a folder of its own,
// games/<id>/, with its assets beside two modules:
//
//   sim.js   the game itself, run in the controller, where the MIDI arrives, and
//            never importing three:
//              export function createSim(params) -> { step(dt, input, params), state(), restart() }
//            input: { stickX, stickY, throttle, jog, tempo }: the deck's mid knob and pitch fader (-1..1,
//            0 centred; the pitch fader's + end, towards you, is +), its bass knob (0..1), the
//            jog wheel's ticks since the last step, and the music's tempo, { bpm, beat }: beat the
//            beats since the tempo's beat (a float), null while no tempo is tapped or followed. params: the deck's (genA, genB, genC, g_<key>).
//            state() is a small plain object, sent to the player and the preview 60 times a second.
//   view.js  how the state looks, on every stage that shows the deck (the player and the preview):
//              export async function createView({ THREE, scene, camera, renderer, load, ps1, base })
//                -> { update(state, dt, params), dispose?() }
//            load(file) reads a glTF (.glb) from the game's folder, its materials made PS1 ones;
//            ps1.material(...) and ps1.texture(...) make the rest. Everything that must agree on
//            both stages (positions, animation times) comes from the state: dt is for decoration only,
//            0 while paused. state is null until the controller's first message.
//            The canvas has alpha: a game with `alpha` (the key of one of its `extra` sliders) below 1
//            is laid over the other deck, which shows wherever the game drew nothing opaque.
//
// The deck's generator row has the game's own sliders (`params`, `extra` as in generators.js), then
// hud (the opacity of the game's lettering, game-hud.js, apart from any environment slider) and
// the look's: lines, wobble, texture warp, dither.
// A game's library card is a picture file, catalog/game-<id>.jpg (320 x 180, made by
// tools/game_cards.py), so the library never starts a scene to show it.

export const GAMES = [
  {
    id: 'demo', title: 'Gem walk', sub: 'a little PS1-style game: a walker collecting gems on a meadow; the mid knob steers, the pitch fader walks, the jog turns the camera',
    params: ['walk speed', 'camera height', 'colour'],
  },
  {
    id: 'choose_character', title: 'Choose your character', sub: 'the intro of a PS1 game: nine characters in a ring, each with a weird idle; the first slider picks one and the camera swings to it, the pitch fader zooms, the bass knob is half, normal or double time, the jog turns the camera; they move to the tempo',
    params: ['character', 'weirdness', 'colour'],
    extra: [
      // the style of the one in focus: own is its default; each keeps the one it was given
      { key: 'style', label: 'style', type: 'long', values: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], labels: ['own', 'owl', 'chicken', 'ghost', 'windmill', 'disco', 'noodle', 'glitch', 'balloon', 'spring'], default: 0 },
      { key: 'face', label: 'face', type: 'float', min: 0, max: 1, default: 0 },          // the camera from the whole body in until the nose fills the screen
      { key: 'angle', label: 'angle', type: 'float', min: -180, max: 180, default: 0 },          // the characters turned on their pedestals, a turntable
      { key: 'env', label: 'environment', type: 'float', min: 0, max: 1, default: 1 },          // everything but the characters faded out to see-through
      { key: 'dance', label: 'dance', type: 'float', min: 0, max: 1, default: 0 },          // all of them off their pedestals, side by side, dancing the same dance
    ],
    alpha: 'env',          // below 1 the game is laid over the other deck (generators.js, gl.js)
  },
  {
    id: 'skate', title: 'Downhill', sub: 'a skater rolling down an endless bending road, leaning into the turns; it steers itself, or in manual the mid knob is the lean; the pitch fader tucks or drags, the jog turns the camera; it ollies and kickflips on the bar by itself, or when their switches are flipped; eleven camera views and an auto that cuts between them; the sky is see-through over the other deck; the snow slider turns it into a snowboard on a snowed-in road',
    params: ['speed', 'carve', 'camera'],
    extra: [
      { key: 'manual', label: 'manual', type: 'bool', default: false },          // off: it steers itself; on: the mid knob leans it
      { key: 'snow', label: 'snow', type: 'float', min: 0, max: 1, default: 0 },          // from a skate on a spring road to a snowboard on a snowed-in one, snow falling
      { key: 'ollie', label: 'ollie!', type: 'bool', default: false },          // each flip, either way, pops an ollie
      { key: 'ollies', label: 'ollies', type: 'float', min: 0, max: 1, default: 0.3 },          // ollies by themselves, on the bar: the chance of one each bar
      { key: 'kickflip', label: 'kickflip!', type: 'bool', default: false },          // each flip, either way, pops a kickflip
      { key: 'kickflips', label: 'kickflips', type: 'float', min: 0, max: 1, default: 0.4 },          // of the ollies it does by itself, the share that are kickflips
      // where the camera is (view.js); auto cuts between them every four bars
      { key: 'view', label: 'view', type: 'long', values: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], labels: ['chase', 'filmer', 'lead', 'side', 'board', 'face', 'first person', 'trackside', 'aerial', 'drone', 'orbit', 'auto'], default: 0 },
      { key: 'angle', label: 'angle', type: 'float', min: -180, max: 180, default: 0 },          // the camera round what it looks at: 0 behind, 180 in front (first person: where it looks)
      { key: 'sky', label: 'sky', type: 'float', min: 0, max: 1, default: 0 },          // 0: see-through, the other deck behind; 1: the grey sky and its haze
    ],
    alpha: 'sky',          // below 1 the game is laid over the other deck (generators.js, gl.js)
  },
  {
    id: 'blunt_rotation', title: 'Blunt rotation', sub: 'the nine from Choose your character slumped on three couches in a graffitied basement, a joint going round them: puff, hold, breathe out (or cough), pass; the pitch fader zooms, the bass knob is half, normal or double time, the jog turns the camera; it moves to the tempo',
    params: ['turn', 'stoned', 'colour'],
    extra: [
      { key: 'env', label: 'environment', type: 'float', min: 0, max: 1, default: 1 },          // everything but the characters, the joint and the smoke faded out to see-through
      { key: 'hotbox', label: 'hotbox', type: 'float', min: 0, max: 1, default: 0.5 },          // how much of the smoke hangs in the room as haze
      { key: 'follow', label: 'follow', type: 'float', min: 0, max: 1, default: 0 },          // the camera from the wide shot onto the one holding it
      { key: 'dir', label: 'reverse', type: 'bool', default: false },          // passed the other way round
    ],
    alpha: 'env',          // below 1 the game is laid over the other deck (generators.js, gl.js)
  },
];

// the lettering's opacity, under every game's own settings (0 none, 1 full; each game's view reads g_hud)
export const HUD_EXTRA = [
  { key: 'hud', label: 'hud', type: 'float', min: 0, max: 1, default: 1 },
];

// the look, under that
export const PS1_EXTRA = [
  { key: 'pLines', label: 'lines', type: 'long', values: [180, 240, 360, 480, 720], labels: ['180', '240', '360', '480', '720'], default: 240 },
  { key: 'pSnap', label: 'wobble', type: 'float', min: 0, max: 4, default: 1 },
  { key: 'pAffine', label: 'texture warp', type: 'float', min: 0, max: 1, default: 1 },
  { key: 'pDither', label: 'dither', type: 'bool', default: true },
];

export const GAME_BY_ID = Object.fromEntries(GAMES.map((g) => [g.id, g]));
export const gameThumb = (id) => `catalog/game-${id}.jpg`;
export const gameUrl = (id, file) => new URL(`../games/${id}/${file}`, import.meta.url).href;
