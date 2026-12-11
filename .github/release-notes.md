This is an early version. The tool is changing quickly, and things such as the folder layout, the controls and saved settings may change between 0.x versions.

## What's new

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

Download `vj-elato.zip` below and unpack it anywhere: a disk, a USB stick, the stick's root.

- **Windows:** double-click `serve.cmd`. If Windows warns about a downloaded file: More info, then Run anyway. Nothing else is needed; a Python comes in the folder.
- **Linux:** in a terminal, in the unpacked folder: `sh serve.sh`. Needs Python 3.
- **macOS:** double-click `serve.command` (the first time: right-click it, Open, then Open again). Needs Python 3.

The browser opens `http://localhost:8765/`. Use Chrome or Edge. Open the player, put it on the projector, and work in the controller. Your own clips go in the folder's `clips` folder; `START-HERE.txt` in the zip says the rest.

Updating: unpack the new zip and move your `clips` folder into it.

Linux and macOS have not been tested on real machines yet. If it does not start there, please open an issue with what the terminal printed.

## What the zip contains besides the tool

- The official embeddable Python 3.13 for Windows, from python.org
- yt-dlp (`yt-dlp.exe` for Windows, `yt-dlp` for Linux and macOS), from its GitHub releases
- Butterchurn, the WebGL version of MilkDrop, with a pack of 29 presets (MIT), and thirteen shaders from the ISF collection (MIT)

Nothing is installed and nothing is sent anywhere; to remove the tool, delete the folder.
