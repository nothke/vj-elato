"""Stills of the MilkDrop presets, for their cards in the library.

Drawing a preset takes the whole Butterchurn library and some megabytes a preset, which is why the
controller page never loads it; so the cards' pictures are made here, once, and shipped as plain
images. One instance goes through every preset of vendor/butterchurn/butterchurnPresetsMinimal.min.js:
each is drawn for six seconds of its own time with a made-up bass pulse, and the last frame is
saved as vendor/butterchurn/thumbs/<number>.jpg (320 x 180), numbered as in js/milkdrop-presets.js.

    python tests/milk_thumbs.py

Run it again when the preset pack changes. A still is one moment of a picture that never stays the
same: a hint of the preset, not a preview.
"""
import asyncio, base64, os, subprocess, sys, time, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
PORT = 8798
OUT = os.path.join(ROOT, "vendor", "butterchurn", "thumbs")
CHROME_ARGS = ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"]

DRAW = """async () => {
  const add = (src) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
  await add('vendor/butterchurn/butterchurn.min.js'); await add('vendor/butterchurn/butterchurnPresetsMinimal.min.js');
  const bc = window.butterchurn.default || window.butterchurn, pack = window.butterchurnPresetsMinimal.default || window.butterchurnPresetsMinimal;
  const presets = pack.getPresets(), names = Object.keys(presets);
  const cv = document.createElement('canvas'); cv.width = 320; cv.height = 180; document.body.appendChild(cv);
  const viz = bc.createVisualizer(new OfflineAudioContext(1, 1024, 44100), cv, { width: 320, height: 180, pixelRatio: 1 });
  const out = [];
  for (const name of names) {
    viz.loadPreset(presets[name], 0);
    for (let f = 0; f < 180; f++) {          // six seconds at thirty frames a second, a bass note pulsing twice a second under some hiss
      const a = new Uint8Array(1024), beat = Math.pow(1 - (f / 15 % 1), 3);
      for (let i = 0; i < 1024; i++) a[i] = 128 + 90 * beat * Math.sin(i * 0.05) + 12 * (Math.random() - 0.5);
      viz.render({ audioLevels: { timeByteArray: a, timeByteArrayL: a, timeByteArrayR: a }, elapsedTime: 1 / 30 });
      if (f % 30 === 29 && f < 179) await new Promise((r) => setTimeout(r, 0));          // let the page breathe, but not after the last frame: once the page has shown a WebGL picture it is cleared, and the still would be black
    }
    out.push([name, cv.toDataURL('image/jpeg', 0.82)]);
  }
  return out;
}"""

async def browse():
    from playwright.async_api import async_playwright
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True, channel="chrome", args=CHROME_ARGS)
        try:
            page = await browser.new_page(viewport={"width": 640, "height": 360})
            await page.goto(f"http://127.0.0.1:{PORT}/index.html")
            return await page.evaluate(DRAW)
        finally:
            await browser.close()

def main():
    from watchdog import Watchdog, builds_running, other_browsers, take_lock
    if not take_lock(): sys.exit("another automated browser run of these tests is going on this machine; run this when it is done")
    if other_browsers(): sys.exit("another automated browser is running on this machine; run this when it is done")
    if os.environ.get("VJ_BUILD_OK") != "1" and builds_running(): sys.exit("a build or install is running on this machine; run this later")
    srv = subprocess.Popen([sys.executable, "-I", os.path.join(ROOT, "tools", "serve.py"), str(PORT), ROOT, "--no-browser", "--no-proxy"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(60):
            try: urllib.request.urlopen(f"http://127.0.0.1:{PORT}/index.html", timeout=1).read(); break
            except Exception: time.sleep(0.25)
        with Watchdog(deadline_s=300, max_mb=1500) as dog:
            shots = asyncio.run(browse())
        if dog.fired: sys.exit("the browser run was cut short: " + dog.fired)
    finally:
        srv.terminate()
        try: srv.wait(5)
        except Exception: pass
    os.makedirs(OUT, exist_ok=True)
    total = 0
    for i, (name, url) in enumerate(shots):
        data = base64.b64decode(url.split(",", 1)[1]); total += len(data)
        open(os.path.join(OUT, f"{i}.jpg"), "wb").write(data)
    print(f"{len(shots)} stills written to vendor/butterchurn/thumbs ({total / 1000:.0f} kB)")

if __name__ == "__main__":
    main()
