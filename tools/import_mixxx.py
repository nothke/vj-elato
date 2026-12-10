"""Device files for other DJ controllers, from the controller mappings of Mixxx.

Mixxx (mixxx.org, GPL-2.0-or-later) ships a mapping for well over a hundred MIDI controllers in
res/controllers/*.midi.xml. This reads from each only what is a fact about the hardware: which
message a control sends (status byte, number) and what the control is (play, crossfader, jog
wheel ...). None of Mixxx's code or scripts is copied. The roles, what a control does here, are
not in these files at all: `"roles": "reference"` makes the tool take them from
midi/numark-mixtrack-pro.json, so every controller behaves like the Mixtrack.

    python tools/import_mixxx.py <mixxx checkout>/res/controllers

Writes midi/community/<name>.json and midi/index.json (which ports belong to which file; the
controller page loads only the index, and a device file when its controller is plugged in).

None of these files has been tried on its controller. What a control is, is read from the
mapping's names; where a mapping does its work in a script, the control is found by the name of
the script function, which is a guess. How an endless knob or a jog wheel counts is taken from
the mapping's options where they say; where a script does it, the Mixtrack's way is assumed
(1 = a step clockwise, 127 = a step back). A try at reading it from the script's text got the
one unit that could be checked, the Mixtrack Pro, wrong, and was dropped. Which way a pitch
fader runs is not known either: the Mixtrack's way is assumed unless the mapping says "invert".

Checked against the Mixtrack Pro, mapped by hand on the unit: all 39 controls this finds in
Mixxx's mapping of it carry the same message numbers as midi/numark-mixtrack-pro.json.
"""
import glob, json, os, re, sys, xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "midi", "community")
OWN = {"numark-mixtrack-pro"}          # mapped by hand on the unit: never replaced by an import

# our control -> its kind, and how to know it in a Mixxx mapping: the plain key, then a pattern for script function names
DECK = {
    "play":    ("button", {"play"}, r"\bplay(button|btn|pause)?\b(?!.*(cue|sampler|sample))"),
    "cuebtn":  ("button", {"cue_default"}, r"\bcue(button|btn|default)?\b(?!.*(hot|head|pfl|mix|gain|vol))"),
    "stutter": ("button", {"cue_gotoandplay", "start_play", "play_stutter"}, r"stutter"),
    "sync":    ("button", {"beatsync", "sync_enabled"}, r"\bsync"),
    "keylock": ("button", {"keylock"}, r"keylock|key_lock|mastertempo"),
    "scratch": ("button", set(), r"vinyl|scratch(toggle|button|mode|enable)|togglescratch"),
    "jog":     ("jog", {"jog"}, r"wheelturn|jogwheel|jog_?turn|jogmove|\bjog\b|wheel(?!touch)|platter(tick|turn)"),
    "pitch":   ("fader", {"rate"}, r"pitch(fader|slider)?\b|\brate\b|tempo(fader|slider)"),
    "bend-":   ("button", {"rate_temp_down"}, r"(pitch)?bend_?(down|minus)"),
    "bend+":   ("button", {"rate_temp_up"}, r"(pitch)?bend_?(up|plus)"),
    "hot1":    ("button", {"hotcue_1_activate"}, r"hotcue_?1\b"),
    "hot2":    ("button", {"hotcue_2_activate"}, r"hotcue_?2\b"),
    "hot3":    ("button", {"hotcue_3_activate"}, r"hotcue_?3\b"),
    "loopin":  ("button", {"loop_in"}, r"loop_?in\b"),
    "loopout": ("button", {"loop_out"}, r"loop_?out\b"),
    "reloop":  ("button", {"reloop_exit", "reloop_toggle"}, r"reloop"),
    "load":    ("button", {"LoadSelectedTrack"}, r"load(selected)?(track|button)?\b"),
    "fader":   ("fader", {"volume"}, r"\bvolume(fader)?\b|channelfader"),
    "treble":  ("knob", {"filterHigh", "parameter3"}, r"eq_?high|filterhigh|\bhigh(eq)?\b|treble"),
    "mid":     ("knob", {"filterMid", "parameter2"}, r"eq_?mid|filtermid|\bmid(eq)?\b"),
    "bass":    ("knob", {"filterLow", "parameter1"}, r"eq_?low|filterlow|\blow(eq)?\b|\bbass\b"),
    "cue":     ("button", {"pfl"}, r"\bpfl\b|headphone(cue|button)"),
}
GLOBAL = {
    "xfader":       ("fader", {"crossfader"}, r"crossfader"),
    "cuegain":      ("knob", {"headVolume", "headGain"}, r"head(phone)?(vol|gain)"),
    "cuemix":       ("knob", {"headMix"}, r"head(phone)?mix|cuemix"),
    "browse.turn":  ("encoder", {"SelectTrackKnob", "MoveVertical", "ScrollVertical"}, r"browse(knob|encoder)?(turn)?\b|selectknob|libraryknob|trackknob"),
    "browse.press": ("button", {"GoToItem", "LoadSelectedIntoFirstStopped"}, r"browse(knob)?(button|press|push)|knobbutton"),
    "back":         ("button", {"MoveFocusBackward"}, r"\bback(button)?\b(?!spin)"),
}
EQ_KEYS = {"parameter1", "parameter2", "parameter3"}

def deck_of(group, key):
    m = re.match(r"\[Channel([1-4])\]", group) or re.search(r"\[Channel([1-4])\]", group)
    if m: return {"1": "A", "2": "B"}.get(m[1])
    k = key
    m = re.search(r"decks?\[(\d)\]", k, re.I)
    if m: return {"0": "A", "1": "B"}.get(m[1])
    m = re.search(r"deck_?([12])\b|\bch(?:annel)?_?([12])\b", k, re.I)
    if m: return {"1": "A", "2": "B"}[m[1] or m[2]]
    if re.search(r"left", k, re.I): return "A"
    if re.search(r"right", k, re.I): return "B"
    return None

def convert(path):
    root = ET.parse(path).getroot()
    name = (root.findtext("info/name") or os.path.basename(path).replace(".midi.xml", "")).strip()
    ctl = root.find("controller")
    port = (ctl.get("id") if ctl is not None else "") or ""
    found, guessed = {}, set()
    for c in root.findall(".//controls/control"):
        try: status, num = int(c.findtext("status"), 16), int(c.findtext("midino"), 16)
        except (TypeError, ValueError): continue
        group, key = (c.findtext("group") or "").strip(), (c.findtext("key") or "").strip()
        o = c.find("options"); opts = {x.tag.lower() for x in (o if o is not None else [])}
        if "fourteen-bit-lsb" in opts: continue                      # the fine half of a 14-bit fader: the coarse half is enough
        kind = status >> 4; ch = (status & 0xF) + 1
        msg = "note" if kind in (8, 9) else "cc" if kind == 0xB else "pb" if kind == 0xE else None
        if not msg: continue
        if re.search(r"\[(Sampler|PreviewDeck|Microphone|Auxiliary)", group): continue
        scripted = "script-binding" in opts
        low = key.lower()
        if scripted and re.search(r"shift", low) and not re.search(r"wheel|jog", low): continue      # what a control does with the unit's own shift held
        hit = None
        deck = deck_of(group, key)
        tables = [(GLOBAL, None)] + ([(DECK, deck)] if deck else [])
        for table, d in tables:
            for cid, (typ, plain, pat) in table.items():
                if not scripted:
                    if key not in plain: continue
                    if key in EQ_KEYS and "EqualizerRack" not in group: continue
                else:
                    tail = re.sub(r"\.(input|inputmsb)$", "", low).split(".", 1)[-1] if "." in low else low
                    if not re.search(pat, tail): continue
                hit = ((d + "." + cid) if d else cid, typ); break
            if hit: break
        if not hit: continue
        cid, typ = hit
        if (typ == "button") != (msg == "note") and not (typ == "button" and msg == "cc"): continue
        if typ == "button" and msg == "cc": continue                 # rare, and cannot be told from a knob here
        if cid in found: continue                                    # the first one stands; later ones are other layers or decks 3 and 4
        if any(v["msg"] == msg and v["num"] == num and v["ch"] == ch for v in found.values()): continue
        ctlout = {"type": typ, "msg": msg, "num": num if msg != "pb" else 0, "ch": ch}
        if typ in ("encoder", "jog"):
            if opts & {"spread64", "rot64", "rot64fast", "hercjogfast", "hercjog"}: ctlout["rel"] = "offset"
        if typ in ("fader", "knob") and (("invert" in opts) != cid.endswith(".pitch")): ctlout["invert"] = True      # a pitch fader: the Mixtrack's way round unless told otherwise
        if scripted: guessed.add(cid)
        found[cid] = ctlout
    return name, port, found, guessed

def slug(name): return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")[:48]

def worth(found):
    has = lambda *ids: all(i in found for i in ids)
    return has("A.play", "B.play") and (has("xfader") or has("A.fader", "B.fader")) and len(found) >= 14

def ports(port, name):
    """Names the unit's MIDI port may carry. The browser's name for it is not in the mapping: the
    name Mixxx knows the unit by and the model's own name are tried, a bracketed word both with and without."""
    port = re.sub(r"\s*(MIDI\s*\d*|\d+)$", "", port, flags=re.I).strip()
    model = re.sub(r"^(Numark|Pioneer|Hercules|Denon|Reloop|Behringer|Vestax|Roland|Gemini|Stanton|American Audio|Traktor|Native Instruments|Korg|Akai|ION|M-Audio)\s+", "", name, flags=re.I)
    out = [port]
    for m in [model]:
        if "(" in m: out += [re.sub(r"\s+", " ", re.sub(r"\([^)]*\)", "", m)).strip(), re.sub(r"[()]", "", m)]
        else: out.append(m)
    return [m for m in dict.fromkeys(out) if len(m) >= 5 and m.lower() not in ("pioneer", "gemini", "usb audio device", "djcontrol")]

def main():
    src = sys.argv[1]
    os.makedirs(OUT, exist_ok=True)
    for f in glob.glob(os.path.join(OUT, "*.json")): os.remove(f)
    index = [{"file": "numark-mixtrack-pro.json", "device": "Numark MixTrack Pro", "match": json.load(open(os.path.join(ROOT, "midi", "numark-mixtrack-pro.json"), encoding="utf-8"))["match"]}]
    kept = skipped = 0; made = []
    for path in sorted(glob.glob(os.path.join(src, "*.midi.xml"))):
        try: name, port, found, guessed = convert(path)
        except ET.ParseError: continue
        s = slug(name)
        if s in OWN or not worth(found): skipped += 1; continue
        match = ports(port, name)
        if not match: skipped += 1; continue
        order = sorted(found, key=lambda k: (k.split(".")[0] not in ("xfader", "cuegain", "cuemix", "browse", "back"), k))
        dev = {"device": name, "match": match, "untested": True,
               "source": "message numbers from the Mixxx mapping " + os.path.basename(path) + " (mixxx.org)",
               "led": {"on": 127, "off": 0}, "roles": "reference",
               "notes": ["Not tried on the unit. Written by tools/import_mixxx.py from the facts in Mixxx's mapping: which message each control sends. Roles are the reference ones (midi/numark-mixtrack-pro.json).",
                         "If a control does nothing or the wrong thing, run the guided setup (midi-setup.html): what it writes takes the place of this file."]
                        + (["Found by the name of a script function, so less sure: " + ", ".join(sorted(guessed)) + "."] if guessed else []),
               "controls": {k: found[k] for k in order}}
        index.append({"file": "community/" + s + ".json", "device": name, "match": match, "untested": True})
        made.append((os.path.join(OUT, s + ".json"), dev))
        kept += 1
    # a name several units would answer to tells none of them apart: it goes from all of them
    count = {}
    for e in index:
        for m in e["match"]: count[m.lower()] = count.get(m.lower(), 0) + 1
    for e, (path, dev) in zip(index[1:], made):
        e["match"] = dev["match"] = [m for m in e["match"] if count[m.lower()] == 1]
        json.dump(dev, open(path, "w", encoding="utf-8", newline="\n"), indent=1, ensure_ascii=False)
    index = [e for e in index if e["match"]]
    json.dump({"note": "Which MIDI ports belong to which device file. The controller page loads this list only, and a device file when its controller is plugged in. Written by tools/import_mixxx.py.", "devices": index},
              open(os.path.join(ROOT, "midi", "index.json"), "w", encoding="utf-8", newline="\n"), indent=1, ensure_ascii=False)
    print(f"{kept} device files written to midi/community, {skipped} mappings left out (not a two-deck DJ controller, or too little found)")

if __name__ == "__main__":
    main()
