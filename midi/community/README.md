# Device files for other controllers (untested)

One file per DJ controller, written by `tools/import_mixxx.py` from the controller mappings of
[Mixxx](https://mixxx.org), the open-source DJ program. Taken from Mixxx is only what is a fact
about each unit: which MIDI message a control sends, and what that control is (play, crossfader,
jog wheel). No code or script of Mixxx is in here. What a control does in VJ Elato is not in
these files: they say `"roles": "reference"` and take the roles of `../numark-mixtrack-pro.json`.

None of them has been tried on its controller. Known weak points:

- The name a unit's MIDI port carries is not in Mixxx's data. The model's name is tried; if your
  unit shows as "unknown controller", its port is named differently.
- Controls that Mixxx handles in a script were found by the script function's name. Each file
  lists those under `notes`.
- Which way a pitch fader runs is assumed. How an endless knob counts is read from what the knob
  sends when the file does not say.
- The effect SELECT and CONTROL knobs are missing from most files: on most units those are knobs
  with end stops, which the effect cursor cannot use.

If a control does nothing or the wrong thing, run the guided setup (`midi-setup.html`): the file
it writes takes the place of the one here. A file that has been corrected on a real unit is
welcome back in the project, without the `untested` mark.

`../index.json` lists which port names belong to which file. The controller page loads that list
only, and a device file when its controller is plugged in.
