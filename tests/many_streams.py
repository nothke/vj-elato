"""More streams at once than a browser allows connections to one address.

A browser opens about six connections to one address, for all its tabs together. A video answered
in one go holds one for as long as it plays: the browser stops reading once it has buffered ahead,
and the answer stays open. Two decks in the player, in the preview and in a second player window
are six long streams: at the gig of 2026-12-05 nothing else loaded after that, not even a file from
the laptop's own cache, and the controller reported the server as gone. The server now hands a
video over in pieces, each a finished answer (PIECE in tools/serve.py).

Here a local source serves one long video (60 MB, two minutes) at full speed, and one page plays six of them
through the proxy for a minute, until the browser has buffered ahead and stopped reading. Then two
more are asked for: they must become playable, and a plain request to the server must be answered
at once. With `--piece-mb 0` (one answer per file, as it was) both fail.

    python tests/many_streams.py [--big file.mp4] [--piece-mb N]

The video is made with ffmpeg into tests/_out/big.mp4 (two minutes of a test pattern at a constant
4 Mbit/s) and deleted after the run; --keep leaves it there, --big uses another file. It has to be
longer than the 75 s it is played here plus the 20 s or so a browser reads ahead, so that no
stream ever comes to its end.
"""
import argparse, asyncio, http.server, os, shutil, subprocess, sys, tempfile, threading, time, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
SRC_PORT, PORT, FIRST, LATER = 8797, 8796, 6, 2
BIG = os.path.join(ROOT, "tests", "_out", "big.mp4")
CHROME_ARGS = ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"]
DATA = b""

class Source(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    def log_message(self, *a): pass
    def do_GET(self):
        a, b = 0, len(DATA) - 1
        rng = self.headers.get("Range")
        if rng:
            lo, hi = rng.split("=")[1].split("-")
            if lo == "": a = len(DATA) - int(hi)
            else: a = int(lo); b = min(int(hi), b) if hi else b
        self.send_response(206 if rng else 200)
        self.send_header("Content-Type", "video/mp4"); self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(b - a + 1))
        if rng: self.send_header("Content-Range", f"bytes {a}-{b}/{len(DATA)}")
        self.end_headers()
        try:
            for at in range(a, b + 1, 1_000_000): self.wfile.write(DATA[at:min(b + 1, at + 1_000_000)])
        except Exception: pass          # the other side hung up

PAGE_JS = """async ([urls, first, wait]) => {
  const make = (u) => { const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.width = 64; v.src = u; document.body.appendChild(v); v.play().catch(() => {}); return v; };
  const vids = urls.slice(0, first).map(make);          // the clips already on the decks
  await new Promise((r) => setTimeout(r, wait));
  const ahead = vids.map((v) => v.buffered.length ? Math.round(v.buffered.end(v.buffered.length - 1) - v.currentTime) : 0);
  for (const u of urls.slice(first)) vids.push(make(u));      // the loads that come later
  await new Promise((r) => setTimeout(r, 15000));
  const ready = vids.map((v) => v.readyState), played = vids.map((v) => Math.round(v.currentTime));
  const t0 = performance.now(); let answered = null;
  const ac = new AbortController(); const timer = setTimeout(() => ac.abort(), 8000);
  try { const r = await fetch('/proxy/info?probe=' + Date.now(), { cache: 'no-store', signal: ac.signal }); await r.text(); answered = Math.round(performance.now() - t0); } catch (e) { answered = null; }
  clearTimeout(timer);
  return { ready, played, answered, ahead };
}"""

async def browse(base, urls):
    from playwright.async_api import async_playwright
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True, channel="chrome", args=CHROME_ARGS)
        try:
            page = await browser.new_page(viewport={"width": 640, "height": 360})
            await page.goto(base + "/proxy/info")
            return await page.evaluate(PAGE_JS, [urls, FIRST, 60000])
        finally:
            await browser.close()

def big_file():
    if os.path.exists(BIG) and os.path.getsize(BIG) > 40e6: return BIG
    ff = shutil.which("ffmpeg") or next((p for p in ("C:/ffmpeg/bin/ffmpeg.exe",) if os.path.exists(p)), None)
    if not ff: sys.exit("no long video: pass --big <a video of a few hundred MB>, or install ffmpeg so one can be made")
    os.makedirs(os.path.dirname(BIG), exist_ok=True)
    print("making tests/_out/big.mp4 with ffmpeg (some seconds)")
    subprocess.run([ff, "-y", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc2=s=640x360:r=30", "-t", "120", "-c:v", "libx264", "-preset", "ultrafast",
                    "-pix_fmt", "yuv420p", "-b:v", "4M", "-minrate", "4M", "-maxrate", "4M", "-bufsize", "8M", "-x264-params", "nal-hrd=cbr:force-cfr=1",
                    "-g", "60", "-movflags", "+faststart", BIG], check=True)
    return BIG

def main():
    global DATA
    from watchdog import Watchdog, builds_running, other_browsers, take_lock
    if not take_lock(): sys.exit("another automated browser run of these tests is going on this machine; run the browser tests when it is done")
    if other_browsers(): sys.exit("another automated browser is running on this machine; run the browser tests when it is done")
    ap = argparse.ArgumentParser(); ap.add_argument("--big"); ap.add_argument("--piece-mb"); ap.add_argument("--keep", action="store_true"); a = ap.parse_args()
    if os.environ.get("VJ_BUILD_OK") != "1" and builds_running(): sys.exit("a build or install is running on this machine; run the browser tests later")
    clip = a.big or big_file()
    DATA = open(clip, "rb").read()
    print(f"video: {clip} ({len(DATA) / 1e6:.0f} MB)")
    tmp = tempfile.mkdtemp(prefix="vj-streams-")
    src = http.server.ThreadingHTTPServer(("127.0.0.1", SRC_PORT), Source)
    threading.Thread(target=src.serve_forever, daemon=True).start()
    srv = subprocess.Popen([sys.executable, "-I", os.path.join(ROOT, "tools", "serve.py"), str(PORT), ROOT, "--no-browser", "--no-cache",
                            "--library", tmp, "--reserve-mb", "0", *(["--piece-mb", a.piece_mb] if a.piece_mb else [])],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    failed = 0
    def check(name, ok, detail=""):
        nonlocal failed
        failed += not ok
        print(("  ok    " if ok else "  FAIL  ") + name + (f"  {detail}" if detail else ""))
    try:
        base = f"http://127.0.0.1:{PORT}"
        for _ in range(40):
            try: urllib.request.urlopen(base + "/proxy/info", timeout=1).read(); break
            except Exception: time.sleep(0.25)
        urls = [base + "/proxy?url=" + urllib.parse.quote(f"http://127.0.0.1:{SRC_PORT}/clip{i}.mp4", safe="") for i in range(FIRST + LATER)]
        with Watchdog(deadline_s=200, max_mb=1500) as dog:
            res = asyncio.run(browse(base, urls))
        if dog.fired: check("the browser run finished inside its limits", False, dog.fired)
        print(f"  the first {FIRST} had buffered {res['ahead']} s ahead when the other {LATER} were asked for")
        check(f"the first {FIRST} played on through the minute", all(t >= 50 for t in res["played"][:FIRST]), f"at {res['played'][:FIRST]} s")
        playable = sum(r >= 3 for r in res["ready"][FIRST:])
        check(f"the {LATER} asked for later become playable", playable == LATER, f"readyState {res['ready'][FIRST:]}")
        check("the server still answers a plain request at once", res["answered"] is not None and res["answered"] < 2000, "no answer in 8 s" if res["answered"] is None else f"{res['answered']} ms")
    finally:
        srv.terminate(); src.shutdown()
        try: srv.wait(5)
        except Exception: pass
        shutil.rmtree(tmp, ignore_errors=True)
        if not a.big and not a.keep and os.path.exists(BIG): os.remove(BIG)
    print("failed" if failed else "all passed")
    return 1 if failed else 0

if __name__ == "__main__":
    sys.exit(main())
