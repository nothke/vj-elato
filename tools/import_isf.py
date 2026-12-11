"""Generators from ISF shaders (Interactive Shader Format, isf.video).

Reads the shader files in isf/ and writes js/generators-isf.js, where each becomes a generator a
deck can load like the tool's own. The shaders themselves are used as they are (MIT, from
github.com/Vidvox/ISF-Files unless a file says otherwise; isf/LICENSE); around each goes only what
makes it run here:

  - ISF's names for time and picture size are pointed at this tool's (TIME, RENDERSIZE ...);
  - every input becomes a setting of the generator (`extra`: a slider, a switch, a choice, a
    colour or a point), a row on the deck. Shape and motion come first, whatever is about
    colour after (`group`), and within each the order is how much a setting changes the picture
    (isf/order.json, measured by tests/isf_order.py; without it, the order the shader gives).
    The shaders' own names for their inputs are put in one style (`words`);
  - its main() is called from ours, which lays whatever it leaves see-through onto black.

Only shaders that draw by themselves in one pass can be used: no picture or sound inputs, no
PASSES, no vertex shader. PICK below gives each a title and a line of description.

    python tools/import_isf.py

ISF shaders are written in an older shader dialect than the one used here. Most run unchanged; two
of the first fifteen tried did not (Random Characters divides a vector by a whole number, Random
Shape defines a function named like a built-in one) and were left out rather than altered.

To add one: put its .fs file in isf/, run this, run tests/isf_order.py and this again, and try it (tests/e2e.py --scenario smoke draws every generator).
"""
import glob, json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC, OUT = os.path.join(ROOT, "isf"), os.path.join(ROOT, "js", "generators-isf.js")

# file name (without .fs) -> (title, what it is)
PICK = {
    "Truchet Tile":        ("Truchet tiles", "quarter circles joined at random into winding paths"),
    "Worley Cells":        ("Cells", "drifting cells with dark seams"),
    "Simplex Noise":       ("Simplex noise", "soft clouds rolling over"),
    "Spiral":              ("Spiral", "two-coloured spiral arms"),
    "Sine Warp Gradient":  ("Sine warp", "bands of two colours bent by sine waves"),
    "Random Lines":        ("Random lines", "a scribble of coloured lines"),
    "Poly Star":           ("Star", "a star with as many points as asked"),
    "Lines":               ("Lines", "parallel lines at any angle"),
    "Noise":               ("Static", "blocks of random noise"),
    "Random Checkerboard": ("Random checks", "a chequerboard with every square its own shade"),
    "Brick Pattern":       ("Bricks", "a brick wall"),
    "Grid Warp":           ("Warped grid", "graph paper bulging round a point"),
    "Color Bars":          ("ISF colour bars", "plain test bars"),
}

ORDER = json.load(open(os.path.join(SRC, "order.json"), encoding="utf-8")) if os.path.exists(os.path.join(SRC, "order.json")) else {}

def num(v, d=0.0):
    try: return repr(float(v))
    except (TypeError, ValueError): return repr(float(d))
def vec(v, n, d):
    v = v if isinstance(v, list) and len(v) >= n else d
    return f"vec{n}(" + ", ".join(num(x) for x in v[:n]) + ")"

def convert(path):
    name = os.path.basename(path)[:-3]
    text = open(path, encoding="utf-8", errors="replace").read().replace("\r\n", "\n")
    m = re.search(r"/\*\s*(\{.*?\})\s*\*/", text, re.S)
    if not m: return None, "no ISF header"
    head = json.loads(m[1]); body = text[m.end():]
    inputs = head.get("INPUTS", [])
    if any(i.get("TYPE") in ("image", "audio", "audioFFT") for i in inputs): return None, "needs a picture or sound input"
    if head.get("PASSES") or head.get("PERSISTENT_BUFFERS") or "IMG_" in body: return None, "more than one pass"
    if os.path.exists(path[:-3] + ".vs"): return None, "has a vertex shader"
    title, sub = PICK.get(name, (name, (head.get("DESCRIPTION") or "").strip().rstrip(".").lower()[:60]))
    decl, extra = [], []
    def words(n):          # "pointRadiusInside", "ycolor", "Buldge Amount", "rSeed" -> one way of writing, as the tool's own labels
        s = re.sub(r"[_\s]+", " ", re.sub(r"(?<=[a-z0-9])(?=[A-Z])", " ", n)).strip().lower()
        s = re.sub(r"(?<=[a-z])(?=\d)", " ", s)
        for a, b in ((r"\b([xy])color\b", r"\1 colour"), (r"\bcenter\b", "centre"), (r"\bbg\b", "background"), (r"\brand\b", "random"), (r"\bbright\b", "brightness"), (r"\bbuldge\b", "bulge"), (r"\br seed\b", "seed"),
                     (r"\b(random|noise) seed\b", "seed"), (r"\bcolor(s?)\b", r"colour\1"), (r"\b([xy])colour\b", r"\1 colour"), (r"\b([hv])divisions\b", r"\1 divisions"),
                     (r"\bmax line width\b", "line width"), (r"\bt size\b", "size"), (r"\bamount\b", ""), (r"\bpoint radius\b", "radius")):
            s = re.sub(a, b, s)
        return re.sub(r"\s+", " ", s).strip()
    colourish = lambda e: e["type"] == "color" or bool(re.search(r"colour|hue|saturation|brightness|alpha", e["label"]))
    for i in inputs:
        n, t, d = i["NAME"], i.get("TYPE"), i.get("DEFAULT")
        label = words(i.get("LABEL") or n)
        if t == "float":
            lo, hi = i.get("MIN", 0), i.get("MAX", 1); d = d if d is not None else lo
            decl.append(f"uniform float {n};"); extra.append({"key": n, "label": label, "type": "float", "min": float(lo), "max": float(hi), "default": float(d)})
        elif t == "event": decl.append(f"const bool {n} = false;")
        elif t == "bool": decl.append(f"uniform bool {n};"); extra.append({"key": n, "label": label, "type": "bool", "default": 1 if d in (1, True, 1.0) else 0})
        elif t == "long":
            values = i.get("VALUES") or list(range(int(i.get("MIN", 0)), int(i.get("MAX", 1)) + 1))
            decl.append(f"uniform int {n};"); extra.append({"key": n, "label": label, "type": "long", "values": values, "labels": [str(x).lower() for x in (i.get("LABELS") or values)], "default": int(d or 0)})
        elif t == "color":
            c = d if isinstance(d, list) and len(d) >= 3 else [1, 1, 1]
            decl.append(f"uniform vec4 {n};"); extra.append({"key": n, "label": label, "type": "color", "default": "#" + "".join(f"{max(0, min(255, round(float(x) * 255))):02x}" for x in c[:3])})
        elif t == "point2D":
            lo, hi = i.get("MIN") or [0, 0], i.get("MAX") or [1, 1]
            decl.append(f"uniform vec2 {n};"); extra.append({"key": n, "label": label, "type": "point", "min": [float(x) for x in lo], "max": [float(x) for x in hi], "default": [float(x) for x in (d if isinstance(d, list) else [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2])]})
        else: return None, f"an input of type {t}"
    src = "\n".join([
        "#version 300 es", "precision highp float;", "in vec2 vUv; out vec4 vjOut;",
        "uniform float vjTime; uniform vec2 vjSize;",
        "#define TIME vjTime", "#define RENDERSIZE vjSize", "#define isf_FragNormCoord vUv", "#define vv_FragNormCoord vUv", "#define gl_FragColor vjOut",
        "#define TIMEDELTA 0.016667", "#define FRAMEINDEX int(vjTime * 60.0)", "#define PASSINDEX 0", "#define DATE vec4(2026.0, 1.0, 1.0, vjTime)",
        *decl, "#define main isfMain", body.strip(), "#undef main",
        "void main() { vjOut = vec4(0.0); isfMain(); vjOut = vec4(clamp(vjOut.rgb, 0.0, 1.0) * clamp(vjOut.a, 0.0, 1.0), 1.0); }", ""])
    order = ORDER.get(name + ".fs") or []          # most telling first; a setting the measurement has not seen keeps its place after those
    for e in extra:
        if colourish(e): e["group"] = "colour"
    extra.sort(key=lambda e: (e.get("group") == "colour", order.index(e["key"]) if e["key"] in order else len(order)))
    credit = (head.get("CREDIT") or "").strip()
    credit = re.sub(r"^by\s+", "", credit, flags=re.I)
    slug = "isf-" + re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    return {"id": slug, "title": title, "sub": sub + (f" (ISF, {credit})" if credit else " (ISF)"), "params": [], "extra": extra, "source": src, "file": name + ".fs"}, None

def main():
    made, left = [], []
    for path in sorted(glob.glob(os.path.join(SRC, "*.fs")), key=lambda p: list(PICK).index(os.path.basename(p)[:-3]) if os.path.basename(p)[:-3] in PICK else 999):
        g, why = convert(path)
        if g: made.append(g)
        else: left.append((os.path.basename(path), why))
    lic = open(os.path.join(SRC, "LICENSE"), encoding="utf-8").read().strip()
    with open(OUT, "w", encoding="utf-8", newline="\n") as f:
        f.write("// Written by tools/import_isf.py from the shader files in isf/. Do not edit: change the tool or the files and run it again.\n//\n")
        f.write("// The shaders are from the ISF collection (github.com/Vidvox/ISF-Files) and are used under its licence:\n//\n")
        f.write("".join("// " + l + "\n" if l else "//\n" for l in lic.split("\n")))
        f.write("\nexport const ISF_GENERATORS = " + json.dumps(made, indent=1, ensure_ascii=False) + ";\n")
    print(f"{len(made)} generators written to js/generators-isf.js")
    for n, why in left: print(f"  left out: {n} ({why})")

if __name__ == "__main__":
    main()
