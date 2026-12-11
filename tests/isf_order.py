"""In what order to list an ISF generator's settings: by how much each changes the picture.

For every generator made from an ISF shader (isf/, tools/import_isf.py) a small still is drawn at
rest, and again with one setting at a time moved: a number to its lowest, middle and highest, a
switch flipped, every option of a choice, a colour inverted and made red, a point to its corners.
The furthest the picture gets from the one at rest, averaged over its pixels, is that setting's
score; the settings are written to isf/order.json with the most telling first. Run
tools/import_isf.py afterwards: it lists the settings in that order.

    python tests/isf_order.py

Needs installed Chrome and Playwright, like tests/e2e.py. A setting scores nothing when the
shader happens not to use it at rest (a colour of a mode that is off): it then comes last.
"""
import asyncio, json, os, subprocess, sys, time, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
PORT = 8798
CHROME_ARGS = ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"]

PROBE = """async () => {
  const { GENERATORS } = await import('./js/generators.js');
  const far = (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return s / (a.length / 4 * 3); };
  const inv = (hex) => '#' + (0xffffff ^ parseInt(hex.slice(1), 16)).toString(16).padStart(6, '0');
  const out = {};
  for (const g of GENERATORS.filter((x) => x.source)) {
    const rest = window.vjGen.px(g.id, {});
    if (!rest) { out[g.file] = null; continue; }
    const score = {};
    for (const e of g.extra) {
      const tries = e.type === 'float' ? [e.min, (e.min + e.max) / 2, e.max]
        : e.type === 'bool' ? [e.default ? 0 : 1]
        : e.type === 'long' ? e.values.slice(0, 8)
        : e.type === 'color' ? [inv(e.default), '#ff0000']
        : [[e.min[0], e.min[1]], [e.max[0], e.max[1]], [(e.min[0] + e.max[0]) / 2, (e.min[1] + e.max[1]) / 2]];
      score[e.key] = Math.max(0, ...tries.map((v) => far(rest, window.vjGen.px(g.id, { [e.key]: v }))));
    }
    out[g.file] = score;
  }
  return out;
}"""

async def browse():
    from playwright.async_api import async_playwright
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True, channel="chrome", args=CHROME_ARGS)
        try:
            page = await browser.new_page(viewport={"width": 1280, "height": 720})
            await page.goto(f"http://127.0.0.1:{PORT}/controller.html")
            await page.wait_for_function("window.vjGen && document.querySelectorAll('#results .card').length > 5", timeout=60000)
            return await page.evaluate(PROBE)
        finally:
            await browser.close()

def main():
    from watchdog import Watchdog, builds_running, other_browsers, take_lock
    if not take_lock(): sys.exit("another automated browser run of these tests is going on this machine; run the browser tests when it is done")
    if other_browsers(): sys.exit("another automated browser is running on this machine; run this when it is done")
    if os.environ.get("VJ_BUILD_OK") != "1" and builds_running(): sys.exit("a build or install is running on this machine; run this later")
    srv = subprocess.Popen([sys.executable, "-I", os.path.join(ROOT, "tools", "serve.py"), str(PORT), ROOT, "--no-browser", "--no-proxy"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(60):
            try: urllib.request.urlopen(f"http://127.0.0.1:{PORT}/index.html", timeout=1).read(); break
            except Exception: time.sleep(0.25)
        with Watchdog(deadline_s=240, max_mb=1500) as dog:
            scores = asyncio.run(browse())
        if dog.fired: sys.exit("the browser run was cut short: " + dog.fired)
    finally:
        srv.terminate()
        try: srv.wait(5)
        except Exception: pass
    order = {}
    for f, sc in sorted(scores.items()):
        if sc is None: print(f"{f}: did not draw"); continue
        keys = sorted(sc, key=lambda k: -sc[k])
        order[f] = keys
        print(f"{f}: " + ", ".join(f"{k} {sc[k]:.1f}" for k in keys))
    json.dump(order, open(os.path.join(ROOT, "isf", "order.json"), "w", encoding="utf-8", newline="\n"), indent=1)
    print(f"written to isf/order.json: {len(order)} generators")

if __name__ == "__main__":
    main()
