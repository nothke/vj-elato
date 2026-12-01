This is an early version. The tool is changing quickly, and things such as the folder layout, the controls and saved settings may change between 0.x versions.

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

Nothing is installed and nothing is sent anywhere; to remove the tool, delete the folder.
