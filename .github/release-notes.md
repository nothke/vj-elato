This is an early version. The tool is changing quickly, and things such as the folder layout, the controls and saved settings may change between 0.x versions.

## What's new

**In 0.9**

- **Vimeo works again.** Vimeo changed what it asks of a player after 0.8 came out, and no Vimeo video or Beeple clip loaded any more. A video whose owner limits where it may be shown now says so.
- **Vimeo and Beeple clips start sooner**: a clip that Vimeo gives only in pieces plays while it arrives instead of after the whole of it has come, so long ones no longer run out of time. A YouTube or Vimeo card you rest the mouse on, or open with the knob, has its video looked up ahead, which takes ten seconds and more off the wait after A or B.
- **Public Footage tab**: US government film of the 1930s to 70s cut by the shot, public domain, from publicfootagearchive.com. It opens on the shots the site shows for each of its films, by collection; describe a shot and press Enter to search all of it by what is in the picture. Needs the local server.
- **LED sign generator**: rows of LED pixels with colour after colour spreading along them, as on a casino front.
- **Three more tape faults** in the master effects: colour loss (lines drop to grey), wave (lines sway sideways) and ringing (ghost edges beside sharp ones).

**In 0.8**

- **LFOs**: three slow waves under the tempo that any slider can follow, chosen by right-click like the sound sources. Seven shapes; rates in beats of the tempo or in seconds, so they also work without tapping.
- **Vimeo**: a Vimeo link loads like a YouTube link, and a Vimeo channel, user or showcase link pasted into the YouTube tab's search box lists its videos.
- **Beeple tab**: the 281 free VJ loops of beeple's Vimeo channel, released by him under Creative Commons for any use, with pictures, lengths and a filter. Needs the local server; the first load of a clip takes some seconds.
- **Four generators**: liquid light (oil and ink, as in a liquid light show), light rail (a ride along a rail of light with hoops and streaks), toothed rings (op art rings with torn edges) and a wireframe gecko that walks while the camera circles it.
- The controller fills a large window down to its bottom, and its decks are no longer cut off in a narrow one; the tab arrows grey out at their end instead of vanishing.

**In 0.7**

- **A flight generator**, "We have Beoavia at home", by nothke: a plane over endless hills with a head-up display, flown from its rows on the deck (pitch, bank, throttle), with settings for the terrain, the haze and the sun. It lowers its own resolution on a slow machine.
- **Autopilot** goes further: fades through blend modes, datamosh fades and cuts, on the bar line when a tempo is set; streams from the catalogs when there is a network; master effects if allowed. It now sits in a row above the previews, and key A switches it.
- **Three deck effects**: card (the picture as a swaying card on black), neon frame and sparkles.
- **ISF generators move** by a motion setting, where they stood still before.
- The tempo can be stopped; MilkDrop cards have better pictures and the deck's title names the preset; thin scrollbars and evenly sized buttons.
- Removed as doubles of something else: the rim light effect and the ISF generators colour bars, lines and static. A saved scene that used rim light keeps the rest of its look.

**In 0.6**

- **Scenes**: twelve slots of saved looks above the decks. A scene holds the effects of both decks, the master effects and what follows the sound, not the clips. Click to bring one back, Shift-click to store, right-click to name or clear; export and import as a file.
- **Autopilot**: a switch that lets the tool play by itself from the clips in the library folder and the generators. It changes sources, fades between the decks and puts on effects or your scenes, never the strobe, until it is switched off or a hand touches the mixer.
- **Random fx** and **bypass** on each deck, and a bypass for the master effects.
- **A download for each system**: the Linux and macOS zips are about 4 MB, without the Windows Python. `vj-elato.zip` still holds everything.

**In 0.5**

- **MilkDrop**, the Winamp music visualiser, as a generator: 29 presets, each a card with its picture in the Generators tab, moving to the music once Listen is on.
- A filter in the Generators tab: built in, MilkDrop, ISF.
- The local server no longer turns connections away when many arrive at once (two pages loading together, a tab full of thumbnails): pictures and pages that sometimes failed to load should now load.

**In 0.4**

- **Fit the output to the wall**: pull its four corners into place, trim the edges, cut it to an ellipse, with a lining-up grid (the "fit" button).
- **Every setting of a generator** as a row on its deck, reachable by the controller's knobs, colours included.
- **One deck acting on the other**: the other deck pushes, cuts or tints this one.
- **Datamosh** on a deck: the picture carried along by the other deck's movement or by its own, with bloom.

**In 0.3**

- **Tempo**: tap it in, and the strobe can blink by the beat; the tempo can also follow the music.
- **Sliders that follow the sound**: right-click a slider and choose bass, middle, top, beat or the tapped tempo.
- **Other DJ controllers**: about seventy have a ready-made mapping (untested on their units), and a guided setup learns any MIDI controller in a few minutes.
- The jog wheel moves through the clip; with SCRATCH held it is the fine control of the effect under the cursor.
- Thirteen generators from the ISF shader collection, six more deck effects, and an old video camera's light smear and edge rim among the master effects.

Most of this has been tried only on the developer's machine, with test pictures and made-up sound. Reports from real shows are what it needs now.

## Run it

Download the zip for your system below and unpack it anywhere: a disk, a USB stick, the stick's root.

| Download | For | Start it |
|---|---|---|
| `vj-elato-windows.zip` | Windows | Double-click `serve.cmd`. If Windows warns about a downloaded file: More info, then Run anyway. Nothing else is needed; a Python comes in the folder. |
| `vj-elato-linux.zip` | Linux | In a terminal, in the unpacked folder: `sh serve.sh`. Needs Python 3. |
| `vj-elato-macos.zip` | macOS | Double-click `serve.command` (the first time: right-click it, Open, then Open again). Needs Python 3. |
| `vj-elato.zip` | all three | Everything above in one folder. Take this one for a USB stick that goes from laptop to laptop. |

The browser opens `http://localhost:8765/`. Use Chrome or Edge. Open the player, put it on the projector, and work in the controller. Your own clips go in the folder's `clips` folder; `START-HERE.txt` in the zip says the rest.

Updating: unpack the new zip and move your `clips` folder into it.

Linux and macOS have not been tested on real machines yet. If it does not start there, please open an issue with what the terminal printed.

## What the zips contain besides the tool

- The official embeddable Python 3.13 for Windows, from python.org (Windows and all-in-one zips)
- yt-dlp (`yt-dlp.exe` for Windows, `yt-dlp` for Linux and macOS), from its GitHub releases
- Butterchurn, the WebGL version of MilkDrop, with a pack of 29 presets (MIT), and ten shaders from the ISF collection (MIT)

Nothing is installed and nothing is sent anywhere; to remove the tool, delete the folder.
