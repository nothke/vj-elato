# VJ Elato

A two-tab browser VJ tool. One tab is the **player** (goes on the projector), the other is the **controller**. They talk over `BroadcastChannel`, so there is no server and nothing to install. It runs from GitHub Pages or any static folder served over http.

## Sources

- **Local clips** from a folder you pick (a USB stick, say). Chrome and Edge remember the folder between sessions.
- **Destockd** – 39,001 public domain shots cut from 648 FedFlix films, played straight from destockd.com. The 12 curated collections (658 clips, 8.9 GB) are the natural "greatest hits" to keep on a stick; the tool matches local copies to catalog entries automatically.
- **Spelunkr** – the 34 channels of spelunkr.tv, 5,222 archive.org items with in/out points, streamed from archive.org.
- **Moving Image Archive** – movingimagearchive.com, public domain films cut by the shot (640x480), 24 curated collections (film grain, countdowns, glowing lines, objects on black, cursors, cats, technology ...) plus every shot in their listing, streamed from their Cloudflare bucket. With the local server their **describe a shot** search is available: it matches words against the picture, not the title.
- **Public Footage** – [publicfootagearchive.com](https://publicfootagearchive.com), US government film of the 1930s to 70s cut by the shot, public domain. With the local server a Public Footage tab lists the shots the site shows for each of its films, by collection, narrowed as you type; Enter sends what you describe ("smokestacks", "radar screen") to the site's own search, which looks through all of its shots by what is in the picture. Nothing of it is stored with the tool; a clip plays through the proxy and can be cached or kept like any other.
- **Any URL** of a video file.
- **Generators** – pictures drawn by a shader instead of played from a clip: plasma, tunnel, starfield, grid, colour bars, nebula, fractal grid, liquid light (oil and ink drifting, as in a liquid light show), light rail (a ride along a rail of light through the dark, with hoops and streaks), toothed rings (op art: black and white rings with torn edges pulling into the middle), wireframe gecko (a gecko of wires and nodes walking while the camera circles it, from the author's own gecko-wireframe project), LED sign (rows of LED pixels on a shop front, one colour after another spreading along them), interference, rug (strips of triangle tiles on a speckled ground, after a hotel carpet), ridgelines, rosette, houndstooth, keffiyeh (the Palestinian scarf: fishnet, olive leaves and bold lines), seat fabric (the moquette of bus and tram seats), bouncing logo, text and flight (a plane over hills, lakes and airfields). They load onto a deck from their own tab like a clip, need no network or stick, and take every deck and master effect.
  **MilkDrop**, the Winamp music visualiser, is a generator too: it is drawn by Butterchurn, its WebGL version (MIT, `vendor/butterchurn/`), with a pack of 29 presets. Each preset has a card of its own in the Generators tab, with a still drawn ahead of time (`tests/milk_thumbs.py`); the tab's filter narrows it to built in, MilkDrop or ISF. A preset's card loaded onto a deck that already shows MilkDrop only changes the preset, which blends over. On the deck its settings are the seconds one preset blends into the next and "change every" (seconds; a random other preset when the time is up, 0 to stay); the presets themselves are picked from their cards, and the deck's title names the one that is on. It moves to the music once Listen is on, since the controller sends the player what it hears. The library is fetched only when MilkDrop is first loaded. It is drawn on the player only: each instance takes about 100 MB of memory, so the controller's preview shows the preset's still picture in its place, and a deck that loads something else lets its instance go. Some presets are heavy on a slow laptop; picking another is the remedy.
  Ten more come from the ISF shader collection (MIT, `isf/`): Truchet tiles, cells, simplex noise, spiral, sine warp, random lines, star, random checks, bricks and warped grid. Most are still pictures as written; here each has a **motion** slider at the head of its settings that moves some of them by the clock (a rotation, a shift, a speed), on by default, with 0 giving the still picture. The shader files themselves are unchanged. `tools/import_isf.py` adds further ISF generators. A generator's settings are rows at the top of its deck's list. Our own have three sliders and, most of them, one or two more (a ground or cloth colour, rings, star size...). One made from an ISF shader shows every setting the shader has, the most telling first (measured: `tests/isf_order.py`): a slider for a number, a two-position slider for a switch, a dropdown for a choice, a colour well, two sliders for a point. The knobs reach them like any other row: on a colour the knob turns the hue (a click opens the full picker), on a switch a press of SELECT flips it.
  **Games** are generators too: a little game in a three.js scene (MIT, `vendor/three/`), made of meshes, skinned ones included, and drawn in the look of the first PlayStation. Three ship: a demo, **Gem walk**, **Choose your character** and **Downhill**. See **Games** under Use.

## Use

1. Open `player.html`, move it to the projector screen, click anywhere in it for fullscreen (Esc or F leaves it).
   If you use cameras, allow them here first: the start panel says whether this window may use them and has an
   "allow cameras" button (in Firefox tick "Remember this decision", or a camera plugged in later asks again). Full
   screen hides the browser's question; a deck waiting for it says so in the controller and takes the camera as soon
   as it is allowed. Press H in the player to see the panel again.
   Keep one player window open: a second one draws the whole show again and costs frame rate. The controller says
   "2 players open" when it sees more than one, and its decks then follow the one in full screen.
2. Open `controller.html` in another tab of the same browser.
3. Browse, click a clip to load it into deck A or B, mix with the crossfader, blend modes and filters.

## Effects

Local clips are composited in WebGL2: per deck crop (Destockd clips carry a 4:3 picture inside a 16:9 frame; the **4:3 bars** button trims it so cover and zoom work on the real picture), zoom, rotate, mirror, kaleidoscope, pixelate, RGB shift, posterize, threshold, blur, a palette map (duotone, thermal, cyanotype, phosphor; hue turns the colours), edges (outline, over the picture, neon), halftone, dither, LED wall and ASCII (these four screen grids layer), fisheye, ripple, spiral, warp, radial blur (zoom or spin), pixel stretch, a stretchy grid, a band glitch, interference, riso inks, grain, lumalines, brightness-modulated scan lines and a photocopy print (black and white, sharpened, speckled mid-tones, warm ink on cream paper), glow and light rays (bright areas bleed light, or throw streaks of it from the middle of the picture), glass (the picture's brightness taken as relief and refracted through it), relief (embossed like pressed metal: each scanline loses its slow brightness and the rest is overdriven over grey), a colour cast, plus the colour controls, and on the master a feedback trail (decay, zoom, rotate, hue drift, luma key, vanishing point, tilt, blur), an old video camera's light smear, a VHS tape, a TV set, a CRT tube and a strobe. The internal render size is adjustable (50/75/100 % of the window) for weaker GPUs.

**Pictures.** A link to a picture (PNG, JPEG, GIF, WebP, AVIF, SVG, BMP) typed into the URL tab loads onto a deck as a still: a clip of one frame. It takes every look, the crossfader, the blend modes and the master chain, so a logo or a texture is mixed like any clip (deck B's blend mode lays it over deck A). An animated picture (GIF, animated WebP, APNG, AVIF) plays as a looping clip at its own frame timing: the speed slider and pause work on it, scrubbing does not. In a browser without ImageDecoder (Safari) it shows its first frame. Pictures need WebGL, which must be allowed to read them: through the local server any picture works, on the web version only one whose site permits it.

**Generators.** A deck holding a generator shows a row of its own: three sliders named after what they do in that generator (scale, warp and colour for the plasma, say), and a text box for the text generator. The deck's speed slider sets the pace, pause freezes the picture and restart begins it again; there is nothing to scrub. "reset fx" leaves these alone. They are written in `js/generators.js`, one short shader function each.

**Flight.** The flight generator, shown as **We have Beoavia at home** (its id is `flight`; written by Ivan Notaros), is a plane over endless hills, lakes and airfields, drawn by ray marching a height field in its shader. It is a generator like any other: left alone the plane flies itself and climbs over the hills in front of it, and what flies it are the first rows of its settings on the deck, **pitch** (in the middle: level, and it clears the hills by itself), **bank** and **throttle**. The mouse moves them, the effect knobs do (with the cursor on pitch the two knobs are pitch and bank), a right-click lets one follow the sound or the tempo, and scenes hold them; the deck's own controls keep their jobs. With **take control** on (a switch under **realistic**), the deck's pitch fader flies the pitch instead of setting the deck's speed (towards you climbs, the middle is level) and its jog wheel rolls the plane round instead of seeking; the other controls keep their jobs, and when it is switched off the fader picks up the speed again without a jump. After those come the hills (**height**, **frequency**, **roughness**, **water**), **haze** and **sun**, **resolution** (the share of the output size it is drawn at, a quarter to begin with; it is drawn smaller still, by itself, while the frame rate is under 20), the **hud** (0 off, 0.5 its colour, 1 white) and the two colours. Each stage flies the plane from those settings (`js/flight.js`); the player's is the one that counts, and the controller's preview is put where it is a few times a second. Its shader is heavy: it is compiled in the background when the page opens (the deck stays dark until it is ready if it is asked for sooner), and its library card is a picture file (`catalog/gen-flight.jpg`, made by `python tests/e2e.py --scenario flightcard`) so that the library never compiles it. Measured on an Intel HD 520 in headless Chrome at 1280 x 720: 30 frames a second at a quarter and at half size, 18 high over the hills and 10 low among them at full size. **Realistic** (a switch among its settings) flies it like a real plane instead: it has a velocity of its own, apart from where its nose points, moved by lift, drag, thrust and gravity; the nose swings into the airflow like a weathervane. Pitch is then the elevator: it sets the angle of attack (centre: trimmed for about 50), and pulled too far the wing stalls, the lift goes and the nose drops. Bank is the ailerons, a roll rate: the bank stays where it is left. Nothing levels it or climbs for you; a bank turns it and lets the nose drop unless you pull, slow down and it sinks, and upside down it falls. **Airfields.** In the middle of every 3000 × 3000 square of the hills there is an airfield: a pale concrete runway 900 long along the world's z axis, on levelled ground at the height of the hills there (never below the water), with an approach corridor at each end where the hills are cut down below a shallow slope. In realistic mode the plane can land: touch down on land (not water) that is not steeper than about 20°, sinking slower than 4.5 a second, wings within about 17° of level and the nose neither down nor more than about 23° up. A runway is the easy place for it, but a gentle meadow works too. On the ground the bank setting steers the nosewheel, the throttle shut is the brakes, and with the throttle open and the stick pulled it takes off again (lift-off at about 33). A crash in realistic mode restarts the plane on the approach to the nearest runway, 900 short of it, from whichever end has the lower hills on the way in. **HUD.** A fighter-style head-up display, all green lines (`js/hud.js`), is drawn into the flight's picture, so the deck's looks bend it with the hills; two sliders under controls set its look: **hud** is its light, like the brightness knob of a real one (0 off, faint and see-through towards 0.5, full colour at 0.5, washing out to white at 1; it can follow the sound like other sliders), and **hud hue** its colour (0.37, the default, is the green of a real HUD). It shows the speed (left) and the altitude (right), each in a box over a scrolling tape, with the vertical speed and, near the ground, the radar altitude (R) under the altitude; a pitch ladder every 5° (numbered every 10°, dashed below the horizon) with the horizon line; the boresight (the nose) and the flight path marker (where the plane is really going); a heading tape across the top (yaw) with a triangle at the track, a bank scale along the bottom (roll) and a pitch scale beside the ladder, each with a triangle that moves along it; in the lower left three small sliders for where the pitch setting (P), the bank setting (R) and the throttle (T) sit; in realistic mode the angle of attack (AOA) and a flashing STALL. The ladder and the markers are projected with the shader's own camera, so they sit on the drawn horizon. However low the flight's resolution, the HUD is drawn at the render size: the picture is first scaled up into a full-size target and the lines go on that. If it still hits the ground, the screen flashes white and the plane starts again above the crash. Its first three sliders change only the look: haze, the height of the sun (low for dusk) and colour. The next four shape the hills: height, frequency (how narrow and close together they are), roughness (how much fine bumpiness lies on them) and water (its level, none at the bottom of the slider); the middle of each is the landscape as first made. Those four sliders become numbers in one place, `hillShape` in `flight.js`, which serves the controller's plane and the shader alike, so the plane never meets a hill that is not drawn. Hills raised around the plane lift it clear, and for two seconds the ground pushes it up instead of wrecking it. The last slider, resolution, sets the share of the output size it is drawn at before it is scaled up. It starts at 0.25, a sixteenth of the pixels, so that old graphics hardware keeps up; raise it on a card that can take it. The deck's looks and the master still work at full size. The hills are the same function in the shader and in `flight.js`, built on an integer hash so that both compute the same heights. Pause stops the plane. The plane is flown by a timer in the controller, which the browser slows down when that tab is hidden.

**Games.** A game generator (the Generators tab's **Games** filter) is a little game played on a deck: a three.js scene drawn in the look of the first PlayStation, which every deck look, the crossfader and the master then work on like any other picture. The game runs in the controller, where the MIDI arrives: sixty times a second its state is sent to the player and handed to the preview, and both draw it, so they show the same thing. While a game is on a deck, that deck's pitch fader, mid knob, bass knob and jog wheel play it, found by their jobs (so any device file will do), and the rest keep their jobs. When the game leaves the deck, they pick their values up again without a jump. Pause holds the game, restart starts it over and the deck's speed sets its pace. The demo, **Gem walk**, is a walker on a meadow picking up gems. The mid knob steers, the pitch fader walks (towards you, the + end: forward), the bass knob is the pace from a stroll to a run, and the jog turns the camera round the walker. Left alone it goes for the nearest gem by itself. Its sliders set the walk speed, the camera height and the colour of the sky. **Choose your character** is the intro screen of a PS1 game: nine characters (`games/choose_character/*.glb`, all on the same Rigify rig) on pedestals in a ring, the camera in its middle swinging from one to the next on a spring, with the name, a style and three made-up stats on the screen. Its first slider, **character**, picks one (cut in nine, so a knob on it steps through them); the one picked hops and spins. Each has an idle of its own, made in `view.js` by turning the rig's bones (an owl's head, a chicken, a floating ghost, windmill arms, disco, a noodle spine, a glitching tape, a balloon, a spring); **weirdness** sets how far they go and **colour** the light. Under them, **style** gives the one in focus another's idle (own, the first step, gives it its own back); each keeps the style it was given when the camera moves on, and a character changes only when the knob is turned while it is in focus. **face** takes the camera from the whole body in until the nose fills the picture, following it as the head moves (the nose is found in each model: the head's vertex furthest forward on the middle of the face). **angle** turns them all on their pedestals, a turntable. **environment** fades everything but the characters, the stage, the sky and the lettering, out to see-through. Below 1 the game is laid over the other deck, which shows round the characters: the other deck stays at its own opacity underneath whatever the crossfader says, and the crossfader fades the game in and out over it (the other comes up between 1 and 0.9 on the slider, so nothing jumps). The deck's looks work on the game before that, so a look that changes the shape of the picture moves its see-through parts with it. **dance** takes them all off their pedestals into a line across the stage, side by side, the one in focus a step ahead, all dancing the same four-bar routine (raise the roof, a wave down the line, a step side to side and a turn together), and the camera goes over to a wide shot from the front; a quick turn makes them hop over, and between 0 and 1 they stand part of the way. Everything moves to the tempo: the idles and the dance are timed in beats, run at the BPM and, once a tempo is tapped or followed, sit on its beat and bar; the screen shows the BPM. The pitch fader zooms the camera in and out, the bass knob is half time, the tempo or double time (three steps, so it stays on the beat) and the jog turns the camera round the one in focus. **Downhill** is a skater (fafs, from `games/choose_character/`, on `games/skate/skate.glb`) rolling down an endless road that falls gently and bends left and right: `road.glb`, a piece 11 m long, laid end to end in a pool of 26 that are taken from behind the skater and laid again ahead, each bent to the curve where it now lies, with grass rolling away into hills beyond its verges and trees (`trees.glb`) and the odd drum (`drum.glb`) about. The skater stands side on, regular (left foot forward), knees bent, looking down the road with the arms out for balance, the pose made in `view.js` by turning the rig's bones; it turns by leaning, rider and board together, toe side into a right turn and heel side into a left, by the lean that balances the turn at its speed, and the knees, the hips and the arms answer the lean and how fast it changes. It steers itself: down the right lane, carving S turns across it and leaning into every bend before it comes. Its **manual** switch hands the lean to the mid knob (to the right, a right turn); the curbs stop it. The first slider is the speed, the second how wide it carves by itself, the third the camera from close behind to high and far; the pitch fader tucks (faster) or stands up (slower), the bass knob is how quickly it carves, and the jog turns the camera round the skater, which comes back behind after a few seconds. Under every game's own sliders are those of the look. **Lines**: how many lines high the picture is drawn (240 as on the console), then scaled up without smoothing. **Wobble**: how far each corner snaps to the pixel grid, in pixels (0 off), the shaking of polygons as the camera moves. **Texture warp**: textures mapped without perspective correction, the bending on big triangles near the camera (0 correct, 1 as on the console). **Dither**: colour cut to 15 bits through a 4×4 pattern. three.js is fetched only when a game is first loaded, and each game on a deck holds a WebGL context of its own on each page, let go when the deck loads something else.
  *Making a game.* A game is a folder `games/<id>/` with two modules and its assets, listed in `js/games.js` (id, title, its sliders as `params` and further settings as `extra`, as in `generators.js`). `sim.js` is the game: `createSim(params)` returns `{ step(dt, input, params), state(), restart() }`. It runs in the controller and must not import three. `input` is `{ stickX, stickY, throttle, jog, tempo }`: mid knob and pitch fader (-1..1, 0 centred), bass knob (0..1), the jog's ticks since the last step and the music's tempo, `{ bpm, beat }` (`beat`: beats since the tempo's beat, null while none is tapped or followed). `state()` is a small plain object. `view.js` draws it: `createView({ THREE, scene, camera, renderer, load, ps1, base })` returns `{ update(state, dt, params), dispose() }`. Everything both pages must agree on, positions and animation times among it, comes from the state; `dt` is only for decoration and is 0 while paused, and the state is null until the first one arrives. A game's canvas has alpha: one that lists the key of one of its sliders as `alpha` in `games.js` is laid over the other deck while that slider is below 1, and shows it wherever it draws nothing opaque. `load('walker.glb')` reads a glTF from the game's folder with its materials made PS1 ones (texture, colour, vertex colours and transparency kept, the texture sampled nearest): skinned meshes and their animations come as three's `SkinnedMesh` and `AnimationClip`s, played with an `AnimationMixer` set to the state's times. `ps1.material({...})` makes one for meshes built in code (Lambert options, or `basic: true` for an unlit one) and `ps1.texture(t)` a nearest-sampled texture. The look is in `js/ps1.js`: three's own materials patched as they compile, so skinning, lights and fog keep working. The demo (`games/demo/`) builds everything in code, its walker a skinned mesh of seven bones with a walk and an idle clip, and is the template to start from.

**Cameras.** The Cameras tab lists every camera the browser can see: a built-in or USB webcam, a video camera through an HDMI capture stick, or a phone running a webcam app (DroidCam, Iriun, Camo, Windows 11's phone link). The first visit asks for camera access; allow it for good, since the player tab opens the camera too and should not have to ask on the big screen. A camera loads onto a deck like a clip and takes every effect; both decks can show the same camera or one each. Pause freezes the frame, and there is nothing to scrub or speed up. A camera that is unplugged shows "camera disconnected" on its deck.

Streamed clips cannot be read by WebGL on the web version: neither Destockd's CDN nor archive.org's storage nodes send CORS headers on video, so a streamed deck is drawn as a plain `<video>` layer with CSS filters (hue, saturation, contrast, brightness, invert, blur, zoom, rotate, crop, blend mode, strobe). The controls that only the shader can do are greyed out on such a deck. Run from the stick, the local proxy lifts this. The controller shows `webgl` or `css only` next to each deck.

**Feedback.** Besides decay, zoom, rotate and hue drift: **fb key** is a luma key, where the picture is darker than the level the trail covers it, so a bright subject stays solid in front of a tunnel of its own copies; **fb x** / **fb y** move the vanishing point the trail zooms and turns around; **fb tilt** turns the loop's camera so one side recedes; **fb blur** softens the trail a little more on every pass.

**Camera, VHS and CRT.** **cam smear** is what an early CCD video camera does with strong lights: each draws a faint line from the top of the picture to the bottom, and bright colours clip towards white (written from measurements of 1990s night footage). **vhs** is a worn tape, drawn rather than simulated: smeared and late colour, a soft picture, tape noise, line jitter, dropouts and the head-switching lines hooked sideways at the bottom; **vhs track** adds a band of mistracking noise that drifts up the picture; **vhs detail** is the camera's sharpening, a bright rim beside every dark edge, and works without the tape too. **crt** puts the output on a picture tube (240 scanlines, phosphor stripes, vignette) and **crt curve** bulges the glass. **tube** picks the kind of screen: stripes (a fine grille), slot mask, dot mask, or a one-colour green, amber or white tube; **crt fringe** is convergence error, the red and blue beams landing apart towards the edges. The tube is drawn at the window's own pixels, so it stays sharp at any render size; in the controller's small preview the scanlines fade out. The order is feedback, tape, TV set, tube. Three more faults sit beside the tape and work with or without it: **vhs colour loss** (lines of the picture, a few at a time, come out grey), **vhs wave** (the lines sway sideways, so upright edges wobble) and **vhs ringing** (faint echoes to the right of sharp edges).

**TV set.** The master's `tv` sliders play the mixed picture through a simulated television: its sync circuits are run scan line by scan line, so the faults come out the way a real set produces them instead of being drawn. **signal** brings snow, then lost colour, then broken sync; **v-hold** shifts the picture and then rolls it; **h-hold** slides it sideways and then tears it into diagonal bands; **ghost** and **delay** add a late reflection; **hum** sends bars up the picture and bends it; **bright** lifts the black level so the blanking bar and sync pulses show while it rolls or tears. With every slider at rest the pass is skipped. The set sits after the feedback loop, runs at 240 lines whatever the render size, and the player and the controller preview each run their own, so a roll is not in step between the two. It is a port of the Glitch stage of [NTSCRT](https://github.com/finnmckenty/NTSCRT) by Finn McKenty (MIT; notice in `js/tv.js`), whose design follows Trevor Blackwell's analogtv; NTSCRT's VCR, NTSC and CRT stages are not included.

**Safe loading.** A new clip loads into a hidden standby element while the current one keeps playing, and the two swap only once the new one can play. A source that fails or does not answer within 45 s (15 s for a local file) leaves the picture untouched, the controller falls back to the previous clip and shows the reason. The same applies to the controller's previews. **Offline**, the catalog tabs list only what the stick holds, the YouTube tab says so, and the header shows it. A clip whose stream dies while it is on screen keeps its last frame and is asked for again from where it stood, after 1, 2 and 4 seconds and then every 5, until it plays or something else is loaded on the deck. The local server picks a broken download or stream up where the connection dropped.

**Web version versus stick.** On GitHub Pages everything that the browser alone can do is there: local clips from a picked folder (Chrome and Edge), their thumbnails and collections, the full effect chain on local clips, streams from Destockd and archive.org as CSS layers. What needs the local server is what the browser forbids: effects on streams (CORS), YouTube (yt-dlp), the cache, link measurement, and a library without a folder picker.

Keys on the controller: `1`/`2` play-pause A/B, `←`/`→` crossfader, `B` blackout, `I` hide or show the top bar (hidden, only warnings and an active blackout stay in the bottom-left corner). On the player: `F` fullscreen, `H` hide the overlay, `B` blackout.

Six looks came from going through the ISF filter list and writing our own version of what was missing: **colour drift** (red and blue wander off the green), **wandering lens** (a lens drifting over the picture, magnifying or pinching), **crosshatch** (pen hatching, denser where it is darker), **shuffled tiles**, **dirty lens** (light blooming through smears, with a haze) and **displace** (the picture pushed about by its own brightness).

Three more came from a phone-edit style of reel: **card** (the whole picture as a card on black, smaller as the slider rises, swaying in depth; the other effects ride on it), **neon frame** (a glowing frame round the picture, its colour bleeding in from the edges and changing every two seconds; with the card it runs round the card) and **sparkles** (four-point stars twinkling over the picture).

Three effects at the end of each deck's list let **the other deck act on this one**: **other pushes** (this picture is
pushed about by the other's brightness and colour), **other cuts** (this picture shows only where the other is bright,
or, left of the middle, where it is dark) and **other tints** (this picture takes the other's colour and keeps its own
light and dark). The other deck is taken as it is drawn, with its own effects on, and it need not be visible itself: a
deck faded out with the crossfader still acts. A fourth, **mosh**, is a datamosh between the decks: this
picture stops being renewed and is carried along, block by block, by the other deck's movement, the old picture
performing the new clip's motion. Low on the slider it keeps renewing and only smears; at the top it is never renewed
and melts for as long as the slider stays there; when the other deck stands still, so does the melt. **Mosh blocks**
sets the size of the blocks. **Mosh by** chooses whose movement it is: the other deck's, or **this deck**'s own, which
is melt, the picture smearing along its own motion; melt needs no second deck and works beside a stream. **Mosh bloom**
stops the movement being measured anew, so the last one is applied over and over and the picture pours one way for as
long as it is on. (The movement is estimated from the other deck's last two pictures; a browser gives no
way to a video's real motion vectors.) Both decks have to be drawn by WebGL; with a streamed "css only" deck on
either side these three are greyed out.

At the foot of each deck's list, beside **reset fx**: **random fx** throws two to four of the deck's effects to strong
values and puts the rest at rest (never what could leave the deck black or off the screen: opacity, speed, brightness,
contrast, crop, zoom, the cross effects); press again for another throw. **Bypass** shows the deck without its effects
for as long as it is on and leaves the sliders alone, so the look is back when it goes off. The master effects have a
bypass of their own.

### Scenes

A row of twelve slots above the decks holds **scenes**: saved looks. A scene is the effects of both decks, the master
effects and what follows the sound, without the clips; it does not hold what belongs to the playing (opacity, speed,
loop, fit, crop, bypass, the crossfader, blackout, the tempo). A generator's own settings are stored too and come back
only onto a deck that shows the same generator.

- **Bring back:** click a filled slot, or Alt with a number key (1 to 9, 0 for the tenth). The look changes at once and
  whole: what the scene does not hold goes to rest. The slot stays lit until a slider is moved.
- **Store:** Shift-click a slot (or **store**, then a slot; Alt-Shift with a number). Storing over a filled slot asks
  nothing; **undo store** stays for a few seconds.
- **Name or clear:** right-click a filled slot.
- **A / B / master** beside the row choose what a scene changes when it is brought back.
- **export** and **import** carry all twelve as a file. With the local server they are also kept in the library folder
  (`vj-elato-scenes.json`), so the stick takes them to another laptop.

The autopilot uses your scenes when there are any: on the deck that has just come in it more often brings one back
(that deck's part only) than throws random effects.

### Autopilot

The **autopilot** button in the top bar lets the tool play by itself, for when nobody is at it. It starts and stops by
that button, its panel's **switch off**, or key **A**. A round goes: a new source is loaded on the deck that is faded
out, some of that deck's effects are put on while it is still unseen, the crossfader moves over to it, and the deck
left behind is put back to rest for its next turn. Sources are the clips of the library folder (disk or stick, the
cache and the kept clips among them), the generators, MilkDrop's presets included, and with a network also the
catalogs' streams (Destockd, Moving Image, and Spelunkr through the local server). Offline, or for five minutes after
two streams in a row that would not load, it keeps to what is stored; a source that fails to load is passed over for
another. Its row at the top of the mixer has two
sliders, **pace** (a change every 40 seconds down to every 10) and **effects** (none, up to four at strong values),
and a **master effects** switch.
How it goes from one deck to the other: a plain fade most of the time; with the effects slider up also a fade through
a blend mode (both pictures at full in the middle, laid over each other), a mosh (the picture going out is held and
carried off by the movement of the one coming in) or a cut. With a tempo tapped, typed or followed, the change starts
on a bar line and lasts sixteen, eight or four beats by the pace, and a cut falls on the beat.
It leaves the master effects alone unless **master effects** is ticked: then, at a change of source, it sometimes eases
in a little feedback, tape or tube and takes it off again at a later change, and puts back to rest whatever it put on
when it is switched off. It never uses the strobe, blackout or the render size. A press on a deck, the crossfader or the library, or
anything from the MIDI controller, takes over and switches it off; the tempo, the sound and its own row can be used
while it runs. It lives in the controller page, which has to stay open and in view.

### Fitting the output to the wall

A projector that stands off to one side throws a trapezoid, and a screen is not always the shape of the picture. The
**fit** button in the top bar opens a panel for that. Its pad shows the projector's whole picture (grey) and where
the output lands in it (orange): drag a corner, or nudge the last one with the arrow keys (Shift for bigger steps, Tab
for the next corner). **Grid on the output** shows a lining-up grid on the wall, and while it shows a corner can be
dragged on the output itself; the grid's circle should look round. **Trim edges** cuts the same share off every side,
**mask: ellipse** cuts the picture to an oval. The whole output is warped, streamed decks and blackout included; the
controller's preview stays square. The fit is kept across reloads, the button is outlined while one is set, and the
grid goes away when the panel is closed.

### Tempo

The master effects hold the music's tempo: tap the **tap** button (or key T) on the beat, four times or more, or type
the number; **half** and **double** correct a tempo tapped at the wrong multiple. One tap alone moves the beat without
changing the tempo, for when it has drifted off the music. The button blinks on the beat, stronger on every fourth.
**Stop**, which appears once there is a tempo, ends it until the next tap: nothing goes by the beat any more.
**Strobe on beat** ties the strobe to it: one blink every 4, 2 or 1 beats, or 2, 4 or 8 a beat, each starting on a
beat. It works on streamed decks too.

**Follow** lets the music steer the tempo (it needs Listen, below, and switches it on). While a steady beat is heard
the button is green: the tempo comes from the spacing of the beats and the place of the beat is pulled onto them. When
the beat is lost (a breakdown, a quiet passage) the button turns amber and the tempo runs on as it was until the beat
is back. Half and double stay as chosen. A tap or a typed tempo takes over and switches Follow off. It suits music
with a steady kick; for anything loose, tapping stays the better tool.

### Sound

Sliders can follow the music. **Listen** in the master effects takes the microphone or the line input (the browser
asks once); four small bars show what is heard: **low**, **mid** and **high** are how loud the bass, the middle and
the top are, **beat** jumps on a bass hit. The levels adapt to the room, loud or quiet; **sensitivity** scales them.

Right-click a slider and choose what it follows and how far (a share of the slider's range, either way). The slider

**LFOs.** Under the tempo are three slow waves, **lfo 1** to **lfo 3**, that a slider can follow in place of the sound: choose one in the same right-click list. Each has a shape (sine, triangle, ramp up, ramp down, square, kick, random) and a rate, either in beats of the tempo (a quarter beat to 32 beats) or in seconds (half a second to a minute). Rates in beats go by the BPM number, which you still tap or type to match the room; rates in seconds need no tempo. Several sliders can follow one LFO and then move together. A scene keeps the LFOs with its master part.
stays where you put it: the sound moves the picture from there, and in silence the picture is back at the slider's
value. **tempo** is a sixth source that needs no sound input: a pulse on every tapped beat. A following slider shows
its source beside its name; reset fx lets go of them. Any plain slider of a deck or of the master effects can
follow, a generator's own three included; the clip's speed and the sliders of a few fixed steps cannot. It moves decks
drawn by WebGL; a streamed "css only" deck is not moved.

The controller page does the listening and tells the player, so it has to stay open and in view (a minimised
browser window slows it down).

## Offline and portable

The portable copy is one self-contained folder that runs from anywhere: any folder on any disk, a USB stick, the stick's root. It may be renamed and moved. Your clips go in its `clips` folder, streams the proxy fetched in `clips/cache`, session logs in `logs`; nothing is written outside the folder and nothing is installed.

- **Windows:** double-click `serve.cmd`. A Python comes with the folder (the official embeddable one, 10 MB, no installer).
- **macOS:** double-click `serve.command` (the first time: right-click, Open, Open). Needs Python 3.
- **Linux:** `sh serve.sh` in a terminal. Needs Python 3.

`python tools/make_portable.py dist --zip` builds the folder and `dist/vj-elato.zip` (about 38 MB) to hand to others (`--zips` adds `vj-elato-windows.zip`, `vj-elato-linux.zip` and `vj-elato-macos.zip`, each with only that system's launcher and helpers; the Linux and macOS ones are about 4 MB); `python tools/make_portable.py F:\` writes or updates `F:\vj-elato\` on a stick and leaves its `clips` and `logs` alone. The server listens on `http://localhost:8765/` and opens the browser; if that port is taken it uses the next free one, and a second launch just opens the copy that is already running. From a place that cannot be written (a read-only share) it still runs, without the cache, and logs to the user's own data folder. Both tabs must share an origin, which is why a server is needed; plain `file://` pages cannot talk to each other.

### Proxy and cache

The local server also proxies video (`/proxy?url=…`). Served through it a stream is same-origin, so the browser lets WebGL read it and Destockd and archive.org clips get the full effect chain whenever the laptop has internet. The controller detects the proxy and routes streams through it on its own; on GitHub Pages there is no proxy and streams stay on the CSS layer.

**YouTube** works through the same proxy when yt-dlp is available (the zip bundles `yt-dlp.exe` for Windows and the plain `yt-dlp` file, which Linux and macOS run on their own Python; otherwise install it on PATH): paste a watch, shorts or youtu.be link in the URL tab, the server resolves it to a 1080p H.264 video-only stream (the player is muted anyway), proxies it with the effects, and caches it under `cache\youtube\` by video id. Resolving takes a few seconds. The rendition follows the link: the server measures each host's throughput from its cache downloads and a short probe on the first resolve, and picks the highest rendition up to 1080p whose bitrate is at most half of it (`--yt-max 720` caps it, `--no-adapt` always takes the best). The controller header shows the measured link speeds, and a deck whose stream is heavier than the link can carry is marked "may stall". Only content whose owner permits it, please.

**Pulling the stick.** Started from a removable drive, `serve.cmd` and `serve.sh` first copy the tool (not the clips) to the laptop (`%LOCALAPPDATA%\vj-elato\run`, `~/Library/Application Support/vj-elato/run`, `~/.local/share/vj-elato/run`) and run the server from there, so a stick pulled by accident cannot kill it; every launch re-copies, so updating the stick is the update. From a fixed disk the tool runs where it is. `--stage` and `--no-stage` force either way. While the stick is out the server says so, the controller shows "stick removed", stick clips that were fully buffered keep looping, and the cache is bypassed. When it is back the controller rescans the library and restarts any stick clip that stalled, at the time it stopped. If the server itself dies, the controller shows "server down" and resumes when `serve.cmd` is run again.

**Session log.** Every session writes one JSON line per event, loads, failures, stalls, stick and server events, uncaught errors, link and cache problems, to `logs\session-<date>.jsonl` in the tool's folder (run from a stick: next to the copy on the laptop and in `logs\` on the stick). Status chatter is never logged, repeats are folded, a flood is capped, a file stops at 2 MB and old sessions are pruned (10 on the laptop, 5 on the stick). The **log** button in the header opens the current file; on the web version, where there is no server, it downloads the browser's recent events instead. Hand the file to whoever debugs the set.

**With the local server, the server is also the library.** The controller takes the clip list, thumbnails, Destockd index, collections and cache of the `clips` folder from `stick/index` and plays clips as same-origin URLs: no folder picker, no permission prompts after a reload, any browser, and the ★ button saves through the server. The picker remains for the web version. "rescan" in the header re-reads the folder after you add files.

**YouTube tab.** With yt-dlp present a YouTube tab appears: type a search or paste a playlist or channel link and press Enter; results come from yt-dlp's flat listing, no account. A click resolves the video for the current link speed and plays it through the proxy. **Random IMG** searches a random name from `IMG_0001` to `IMG_9999`, the name an iPhone gave a video sent straight to YouTube: mostly raw, unedited clips of everyday life, listed for you to pick from. **SponsorBlock**: on resolve the server asks the public SponsorBlock API for community-marked ranges (sponsor reads, intros, outros, non-music parts of music videos, ...) and the player jumps over them; "skip sponsor segments" in the YouTube tab turns that off. Coverage depends on someone having marked the video. A video YouTube only plays to a signed-in visitor (age-restricted, private, members only) cannot play here. The search does not say which those are, so one is found out the first time it is loaded: from then on, also in later sessions, its card stays in the results greyed out with a note and cannot be loaded.

**Vimeo** goes the same way: a link to a Vimeo video loads from the URL tab, and a link to a Vimeo channel, user or showcase pasted into the YouTube tab's search box lists its videos as cards (up to 200; Vimeo has no search here). Where Vimeo offers a plain MP4 file the video streams at once; where it only offers a stream in pieces, the server fetches the whole video into the cache first, which takes about twenty seconds for a short loop, and it plays from there (so those need the cache on). Cached and kept Vimeo clips are filed under `vimeo`.

**Beeple tab.** With the local server and yt-dlp a Beeple tab lists the 281 videos of [beeple's channel of free VJ loops](https://vimeo.com/channels/beeple), which he released under Creative Commons for commercial and non-commercial work in any form ([his page](https://www.beeple-crap.com/vjloops)). Titles, lengths, years and pictures come from a stored list (`catalog/beeple.json`, made by `tools/build_beeple.py`); the videos themselves stay on Vimeo and play like any Vimeo link, so the first load of a clip takes some seconds and a kept or cached one plays at once. Once a session the channel is asked for videos the stored list does not have yet. Filter by length, search by name.

With **fetch on play** (default on, toggle in the header) the first play of a stream also downloads the whole file to `clips\cache\`. A clip is listed only once complete. The cache is capped at 2 GB (`--cache-gb`) and keeps 500 MB of the stick free (`--reserve-mb`); least recently used clips are removed to make room, and only files the proxy wrote are ever deleted. Cached clips show up in the Library tab, carry the `stick` badge in the catalogs and play offline like any other local clip.

**Keep.** The cache is a revolving store; the green ⤓ button on a card keeps a clip for good. A clip the cache already holds is moved out of it, any other is downloaded, into the `clips` folder: a Destockd shot to `clips/destockd/<film>/` beside the others, anything else to `clips/kept/<source>/`, with its thumbnail next to it. `vj-elato-kept.json` in the `clips` folder remembers which address each file came from, so the catalogs show it as local. Kept clips are never removed to make room. The button appears on clips that only stream and on clips that are in the cache for now.

Everything local works without internet: clips, their thumbnails (the `.jpg` next to each clip, or a frame grabbed from the video and cached), effects, and collections. Only the Destockd and Spelunkr catalogs' hotlinked thumbnails and streams need a connection.

## Library collections

The Library tab's filter lists, besides every file: your own collections from `vj-elato-collections.json` in the `clips` folder, listed as "Mine · name" (the ★ button on a card adds it to **Starred**; the file is plain JSON you can edit by hand), every top-level folder, and the Destockd collection tags carried by `destockd-index.json`. Picking the folder asks for write access so the ★ button can save; a read-only stick still works, the collection then lives only for the session.

## Catalog

`catalog/*.json` are built by `tools/build_catalog.py` from the raw scan in `data/catalog-scan/` (film list, shot numbers, collection membership, Spelunkr manifests, archive.org file sizes; the large metadata files are kept gzipped, see the README there). `tools/download_destockd.py` fetches a set of Destockd clips to a folder and writes the `destockd-index.json` the controller uses to recognise them.

## Repository layout

| | |
|---|---|
| `index.html`, `player.html`, `controller.html`, `css/`, `js/`, `catalog/` | the tool; this is all that gets published |
| `games/` | the game generators: each folder a game, its `sim.js`, `view.js` and assets (see **Games** under Use) |
| `vendor/` | three.js, Butterchurn and their licences |
| `tools/` | catalog build, Destockd download, local server with proxy and cache, portable copy |
| `data/catalog-scan/` | raw scan of Destockd and Spelunkr, 2026-11-09 |
| `tests/` | browser tests, see `tests/README.md` |
| `.github/workflows/pages.yml` | stages the runtime files with `make_portable.py`, deploys them to GitHub Pages and keeps a zip as a workflow artifact |
| `.github/workflows/release.yml` | on a pushed version tag (`git tag v0.2.0 && git push origin v0.2.0`) builds the portable zip and publishes it as a GitHub release, with `.github/release-notes.md` as the notes |

Pages is published by the workflow, not from the branch, so the scan data and tests never go to the site. Pushes that touch only `data/` or `tests/` do not redeploy.

The footage is public domain, hosted by the Internet Archive and indexed by two small independent sites. Donate to them if you use this.

## MIDI

The controller speaks Web MIDI (Chrome, Edge). A device file in `midi/` describes a controller: its physical controls (message numbers, captured with a guided wizard) and the roles they play. `midi/numark-mixtrack-pro.json` is the Numark Mixtrack Pro, laid out as an effects surface:

| | |
|---|---|
| crossfader, channel faders | crossfade, deck opacity |
| pitch faders | deck speed, centre = normal, ends = half and double |
| treble, mid, bass | hue, saturation, contrast; with SCRATCH held: zoom, rotate, crop |
| jog wheels | move through the clip, half a second a tick; with SCRATCH held: the fine control of the effect under the SELECT cursor, five ticks to one click of CONTROL 1 (rotation, which the wheel used to turn, is a slider like the others: round and round without a stop, and a turned picture grows just enough to keep the screen filled) |
| effect SELECT / CONTROL 1 / CONTROL 2 | the effect cursor: SELECT moves along the deck's sliders (a generator's own three first, while one plays), deck B's blend mode comes first; CONTROL 1 turns the slider under the cursor (solid outline), CONTROL 2 the next one (dashed). A slow turn moves a slider one hundredth per tick, a fast spin up to five times that. A dropdown or a slider of a few steps moves one step per five ticks, so a small turn does not run past the option wanted |
| SELECT, pressed | on a dropdown: opens it as a list, SELECT or CONTROL 1 moves along it, a second press takes the option, that side's DELETE leaves it as it was (and resets nothing while the list is open); on a slider: puts it back to its resting value. (The Mixtrack's number for this press is not in the device file yet: press it once and the MIDI pill names it) |
| KEYLOCK | sends that side's three effect knobs to the master effects and back (lit = master); with SCRATCH held: 4:3 bars |
| EFFECT button | hold for kaleidoscope |
| hot cues 1-3 | mirror modes; with SCRATCH: kaleidoscope presets |
| PLAY, CUE, SYNC, STUTTER | play-pause, restart, loop, hold for invert |
| pitch bend, MODE, DELETE | kaleido step, cover, reset fx |
| loop IN / OUT / RELOOP | hold for zoom 1.5 / 2.5, reset zoom and rotate |
| cue gain, cue mix, headphone cue A / B | feedback, strobe rate, hold for blackout / strobe burst |
| browse, BACK, LOAD A / B | the library like folders. Turn walks the tabs; press goes into a tab, onto its first clip. Inside a tab everything is one line: search box, collections, then the clips, so turning left from the first clip reaches the collections and the search box (type, then press or Enter). Press on the collections opens them and the knob picks one; press again closes them. Press on a clip opens its buttons (big A and B, then star and keep where it has them; the same panel a mouse over the clip shows). BACK goes one level up. LOAD A / B load the clip under the cursor at once. The FOLDER light is on while the knob is on the tabs, the search box or the collections, the FILE light while it is on a clip |
| pitch LEDs, FOLDER / FILE LEDs | deck off normal speed; load target A / B |

**Idle light show.** When the controller has not been touched for ten seconds (adjustable in the lights panel), its LEDs play animations (diagonal waves, ripples out of each jog wheel, radar cones, rain, a bouncing ball, breathing, a chase, Game of Life, sparkle, christmas lights, a turning stick, a propeller, curtains) cycling in random order, until the next touch, when the state LEDs return. The device file places every LED on a 16 by 12 pixel display laid over the panel; the animations are written for that display as a function of position and time, and each LED samples its own pixel, so the sparse lights still read as one picture. A preview canvas in the controller shows the virtual display with the LEDs on it, which also runs without the hardware. Button LEDs: 

A fader or knob that stands away from the value on screen (after a reload, a shift change, or a slider moved with the mouse) does not jump: the value glides to it in about 0.3 seconds and follows it directly from then on. The crossfader is the exception: it only takes over once it passes the on-screen value, so the mix never moves by itself. Of several positions a fader sends in a burst only the last is applied. Button LEDs show state (playing, loop, mirror, cover, bars, shift, held effects, loaded decks); clicking the midi pill runs an LED sweep. Roles are plain JSON: edit the file to change the layout. The master gain and mic controls of the Mixtrack Pro are analog and send nothing.

### Another controller

About seventy other DJ controllers have a device file in `midi/community/`, made from the mapping data of the
open-source DJ program Mixxx (`tools/import_mixxx.py`; only message numbers are taken, see the README there). They
behave like the Mixtrack above, as far as the unit has the same controls. **None has been tried on its controller**:
the MIDI pill says "untested map", and a click on it opens the guided setup below, whose result replaces the file.
The controller page loads only the list of these files (`midi/index.json`) and fetches one when its controller is
plugged in.

A DJ controller the tool has no file for shows as "unknown controller: set it up" on the MIDI pill. A click opens the
guided setup (`midi-setup.html`, also linked from the start page): it asks for one control after the other in DJ terms
("press PLAY on the left deck"), you press or turn it, and it learns what the unit sends, how its endless knobs count
and which way round its faders are built. The essentials are about 20 controls and take a few minutes; anything the
unit lacks is skipped. What a control does is the same on every controller (the roles of the Mixtrack file). The result
is kept in the browser and, with the local server, in the library folder (`vj-elato-midi-<name>.json`); an open
controller page uses it at once. It can be downloaded, and sent in so the next owner of that model needs no setup.
Units that do not speak MIDI (some Traktor models) cannot be used. Tried with a simulated controller only.

**Without the hardware.** The **sim** button in the controller's top bar opens `mixtrack.html`, an on-screen Mixtrack
Pro in a window of its own. It sends the bytes the unit sends (the numbers come from its device file) and shows the
lights the tool sends back, so everything above works as with the real unit: soft takeover, the shift layer, the
flight controls, the LEDs and the idle light show. The MIDI pill reads "Numark MixTrack Pro (simulator)". Drag the faders
and knobs; drag or scroll the encoders and jog wheels (touching a jog sends its touch note). A right-click or Ctrl-click
latches a button down until it is clicked again, for holding scratch (shift) while turning something else with the
mouse. Double-click centres a knob, the pitch faders or the crossfader. It talks to the controller over the same
tab-to-tab channel as the player, so it must be open in the same browser; closing it hands back to the MIDI ports.

## Roadmap

- Chroma key, LFO modulation of parameters
- Cue points, beat-synced clip switching, playlists
- MIDI input (Web MIDI)
- Remote controller over WebRTC for a phone or second laptop
