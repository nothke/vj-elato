# ISF shaders used as generators

The `.fs` files here are unchanged copies from the ISF collection, https://github.com/Vidvox/ISF-Files,
under its MIT licence (`LICENSE` in this folder). ISF is the Interactive Shader Format, https://isf.video.

`python tools/import_isf.py` turns them into `js/generators-isf.js`, where each is a generator a deck can
load. Only that generated file is needed at run time; this folder is the source it is made from.

`order.json` is the order in which each generator's settings are listed: by how much they change the picture, measured by
`python tests/isf_order.py` (it draws each generator with one setting moved at a time).

To add another: put its `.fs` file here, run the tool, run `tests/isf_order.py`, and run the tool again. It has to draw by itself in one pass (no picture
or sound inputs, no PASSES, no vertex shader). Then run `python tests/e2e.py --scenario smoke`, which draws
every generator: a shader that does not compile in the browser shows up there, and is best left out.
