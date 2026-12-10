"""Generators from ISF shaders (Interactive Shader Format, isf.video).

Reads the shader files in isf/ and writes js/generators-isf.js, where each becomes a generator a
deck can load like the tool's own. The shaders themselves are used as they are (MIT, from
github.com/Vidvox/ISF-Files unless a file says otherwise; isf/LICENSE); around each goes only what
makes it run here:

  - ISF's names for time and picture size are pointed at this tool's (TIME, RENDERSIZE ...);
  - three of its number inputs are put on the deck's three generator sliders, so that a slider in
    the middle is the shader's own default; every other input is fixed at its default;
  - its main() is called from ours, which lays whatever it leaves see-through onto black.

Only shaders that draw by themselves in one pass can be used: no picture or sound inputs, no
PASSES, no vertex shader. Which three inputs go on the sliders, and under what names, is in PICK
below; a file in isf/ that is not listed there gets its first three number inputs.

    python tools/import_isf.py

ISF shaders are written in an older shader dialect than the one used here. Most run unchanged; two
of the first fifteen tried did not (Random Characters divides a vector by a whole number, Random
Shape defines a function named like a built-in one) and were left out rather than altered.

To add one: put its .fs file in isf/, add a line to PICK if the sliders should be other than the
first three, run this, and try it (tests/e2e.py --scenario smoke draws every generator).
"""
import glob, json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC, OUT = os.path.join(ROOT, "isf"), os.path.join(ROOT, "js", "generators-isf.js")

# file name (without .fs) -> (title, what it is, [(input, slider name), ...])
PICK = {
    "Truchet Tile":        ("Truchet tiles", "quarter circles joined at random into winding paths", [("tSize", "size"), ("nSeed", "pattern")]),
    "Worley Cells":        ("Cells", "drifting cells with dark seams", [("density", "density"), ("jitter", "disorder"), ("speed", "speed")]),
    "Simplex Noise":       ("Simplex noise", "soft clouds rolling over", [("scale", "scale"), ("speed", "speed"), ("contrast", "contrast")]),
    "Spiral":              ("Spiral", "two-coloured spiral arms", [("rotation", "turn"), ("count", "arms"), ("width", "width")]),
    "Sine Warp Gradient":  ("Sine warp", "bands of two colours bent by sine waves", [("size", "size"), ("rotation", "turn"), ("angle", "angle")]),
    "Random Lines":        ("Random lines", "a scribble of coloured lines", [("lineCount", "lines"), ("wobbleAmount", "wobble"), ("lineWidth", "width")]),
    "Poly Star":           ("Star", "a star with as many points as asked", [("pointCount", "points"), ("buldge", "bulge"), ("pointRotation", "turn")]),
    "Lines":               ("Lines", "parallel lines at any angle", [("spacing", "spacing"), ("angle", "angle"), ("line_width", "width")]),
    "Noise":               ("Static", "blocks of random noise", [("cell_size", "size"), ("threshold", "threshold"), ("seed", "seed")]),
    "Random Checkerboard": ("Random checks", "a chequerboard with every square its own shade", [("width", "size"), ("hue", "colour"), ("rSeed", "pattern")]),
    "Brick Pattern":       ("Bricks", "a brick wall", [("brickSize", "size"), ("fillSize", "mortar")]),
    "Grid Warp":           ("Warped grid", "graph paper bulging round a point", [("level", "bulge"), ("radius", "radius")]),
    "Color Bars":          ("ISF colour bars", "plain test bars", [("colorShift", "shift")]),
}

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
    title, sub, sliders = PICK.get(name, (name, (head.get("DESCRIPTION") or "").strip().rstrip(".").lower()[:60], [(i["NAME"], (i.get("LABEL") or i["NAME"]).lower()) for i in inputs if i.get("TYPE") == "float"][:3]))
    on = {inp: "vjA vjB vjC".split()[k] for k, (inp, _) in enumerate(sliders[:3])}
    decl = []
    for i in inputs:
        n, t, d = i["NAME"], i.get("TYPE"), i.get("DEFAULT")
        if t == "float":
            lo, hi = i.get("MIN", 0), i.get("MAX", 1); d = d if d is not None else lo
            decl.append(f"#define {n} vjIn({on[n]}, {num(lo)}, {num(d)}, {num(hi)})" if n in on else f"const float {n} = {num(d)};")
        elif t in ("bool", "event"): decl.append(f"const bool {n} = {'true' if d in (1, True, 1.0) and t == 'bool' else 'false'};")
        elif t == "long": decl.append(f"const int {n} = {int(d or 0)};")
        elif t == "color": decl.append(f"const vec4 {n} = {vec(d, 4, [1, 1, 1, 1])};")
        elif t == "point2D": decl.append(f"const vec2 {n} = {vec(d, 2, [0, 0])};" if isinstance(d, list) else f"#define {n} (vjSize * 0.5)")
        else: return None, f"an input of type {t}"
    src = "\n".join([
        "#version 300 es", "precision highp float;", "in vec2 vUv; out vec4 vjOut;",
        "uniform float vjTime, vjA, vjB, vjC; uniform vec2 vjSize;",
        "#define TIME vjTime", "#define RENDERSIZE vjSize", "#define isf_FragNormCoord vUv", "#define vv_FragNormCoord vUv", "#define gl_FragColor vjOut",
        "#define TIMEDELTA 0.016667", "#define FRAMEINDEX int(vjTime * 60.0)", "#define PASSINDEX 0", "#define DATE vec4(2026.0, 1.0, 1.0, vjTime)",
        "float vjIn(float t, float lo, float d, float hi) { return t < 0.5 ? mix(lo, d, t * 2.0) : mix(d, hi, t * 2.0 - 1.0); }",
        *decl, "#define main isfMain", body.strip(), "#undef main",
        "void main() { vjOut = vec4(0.0); isfMain(); vjOut = vec4(clamp(vjOut.rgb, 0.0, 1.0) * clamp(vjOut.a, 0.0, 1.0), 1.0); }", ""])
    labels = [lab for _, lab in sliders[:3]] + ["(not used)"] * (3 - len(sliders[:3]))
    credit = (head.get("CREDIT") or "").strip()
    credit = re.sub(r"^by\s+", "", credit, flags=re.I)
    slug = "isf-" + re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    return {"id": slug, "title": title, "sub": sub + (f" (ISF, {credit})" if credit else " (ISF)"), "params": labels, "source": src, "file": name + ".fs"}, None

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
