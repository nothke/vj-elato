"""A video source that cuts every connection short, and the server in front of it.

No browser. A local source serves one file with byte ranges but closes each connection after
150 kB, the way YouTube and a shaky venue network break long downloads. The proxy must still hand
the browser the whole file (and the whole of a range), and the cache must store a complete copy.

    python tests/flaky_source.py
"""
import hashlib, http.server, json, os, shutil, subprocess, sys, tempfile, threading, time, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_PORT, PORT, CUT = 8795, 8794, 150_000
DATA = os.urandom(700_000)
hits = []

class Flaky(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    def log_message(self, *a): pass
    def do_GET(self):
        a, b = 0, len(DATA) - 1
        rng = self.headers.get("Range")
        if rng:
            lo, hi = rng.split("=")[1].split("-")
            a = int(lo); b = int(hi) if hi else b
        hits.append((a, b))
        self.send_response(206 if rng else 200)
        self.send_header("Content-Type", "video/mp4")
        self.send_header("Content-Length", str(b - a + 1))
        if rng: self.send_header("Content-Range", f"bytes {a}-{b}/{len(DATA)}")
        self.end_headers()
        self.wfile.write(DATA[a:min(b + 1, a + CUT)]); self.wfile.flush()
        self.close_connection = True                 # hang up, however much was promised

def get(url, rng=None):
    req = urllib.request.Request(url, headers={"Range": rng} if rng else {})
    with urllib.request.urlopen(req, timeout=60) as r:
        out = b""
        while True:
            try: chunk = r.read(65536)
            except Exception: break
            if not chunk: break
            out += chunk
        return out

def main():
    tmp = tempfile.mkdtemp(prefix="vj-flaky-")
    src = http.server.ThreadingHTTPServer(("127.0.0.1", SRC_PORT), Flaky)
    threading.Thread(target=src.serve_forever, daemon=True).start()
    srv = subprocess.Popen([sys.executable, "-I", os.path.join(ROOT, "tools", "serve.py"), str(PORT), ROOT, "--no-browser",
                            "--library", tmp, "--cache-dir", os.path.join(tmp, "cache"), "--reserve-mb", "0"],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    failed = 0
    def check(name, ok, detail=""):
        nonlocal failed
        failed += not ok
        print(("  ok    " if ok else "  FAIL  ") + name + (f"  {detail}" if detail and not ok else ""))
    try:
        base = f"http://127.0.0.1:{PORT}"
        for _ in range(40):
            try: urllib.request.urlopen(base + "/proxy/info", timeout=1).read(); break
            except Exception: time.sleep(0.25)
        url = base + "/proxy?url=" + urllib.parse.quote(f"http://127.0.0.1:{SRC_PORT}/clip.mp4", safe="")
        whole = get(url)
        check("the proxy hands over the whole file from a source that cuts every connection", whole == DATA, f"{len(whole)} of {len(DATA)} bytes")
        part = get(url, "bytes=100000-499999")
        check("and the whole of a byte range", part == DATA[100000:500000], f"{len(part)} of 400000 bytes")
        stored = None
        for _ in range(60):
            for r, _d, fs in os.walk(os.path.join(tmp, "cache")):
                for f in fs:
                    if f.endswith(".mp4"): stored = os.path.join(r, f)
            if stored: break
            time.sleep(0.5)
        ok = bool(stored) and hashlib.sha1(open(stored, "rb").read()).digest() == hashlib.sha1(DATA).digest()
        check("the cache stores a complete copy, picking the download up where it broke", ok, json.dumps({"stored": stored, "requests": len(hits)}))
    finally:
        srv.terminate(); src.shutdown()
        try: srv.wait(5)
        except Exception: pass
        shutil.rmtree(tmp, ignore_errors=True)
    print("failed" if failed else "all passed")
    return 1 if failed else 0

if __name__ == "__main__":
    sys.exit(main())
