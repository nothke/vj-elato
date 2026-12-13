"""Stills of the MilkDrop presets, for their cards in the library.

Drawing a preset takes the whole Butterchurn library and some megabytes a preset, which is why the
controller page never loads it; so the cards' pictures are made here, once, and shipped as plain
images. One instance goes through every preset of vendor/butterchurn/butterchurnPresetsMinimal.min.js:
each is drawn for fourteen seconds of its own time with a made-up beat, and the best moment of it
(most of the frame lit, in colour, not burnt out) is saved as vendor/butterchurn/thumbs/<number>.jpg (320 x 180), numbered as in js/milkdrop-presets.js.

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
  // A preset is a picture that never stays the same, and some are dark or nearly empty for seconds at a time: the last
  // frame of six seconds gave two all but black cards. So each runs for fourteen seconds and the still is the best of
  // some forty moments from the third second on: the one with most of the frame lit, in colour, with light and dark
  // and shapes in it, and not burnt out. (A still has to be taken in the same task as its render: once the page has shown a WebGL
  // picture it is cleared.)
  const probe = document.createElement('canvas'); probe.width = 64; probe.height = 36;
  const pc = probe.getContext('2d', { willReadFrequently: true });
  const score = () => {
    pc.drawImage(cv, 0, 0, 64, 36);
    const d = pc.getImageData(0, 0, 64, 36).data, n = 64 * 36;
    let lit = 0, burnt = 0, sat = 0, sum = 0, sq = 0, edge = 0, last = 0;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255, l = 0.3 * r + 0.59 * g + 0.11 * b, mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      if (l > 0.1) lit++; if (l > 0.93) burnt++;
      sat += mx - mn; sum += l; sq += l * l;
      if ((i / 4) % 64) edge += Math.abs(l - last);          // shapes: how much the brightness changes from one pixel to the next along a row
      last = l;
    }
    const mean = sum / n, dev = Math.sqrt(Math.max(0, sq / n - mean * mean));
    return 0.7 * (lit / n) + 0.8 * (sat / n) + 1.2 * Math.min(dev, 0.3) + 6 * Math.min(edge / n, 0.1) - 1.5 * (burnt / n) - (lit / n < 0.3 ? 0.6 : 0);          // a lit haze with nothing in it scored best without the shapes
  };
  const out = [];
  for (const name of names) {
    viz.loadPreset(presets[name], 0);
    let best = null, bestScore = -1e9, bestAt = 0;
    for (let f = 0; f < 420; f++) {          // thirty frames a second; a bass note twice a second, a higher one on the off-beat, some hiss
      const a = new Uint8Array(1024), beat = Math.pow(1 - (f / 15 % 1), 3), off = Math.pow(1 - ((f + 7) / 15 % 1), 4);
      for (let i = 0; i < 1024; i++) a[i] = 128 + 85 * beat * Math.sin(i * 0.05) + 25 * off * Math.sin(i * 0.9) + 12 * (Math.random() - 0.5);
      viz.render({ audioLevels: { timeByteArray: a, timeByteArrayL: a, timeByteArrayR: a }, elapsedTime: 1 / 30 });
      if (f >= 90 && f % 8 === 0) {
        const sc = score();
        if (sc > bestScore) { bestScore = sc; best = cv.toDataURL('image/jpeg', 0.82); bestAt = f; }
        await new Promise((r) => setTimeout(r, 0));          // let the page breathe, after the still is safely taken
      }
    }
    out.push([name, best, Math.round(bestScore * 100) / 100, bestAt]);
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
        with Watchdog(deadline_s=420, max_mb=1500) as dog:
            shots = asyncio.run(browse())
        if dog.fired: sys.exit("the browser run was cut short: " + dog.fired)
    finally:
        srv.terminate()
        try: srv.wait(5)
        except Exception: pass
    os.makedirs(OUT, exist_ok=True)
    total = 0
    for i, (name, url, sc, at) in enumerate(shots):
        print(f"  {i:2d}  score {sc:5.2f}  at {at / 30:4.1f} s  {name[:60]}")
        data = base64.b64decode(url.split(",", 1)[1]); total += len(data)
        open(os.path.join(OUT, f"{i}.jpg"), "wb").write(data)
    print(f"{len(shots)} stills written to vendor/butterchurn/thumbs ({total / 1000:.0f} kB)")

if __name__ == "__main__":
    main()
