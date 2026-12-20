"""Makes the games' library cards, catalog/game-<id>.jpg (320 x 180), by playing each game for a few
seconds in a headless Firefox and taking a frame of it, drawn as a deck draws it (three-host.js) at 360
lines and scaled down. Run it again when a game's look changes, or for a new game (add it to SHOTS).

    python tools/game_cards.py [id ...]

Needs Firefox on PATH (`firefox`, or FIREFOX=/path/to/firefox). Nothing but the cards is written.
"""
import http.server, json, os, shutil, subprocess, sys, tempfile, threading, time, urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# per game: how many seconds it is played before the frame is taken, and its settings (the deck's
# params: genA..genC, g_<key>); a see-through setting is turned up, since a card has nothing behind it
SHOTS = {
    "demo": {"at": 5.5, "p": {}},
    "choose_character": {"at": 3.2, "p": {}},
    "skate": {"at": 12.0, "p": {"g_sky": 1}},
    "blunt_rotation": {"at": 5.5, "p": {"g_follow": 0.55}},
}

PAGE = """<!DOCTYPE html><html><body style="margin:0;background:#000">
<script type="importmap">{ "imports": { "three": "/vendor/three/three.module.js", "three/addons/": "/vendor/three/addons/" } }</script>
<script type="module">
const post = (path, body) => fetch(path, { method: 'POST', body });
window.onerror = (m, s, l) => post('/log', 'ERR ' + m + ' ' + s + ':' + l);
window.onunhandledrejection = (e) => post('/log', 'ERR ' + (e.reason && e.reason.stack || e.reason));
const q = new URLSearchParams(location.search), id = q.get('id'), at = Number(q.get('at')), p = { g_pLines: 360, genA: 0.5, genB: 0.5, genC: 0.5, ...JSON.parse(q.get('p')) };
try {
  const { createThreeView } = await import('/js/three-host.js');
  const { createSim } = await import('/games/' + id + '/sim.js');
  const v = createThreeView(id), sim = createSim(p);
  while (!v.ready && !v.failed) await new Promise((r) => setTimeout(r, 50));
  if (v.failed) throw new Error(v.failed);
  // played at 60 steps a second and drawn every one of them (some of a game's look, smoke and the like, moves by dt)
  for (let t = 0; t < at; t += 1 / 60) { sim.step(1 / 60, { stickX: 0, stickY: 0, throttle: 0.5, jog: 0, tempo: { bpm: 120, beat: null } }, p); v.render(sim.state(), 1 / 60, p, 16 / 9); }
  const out = document.createElement('canvas'); out.width = 320; out.height = 180;
  const c = out.getContext('2d'); c.fillStyle = '#000'; c.fillRect(0, 0, 320, 180);
  c.imageSmoothingQuality = 'high'; c.drawImage(v.canvas, 0, 0, 320, 180);
  await post('/card?id=' + id, await new Promise((r) => out.toBlob(r, 'image/jpeg', 0.86)));
} catch (e) { await post('/log', 'ERR ' + (e.stack || e)); }
await post('/log', 'DONE');
</script></body></html>"""

class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def log_message(self, *a): pass
    def do_GET(self):
        if self.path.startswith("/__card.html"):
            b = PAGE.encode(); self.send_response(200); self.send_header("Content-Type", "text/html"); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b); return
        return super().do_GET()
    def do_POST(self):
        body = self.rfile.read(int(self.headers.get("Content-Length", 0))); u = urllib.parse.urlparse(self.path)
        if u.path == "/card":
            gid = urllib.parse.parse_qs(u.query)["id"][0]
            if gid in SHOTS:
                path = os.path.join(ROOT, "catalog", f"game-{gid}.jpg")
                with open(path, "wb") as f: f.write(body)
                self.server.notes.append(f"wrote {os.path.relpath(path, ROOT)} ({len(body)} bytes)")
        elif u.path == "/log":
            self.server.notes.append(body.decode("utf-8", "replace"))
        self.send_response(200); self.end_headers()

def main():
    ids = sys.argv[1:] or list(SHOTS)
    unknown = [i for i in ids if i not in SHOTS]
    if unknown: sys.exit(f"no card settings for {', '.join(unknown)}: add them to SHOTS")
    firefox = os.environ.get("FIREFOX") or shutil.which("firefox")
    if not firefox: sys.exit("needs Firefox (on PATH, or FIREFOX=/path/to/firefox)")
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler); srv.notes = []
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    failed = False
    try:
        for gid in ids:
            srv.notes.clear()
            shot = SHOTS[gid]; q = urllib.parse.urlencode({"id": gid, "at": shot["at"], "p": json.dumps(shot["p"])})
            prof = tempfile.mkdtemp(prefix="game-cards-")
            ff = subprocess.Popen([firefox, "--headless", "--no-remote", "--profile", prof, "--window-size", "1280,720", f"http://127.0.0.1:{srv.server_port}/__card.html?{q}"],
                                  stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            try:
                for _ in range(240):
                    if "DONE" in srv.notes: break
                    time.sleep(0.5)
            finally:
                ff.terminate()
                try: ff.wait(timeout=10)
                except subprocess.TimeoutExpired: ff.kill()
                shutil.rmtree(prof, ignore_errors=True)
            notes = [n for n in srv.notes if n != "DONE"]
            ok = any(n.startswith("wrote ") for n in notes)
            failed |= not ok
            print(f"{gid}: " + ("; ".join(notes) if notes else "no answer from the page"))
    finally:
        srv.shutdown()
    sys.exit(1 if failed else 0)

if __name__ == "__main__":
    main()
