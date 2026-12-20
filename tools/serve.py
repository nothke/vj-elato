"""VJ Elato local server: static files with byte ranges, plus a video proxy with a cache.

usage: python serve.py [port] [folder] [--no-browser] [--cache-gb N] [--reserve-mb N] [--cache-dir DIR] [--no-cache] [--no-proxy]
                       [--yt-max 720|1080] [--no-adapt] [--home DIR] [--library DIR]
  default folder: the one this file is in

Layout: everything lives in the tool's own folder, wherever that is and whatever it is called:
  <home>/clips         your clips, in any folders; the library the controller lists
  <home>/clips/cache   streams the proxy has fetched
  <home>/logs          session logs
<home> is the folder this file is in, or --home when the launcher has copied the tool off a
removable drive and runs it from the laptop. --library points the library at another folder.

Why a proxy: the browser may display a video from any host, but WebGL may only read
pixels from a same-origin or CORS-enabled source, and neither Destockd's CDN nor
archive.org's storage nodes send CORS headers. Served through this proxy the video is
same-origin, so the player can run it through the full effect chain.

  GET  /proxy?url=<encoded video url>   streams the video (Range requests are passed
                                         upstream); served from the cache once complete
  GET  /proxy/info                       {proxy, cache:{used, cap, count, ...}, fetchOnPlay}
  GET  /proxy/list                       cache entries (url -> file relative to the stick root)
  POST /proxy/settings  {"fetchOnPlay": bool}
  POST /proxy/clear
  GET  /proxy/resolve?url=<youtube or vimeo url>  {id, title, duration, thumbnail} via yt-dlp, or {error}
  GET  /proxy/search?q=<text or playlist/channel url>&n=20   YouTube results via yt-dlp (flat, fast)
  GET  /stick/index                      the stick's clips, thumbnails, Destockd index, collections, cache
  GET  /stick/<path>                     a file on the stick (byte ranges supported)
  POST /stick/collections {"collections": {...}}   writes vj-elato-collections.json on the stick

YouTube: a watch URL given to /proxy is resolved with yt-dlp (yt-dlp.exe next to this file,
or on PATH) to a direct H.264 video stream, which is then proxied and cached like any other
URL, keyed by the video id so the short-lived stream address never creates duplicates.
The stream is video-only; the player is muted anyway. The rendition follows the link: the
server learns each host's throughput from its cache downloads (and a 2.5 s probe on the
first YouTube resolve) and picks the highest H.264 rendition up to --yt-max whose bitrate
is at most half of it; --no-adapt always takes the best. /proxy/info reports the speeds.

The cache lives in <library>/cache, capped at
--cache-gb (default 2) and never eating into --reserve-mb (default 500) of free space.
With fetch-on-play, the first play of a stream also downloads the whole file in the
background; a file is listed as cached only once complete. Least recently used clips
are removed to make room. Only files this proxy wrote are ever deleted.
"""
import hashlib, http.client, json, os, re, shutil, ssl, subprocess, sys, threading, time, urllib.error, urllib.parse, urllib.request, webbrowser
from concurrent.futures import ThreadPoolExecutor
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

VALUE_FLAGS = {"--cache-gb", "--reserve-mb", "--cache-dir", "--yt-max", "--fake-speed", "--home", "--library", "--stick", "--unplug-flag"}
ARGS, _skip = [], False                      # positionals: port, folder; values of flags are not positionals
for _a in sys.argv[1:]:
    if _skip: _skip = False; continue
    if _a.startswith("--"): _skip = _a in VALUE_FLAGS; continue
    ARGS.append(_a)
def opt(name, default):
    if name in sys.argv:
        i = sys.argv.index(name); return sys.argv[i + 1] if i + 1 < len(sys.argv) else default
    return default
ROOT = os.path.abspath(ARGS[1]) if len(ARGS) > 1 else os.path.dirname(os.path.abspath(__file__))
PORT = int(ARGS[0]) if ARGS else 8765
OPEN = "--no-browser" not in sys.argv
# HOME is the folder the user unpacked: clips, cache and logs live in it. It is ROOT, unless the
# launcher copied the tool off a removable drive and runs this copy (STAGED), so that pulling the
# drive cannot kill the server. STICK is the library, <home>/clips: in the staged case it may
# vanish and come back, see stick_present(). (The name is from when the tool only ran from a
# USB stick; --stick is still read as --library.)
HOME = os.path.abspath(opt("--home", "")) if opt("--home", "") else ROOT
STAGED = os.path.normcase(HOME) != os.path.normcase(ROOT)
_lib = opt("--library", "") or opt("--stick", "")
STICK = os.path.abspath(_lib) if _lib else os.path.join(HOME, "clips")
def user_data_dir():
    if os.name == "nt": base = os.environ.get("LOCALAPPDATA") or os.path.expanduser("~")
    elif sys.platform == "darwin": base = os.path.expanduser("~/Library/Application Support")
    else: base = os.environ.get("XDG_DATA_HOME") or os.path.expanduser("~/.local/share")
    return os.path.join(base, "vj-elato")
def can_write(folder):
    """True if a file can be created in folder (made if missing): os.access lies on Windows."""
    try:
        os.makedirs(folder, exist_ok=True)
        probe = os.path.join(folder, f".write-test-{os.getpid()}")
        open(probe, "w").close(); os.remove(probe)
        return True
    except OSError: return False
if os.path.isdir(HOME) and not _lib:
    try: os.makedirs(STICK, exist_ok=True)       # a fresh copy: the place to put clips
    except OSError: pass
UNPLUG_FLAG = opt("--unplug-flag", "")          # tests: while this file exists the stick counts as absent

_stick_state = {"present": None}
def stick_present():
    if UNPLUG_FLAG and os.path.exists(UNPLUG_FLAG): present = False
    else:
        try: present = os.path.isdir(STICK)
        except OSError: present = False
    if _stick_state["present"] is not None and present != _stick_state["present"]:
        _stick_state["present"] = present
        logev("warn" if not present else "info", "stick", "stick removed" if not present else "stick back")
    _stick_state["present"] = present
    return present
CACHE_DIR = os.path.abspath(opt("--cache-dir", os.path.join(STICK, "cache")))
CACHE_CAP = int(float(opt("--cache-gb", "2")) * 1e9)
RESERVE = int(float(opt("--reserve-mb", "500")) * 1e6)
CACHE_ON = "--no-cache" not in sys.argv
# Unpacked somewhere that cannot be written (a read-only share, Program Files): no cache, and the
# log goes to the user's own data folder. A library that is merely absent right now is not that.
READ_ONLY = os.path.isdir(STICK) and not can_write(STICK)
if READ_ONLY and not opt("--cache-dir", ""): CACHE_ON = False
# A video is handed to the browser in pieces of this size, each a finished answer. A browser opens
# about six connections to one address for all its tabs, and a video answered in one go holds one
# for as long as it plays (the browser stops reading once it has buffered ahead, and the answer
# stays open). Six long clips, two decks in the player, the preview and a second player, and
# nothing else got through: not a new clip, not a cached file, not the controller's own check
# (the gig of 2026-12-05; tests/many_streams.py). 0 = one answer for the whole file, as before.
PIECE = int(float(opt("--piece-mb", "4")) * 1e6)
def piece_range(rng):
    """The Range to answer for the browser's Range: an open-ended one ("from here on") is cut to one piece."""
    m = re.match(r"bytes=(\d+)-$", rng or "")
    return f"bytes={m[1]}-{int(m[1]) + PIECE - 1}" if m and PIECE else rng
SCENES_FILE = "vj-elato-scenes.json"
MIDI_PREFIX = "vj-elato-midi-"                 # + a controller's name: a device file from the guided setup
PROXY_ON = "--no-proxy" not in sys.argv          # off = behave like plain static hosting (GitHub Pages)
UA = "vj-elato local proxy"
CHUNK = 256 * 1024

# ---------- upstream ----------
_ssl_ctx = None
def ssl_context():
    """Verified TLS; if the local certificate store is unusable (it is on some Windows
    machines) fall back to unverified with a warning, since this only fetches public video."""
    global _ssl_ctx
    if _ssl_ctx is None:
        try:
            ctx = ssl.create_default_context()
            ctx.load_default_certs()
            _ssl_ctx = ctx
        except Exception as e:
            print(f"  warning: TLS verification unavailable ({e}); fetching without verification")
            _ssl_ctx = ssl._create_unverified_context()
    return _ssl_ctx

def upstream(url, rng=None, method="GET"):
    if not re.match(r"^https?://", url): raise ValueError("only http(s) urls")
    req = urllib.request.Request(url, method=method, headers={"User-Agent": UA, **({"Range": rng} if rng else {})})
    return urllib.request.urlopen(req, timeout=30, context=ssl_context())

def upstream_size(url):
    try:
        with upstream(url, "bytes=0-0") as r:
            cr = r.headers.get("Content-Range")
            if cr and "/" in cr: return int(cr.rsplit("/", 1)[1])
            cl = r.headers.get("Content-Length")
            return int(cl) if cl and r.status == 200 else None
    except Exception:
        return None

def download(source, f, size, progress=None):
    """Write the whole of `source` into the open file `f` and return the bytes written. A
    connection that breaks or runs dry before `size` bytes is picked up with a Range request
    where it left off: YouTube and a shaky venue network both cut long downloads short, and a
    read at the end of a cut stream returns nothing instead of failing."""
    got = stuck = 0
    for _ in range(12):
        before, err = got, None
        try:
            with upstream(source, f"bytes={got}-" if got else None) as r:
                if got and r.status != 206: raise OSError("the source does not resume a download")
                while True:
                    chunk = r.read(CHUNK)
                    if not chunk: break
                    f.write(chunk); got += len(chunk)
                    if progress: progress(got)
        except urllib.error.HTTPError: raise          # the source answered: asking again changes nothing
        except (OSError, http.client.HTTPException) as e: err = e
        if not size:
            if err: raise err
            return got
        if got >= size: return got
        stuck = 0 if got > before else stuck + 1
        if stuck >= 3:
            if err: raise err
            return got
        time.sleep(1)
    return got

# ---------- link speed ----------
# Throughput per upstream host group, learned from the cache's full-speed downloads and from
# short probes. Pass-through streaming is not used: the browser reads a video only as fast
# as it buffers, so that would measure consumption, not the link.
def host_group(url):
    h = (urllib.parse.urlparse(url).hostname or "").lower()
    if h.endswith("googlevideo.com") or h.endswith("youtube.com"): return "youtube"
    if h.endswith("vimeocdn.com") or h.endswith("vimeo.com"): return "vimeo"
    if h.endswith("archive.org"): return "archive.org"
    return h

class Speed:
    def __init__(self):
        self.bps = {}                        # group -> bytes per second, exponentially smoothed
        self.lock = threading.Lock()
        for spec in opt("--fake-speed", "").split(","):     # tests: --fake-speed youtube=1.5,archive.org=0.8 (Mbps)
            if "=" in spec:
                g, mbps = spec.split("="); self.bps[g.strip()] = float(mbps) * 1e6 / 8
        self.fake = bool(self.bps)
    def record(self, url, nbytes, seconds):
        if self.fake or nbytes < 400_000 or seconds < 0.4: return
        g = host_group(url); v = nbytes / seconds
        with self.lock:
            old = self.bps.get(g)
            self.bps[g] = v if old is None else old * 0.6 + v * 0.4
    def get(self, url):
        return self.bps.get(host_group(url))
    def mbps(self):
        return {g: round(v * 8 / 1e6, 2) for g, v in self.bps.items()}
    def probe(self, url, seconds=2.5):
        """Download from url for a few seconds and record the rate; returns bytes/s or None."""
        if self.fake: return self.get(url)
        try:
            t0 = time.time(); got = 0
            with upstream(url) as r:
                while time.time() - t0 < seconds:
                    chunk = r.read(CHUNK)
                    if not chunk: break
                    got += len(chunk)
            el = time.time() - t0
            self.record(url, got, el)
            return got / el if el > 0 else None
        except Exception as e:
            logev("warn", "speed.probe", f"probe failed: {e}"); return None

speed = Speed()
ADAPT = "--no-adapt" not in sys.argv

# ---------- YouTube via yt-dlp ----------
YT_RE = re.compile(r"^(https?://)?(www\.|m\.)?(youtube\.com/(watch\?.*v=|shorts/|live/|embed/)|youtu\.be/)([A-Za-z0-9_-]{11})")
YT_MAX = int(opt("--yt-max", "1080"))        # hard ceiling on height
STALL_MARGIN = 2.0                           # a rendition is "safe" when the link delivers 2x its bitrate

def youtube_id(url):
    m = YT_RE.match(url or "")
    return m.group(5) if m else None

def find_ytdlp():
    """The command that runs yt-dlp, as a list, or None. Next to this file: yt-dlp.exe on Windows;
    elsewhere the plain "yt-dlp" file, which is a Python zip and runs on this Python whatever its
    file mode says (a zip unpacked carelessly loses the executable bit)."""
    if os.name == "nt":
        local = os.path.join(ROOT, "yt-dlp.exe")
        if os.path.isfile(local): return [local]
    else:
        local = os.path.join(ROOT, "yt-dlp")
        if os.path.isfile(local): return [sys.executable, local]
    found = shutil.which("yt-dlp")
    return [found] if found else None

YTDLP = find_ytdlp()
_yt_cache, _yt_lock = {}, threading.Lock()        # id -> (info json, time)

# Videos YouTube only plays to a signed-in visitor. yt-dlp here never is one, so these can never
# play: they are remembered (in the library folder, so across runs) and marked in search results,
# where the controller shows them greyed out instead of letting a load fail again.
YT_BLOCKED_FILE = "vj-elato-youtube-unplayable.json"
_yt_blocked = None
def yt_blocked():
    global _yt_blocked
    if _yt_blocked is None:
        try: _yt_blocked = dict(json.load(open(os.path.join(STICK, YT_BLOCKED_FILE), encoding="utf-8")))
        except Exception: _yt_blocked = {}
    return _yt_blocked
def yt_block_reason(msg):
    m = msg.lower()
    if "confirm your age" in m or "age-restricted" in m or "inappropriate for some users" in m: return "age-restricted"
    if "private video" in m: return "private"
    if "members-only" in m or "members only" in m or "join this channel" in m: return "members only"
    return None
def yt_blocked_error(reason):
    return {"error": f"{reason}: YouTube only plays this to a signed-in visitor, so it cannot be loaded", "blocked": reason}

def yt_info(vid):
    with _yt_lock:
        hit = _yt_cache.get(vid)
        if hit and time.time() - hit[1] < 3600: return hit[0]
        if vid in yt_blocked(): return yt_blocked_error(yt_blocked()[vid])
    cmd = [*YTDLP, "--no-playlist", "--no-warnings", "-J", f"https://www.youtube.com/watch?v={vid}"]
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=150)
    except subprocess.TimeoutExpired:
        return {"error": "yt-dlp timed out"}
    if r.returncode != 0 or not r.stdout.strip():
        msg = (r.stderr or "").strip().splitlines()
        reason = yt_block_reason(r.stderr or "")
        if reason:
            with _yt_lock:
                yt_blocked()[vid] = reason
                try:
                    if stick_present(): json.dump(yt_blocked(), open(os.path.join(STICK, YT_BLOCKED_FILE), "w", encoding="utf-8"), indent=1)
                except OSError: pass
            logev("warn", "youtube.blocked", f"{vid}: {reason}, will not be tried again")
            return yt_blocked_error(reason)
        return {"error": (msg[-1] if msg else "yt-dlp failed")[:200]}
    try: info = json.loads(r.stdout)
    except Exception: return {"error": "yt-dlp returned no JSON"}
    with _yt_lock: _yt_cache[vid] = (info, time.time())
    return info

def yt_candidates(info):
    """H.264 mp4 renditions up to YT_MAX, best first: 1080p30, 720p30, then 720p60 before 1080p60
    (60 fps buys nothing for a VJ set and doubles the file), then the rest by height."""
    out = []
    for f in info.get("formats", []):
        if not f.get("url") or f.get("ext") != "mp4": continue
        if not str(f.get("vcodec", "")).startswith("avc1"): continue
        h = f.get("height") or 0
        if not h or h > YT_MAX: continue
        out.append({"id": f.get("format_id"), "height": h, "fps": f.get("fps") or 30, "tbr": f.get("tbr") or 0,
                    "url": f["url"], "video_only": f.get("acodec") in (None, "none")})
    def rank(f):
        h, hi = f["height"], f["fps"] > 30
        if h == 1080 and not hi: return 0
        if h == 720 and not hi: return 1
        if h == 720: return 2
        if h == 1080: return 3
        return 4
    out.sort(key=lambda f: (rank(f), -f["height"], f["fps"] > 30, f["tbr"]))
    return out

def yt_pick(cands):
    """The best rendition the link can carry with margin; the smallest one if nothing fits."""
    if not cands: return None, None
    bps = speed.get(cands[0]["url"])
    if not ADAPT or not bps:
        if ADAPT and not bps:
            bps = speed.probe(cands[0]["url"])
        if not bps: return cands[0], None
    for f in cands:
        if f["tbr"] * 1000 * STALL_MARGIN <= bps * 8: return f, bps
    return cands[-1], bps

def resolve_youtube(url):
    """{id, title, duration, thumbnail, height, fps, tbr, speedMbps, stall, url (stream), key} or {error}."""
    vid = youtube_id(url)
    if not vid: return {"error": "not a YouTube url"}
    if not YTDLP: return {"error": "yt-dlp not found: put yt-dlp (yt-dlp.exe on Windows) next to serve.py or install it"}
    info = yt_info(vid)
    if "error" in info: return info
    cands = yt_candidates(info)
    chosen, bps = yt_pick(cands)
    if not chosen: return {"error": "no H.264 mp4 rendition"}
    return {"id": vid, "title": info.get("title") or vid, "duration": info.get("duration"),
            "thumbnail": info.get("thumbnail") or "", "height": chosen["height"], "fps": chosen["fps"], "tbr": chosen["tbr"],
            "formatId": chosen["id"], "speedMbps": round(bps * 8 / 1e6, 2) if bps else None,
            "stall": bool(bps and chosen["tbr"] * 1000 * STALL_MARGIN > bps * 8),
            "segments": sponsorblock(vid),
            "url": chosen["url"], "key": f"https://www.youtube.com/watch?v={vid}"}

# YouTube search and listing: yt-dlp's flat mode returns ids, titles, durations and
# thumbnails without resolving each video. A playlist or channel URL lists its videos.
_search_cache = {}
def youtube_search(q, n=20):
    if not YTDLP: return {"error": "yt-dlp not found"}
    key = (q, n)
    hit = _search_cache.get(key)
    if hit and time.time() - hit[1] < 600: return yt_mark(hit[0])
    if re.match(r"^(https?://)?(www\.|player\.)?vimeo\.com/", q):
        out = vimeo_list(q if q.startswith("http") else "https://" + q)
        if out.get("entries"): _search_cache[key] = (out, time.time())
        return out
    words = not re.match(r"^https?://", q)
    d = yt_flat(f"ytsearch{n}:{q}" if words else q, n)
    if "error" in d: return d
    # For some words YouTube's search answers in a form yt-dlp reads as nothing found ("mcbaise",
    # 2026-12: no results, while the results page sorted by views lists twenty). So an empty
    # search is asked once more that way; what comes back also holds mixes and channels, dropped below.
    if words and not d.get("entries"):
        again = yt_flat("https://www.youtube.com/results?search_query=" + urllib.parse.quote_plus(q) + "&sp=CAM%3D", n)
        if again.get("entries"):
            d = again; logev("info", "youtube.search", f"\"{q[:60]}\": the plain search found nothing, the results page did")
    entries = []
    # a playlist (a search, a channel) lists its videos, and may list none; only an answer that is itself one video stands for itself
    for e in (d.get("entries") or []) if d.get("_type") == "playlist" or "entries" in d else ([d] if d.get("id") else []):
        if not e or not re.fullmatch(r"[\w-]{11}", e.get("id") or ""): continue          # a video id; not a mix, a channel or a playlist
        thumbs = e.get("thumbnails") or []
        thumb = e.get("thumbnail") or (thumbs[-1]["url"] if thumbs else f"https://i.ytimg.com/vi/{e['id']}/hqdefault.jpg")
        entries.append({"id": e["id"], "title": e.get("title") or e["id"], "duration": e.get("duration"),
                        "channel": e.get("channel") or e.get("uploader") or "", "views": e.get("view_count"), "thumb": thumb})
    out = {"query": q, "entries": entries}
    if entries: _search_cache[key] = (out, time.time())          # nothing found is not remembered: it may be a passing fault
    return yt_mark(out)
def yt_flat(target, n, timeout=90):
    """yt-dlp's flat listing of a search, a playlist, a channel or one video, as its JSON; or {"error": ...}."""
    cmd = [*YTDLP, "--flat-playlist", "--no-warnings", "--playlist-end", str(n), "-J", target]
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=timeout)
    except subprocess.TimeoutExpired:
        return {"error": "yt-dlp timed out"}
    if r.returncode != 0 or not r.stdout.strip():
        msg = (r.stderr or "").strip().splitlines()
        return {"error": (msg[-1] if msg else "search failed")[:200]}
    try: return json.loads(r.stdout)
    except Exception: return {"error": "no JSON from yt-dlp"}
def yt_mark(out):
    """Search results with the videos known not to play marked `blocked` (the search itself does not tell)."""
    known = yt_blocked()
    for e in out["entries"]:
        if e["id"] in known: e["blocked"] = known[e["id"]]
    return out

# ---------- Vimeo via yt-dlp ----------
# A video is asked for at its embed address (player.vimeo.com): the page address needs a signed-in
# visitor in yt-dlp (2026-12), the embed one does not, and it lists plain MP4 files. A channel, a
# user or a showcase is listed flat like a YouTube playlist. There is no search.
VIMEO_RE = re.compile(r"^(https?://)?(www\.|player\.)?vimeo\.com/(?:channels/[\w-]+/|groups/[\w-]+/videos/|album/\d+/video/|showcase/\d+/video/|video/)?(\d{5,})(?:/([0-9a-f]{6,}))?(?:[?#]|/?$)")
def vimeo_id(url):
    """"<number>" or "<number>/<hash>" (an unlisted video carries a hash), or None."""
    m = VIMEO_RE.match(url or "")
    if not m: return None
    h = m.group(4) or (re.search(r"[?&]h=([0-9a-f]{6,})", url) or [None, None])[1]
    return m.group(3) + ("/" + h if h else "")
def ytdlp_site(url):
    """Which of the sites read through yt-dlp a video address belongs to: "youtube", "vimeo" or None."""
    return "youtube" if youtube_id(url) else "vimeo" if vimeo_id(url) else None

# The embed page wants to know which page it is embedded in: without a referer Vimeo answers 403 (seen from 2026-12-19;
# four days before it did not ask). An owner may allow a video to be embedded on chosen sites only; then any other
# referer gets 401. So each of these is tried in turn: Vimeo's own, then the site of the one channel the tool lists
# (beeple's, whose older loops are limited to it). A video limited to some other site cannot be had; nor can any
# video with an old yt-dlp, which gets 401 whatever is sent.
VIMEO_REFERERS = ["https://vimeo.com/", "https://www.beeple-crap.com/"]
def vimeo_error(msg):
    if "impersonat" in msg.lower(): return "Vimeo refused this copy of yt-dlp; it needs a recent one (the yt-dlp that comes with the tool's zip works)"
    if "401" in msg: return "Vimeo will not hand this video out: its owner limits where it may be shown (or this yt-dlp is too old for Vimeo)"
    return msg[:200]
def vimeo_info(vid):
    key = "vimeo:" + vid
    with _yt_lock:
        hit = _yt_cache.get(key)
        if hit and time.time() - hit[1] < 3600: return hit[0]
    num, _, h = vid.partition("/")
    last = "yt-dlp failed"
    for ref in VIMEO_REFERERS:
        cmd = [*YTDLP, "--no-playlist", "--no-warnings", "--referer", ref, "-J", f"https://player.vimeo.com/video/{num}" + (f"?h={h}" if h else "")]
        try:
            r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=150)
        except subprocess.TimeoutExpired:
            return {"error": "yt-dlp timed out"}
        if r.returncode != 0 or not r.stdout.strip():
            msg = (r.stderr or "").strip().splitlines()
            last = msg[-1] if msg else last
            if "401" in last or "403" in last: continue          # refused for this referer: the next may do
            break
        try: info = json.loads(r.stdout)
        except Exception: return {"error": "yt-dlp returned no JSON"}
        info["_referer"] = ref
        with _yt_lock: _yt_cache[key] = (info, time.time())
        return info
    return {"error": vimeo_error(last)}

def vimeo_candidates(info):
    """The plain MP4 files up to YT_MAX, tallest first. Vimeo does not give their bitrate: it is taken
    from the stream of the same height, or guessed from the height."""
    rate = {}
    for f in info.get("formats", []):
        if f.get("height") and f.get("tbr") and str(f.get("vcodec", "")).startswith("avc1"): rate[f["height"]] = max(rate.get(f["height"], 0), f["tbr"])
    out = []
    for f in info.get("formats", []):
        if not f.get("url") or f.get("ext") != "mp4" or f.get("protocol") not in ("https", "http"): continue
        h = f.get("height") or 0
        if not h or h > YT_MAX: continue
        out.append({"id": f.get("format_id"), "height": h, "fps": f.get("fps") or 30, "tbr": f.get("tbr") or rate.get(h) or h * 4.5,
                    "url": f["url"], "video_only": False})
    out.sort(key=lambda f: -f["height"])
    return out

def vimeo_pieces(info, vid):
    """For a video Vimeo gives only as a stream in pieces (no plain MP4 file; a browser cannot play that
    by itself): the tallest H.264 one up to YT_MAX, as a candidate whose "url" tells pieces_download what to fetch."""
    best = None
    for f in info.get("formats", []):
        h = f.get("height") or 0
        if not h or h > YT_MAX or not str(f.get("vcodec", "")).startswith("avc1") or not str(f.get("protocol", "")).startswith("m3u8"): continue
        if not best or (h, f.get("tbr") or 0) > (best["height"], best["tbr"]):
            best = {"id": f.get("format_id"), "height": h, "fps": f.get("fps") or 30, "tbr": f.get("tbr") or h * 4.5, "video_only": True,
                    "url": f"ytdlp:vimeo:{vid}:{f.get('format_id')}", "referer": info.get("_referer")}
    return best

def hls_plan(fmt, referer):
    """The pieces of a stream's playlist, in order, as [url, first byte or None, size], the opening piece first; None
    when it is not a finished list of plain fragmented-MP4 pieces. A piece's size is asked for ahead (a HEAD each), so
    that the whole file's size is known before any of it is here."""
    head = {"User-Agent": UA, "Referer": referer}
    with urllib.request.urlopen(urllib.request.Request(fmt["url"], headers=head), timeout=30, context=ssl_context()) as r:
        text = r.read(2_000_000).decode("utf-8", "replace")
    if "#EXT-X-KEY" in text or "#EXT-X-STREAM-INF" in text or "#EXT-X-ENDLIST" not in text or "#EXT-X-MAP" not in text: return None
    plan, rng, after = [], None, {}
    def piece(uri, br):
        url = urllib.parse.urljoin(fmt["url"], uri)
        if not br: return [url, None, None]
        n, _, off = br.partition("@")
        off = int(off) if off else after.get(url, 0)
        after[url] = off + int(n)
        return [url, off, int(n)]
    for line in text.splitlines():
        line = line.strip()
        if line.startswith("#EXT-X-MAP:"):
            m, b = re.search(r'URI="([^"]+)"', line), re.search(r'BYTERANGE="([^"]+)"', line)
            if not m: return None
            plan.append(piece(m[1], b and b[1]))
        elif line.startswith("#EXT-X-BYTERANGE:"): rng = line.split(":", 1)[1]
        elif line and not line.startswith("#"): plan.append(piece(line, rng)); rng = None
    if len(plan) < 2: return None
    def size(p):
        if p[2] is None:
            with urllib.request.urlopen(urllib.request.Request(p[0], headers=head, method="HEAD"), timeout=20, context=ssl_context()) as r:
                p[2] = int(r.headers.get("Content-Length") or 0)
        return p[2]
    with ThreadPoolExecutor(6) as ex: sizes = list(ex.map(size, plan))
    return plan if all(sizes) else None

def hls_fetch(plan, referer, dest, grow):
    """Writes the pieces of `plan` into `dest` one after another, four being fetched at a time; `grow["have"]` says how
    much of the file is there, for whoever plays it while it arrives."""
    head = {"User-Agent": UA, "Referer": referer}
    def get(p):
        h = dict(head)
        if p[1] is not None: h["Range"] = f"bytes={p[1]}-{p[1] + p[2] - 1}"
        for attempt in range(3):
            try:
                with urllib.request.urlopen(urllib.request.Request(p[0], headers=h), timeout=30, context=ssl_context()) as r: data = r.read()
                if len(data) == p[2]: return data
            except Exception:
                if attempt == 2: raise
            time.sleep(0.4 * (attempt + 1))
        raise OSError("a piece came with another size than announced")
    with ThreadPoolExecutor(4) as ex, open(dest, "wb") as f:
        waiting = []
        for i in range(len(plan) + 4):
            if i < len(plan): waiting.append(ex.submit(get, plan[i]))
            if i >= 3 and waiting:                             # the oldest of at most four: written when it is whole
                f.write(waiting.pop(0).result()); f.flush()
                grow["have"] = f.tell()
        while waiting:
            f.write(waiting.pop(0).result()); f.flush()
            grow["have"] = f.tell()
    return os.path.getsize(dest)

def pieces_download(source, dest, grow=None):
    """Fetches a "ytdlp:vimeo:<id>:<format id>" source whole into `dest`. First by itself, from the addresses yt-dlp
    gave when the video was resolved: the pieces are fragmented MP4 and join into a file a browser plays, and `grow`
    (total, have) lets the proxy hand the file on while it arrives. If that cannot be done, yt-dlp fetches it (a second
    start of yt-dlp, about ten seconds on a slow disk before the first byte). Returns the size; raises OSError."""
    _, _, rest = source.partition("ytdlp:vimeo:")
    vid, _, fmt = rest.partition(":")
    known = _yt_cache.get("vimeo:" + vid)
    referer = (known and known[0].get("_referer")) or VIMEO_REFERERS[0]          # the one the video answered to when it was resolved
    stream = next((f for f in (known[0].get("formats") or []) if f.get("format_id") == fmt and f.get("url")), None) if known else None
    if stream:
        try:
            plan = hls_plan(stream, referer)
            if plan:
                if grow is not None: grow["total"] = sum(p[2] for p in plan)
                t0 = time.time()
                size = hls_fetch(plan, referer, dest, grow if grow is not None else {})
                speed.record(stream["url"], size, time.time() - t0)
                return size
        except Exception as e:
            logev("warn", "vimeo.pieces", f"own fetch of {vid} failed ({e}); yt-dlp takes over")
        if grow is not None: grow["total"] = None; grow["have"] = 0
    num, _, h = vid.partition("/")
    cmd = [*YTDLP, "--no-playlist", "--no-warnings", "-q", "--no-part", "--force-overwrites", "--fixup", "never", "--referer", referer, "-f", fmt,
           "-o", dest.replace("%", "%%"), f"https://player.vimeo.com/video/{num}" + (f"?h={h}" if h else "")]
    try: r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=900)
    except subprocess.TimeoutExpired: raise OSError("yt-dlp timed out")
    if r.returncode != 0 or not os.path.isfile(dest) or not os.path.getsize(dest):
        msg = (r.stderr or "").strip().splitlines()
        raise OSError((msg[-1] if msg else "yt-dlp failed")[:200])
    return os.path.getsize(dest)

def resolve_vimeo(url):
    vid = vimeo_id(url)
    if not vid: return {"error": "not a Vimeo url"}
    if not YTDLP: return {"error": "yt-dlp not found: put yt-dlp (yt-dlp.exe on Windows) next to serve.py or install it"}
    info = vimeo_info(vid)
    if "error" in info: return info
    chosen, bps = yt_pick(vimeo_candidates(info))
    if not chosen: chosen, bps = vimeo_pieces(info, vid), None
    if not chosen: return {"error": "no H.264 rendition of this video"}
    return {"id": vid.split("/")[0], "site": "vimeo", "title": info.get("title") or vid, "duration": info.get("duration"),
            "thumbnail": info.get("thumbnail") or "", "height": chosen["height"], "fps": chosen["fps"], "tbr": chosen["tbr"],
            "formatId": chosen["id"], "speedMbps": round(bps * 8 / 1e6, 2) if bps else None,
            "stall": bool(bps and chosen["tbr"] * 1000 * STALL_MARGIN > bps * 8),
            "segments": [], "whole": chosen["url"].startswith("ytdlp:"), "url": chosen["url"], "key": f"https://vimeo.com/{vid}"}

_resolving, _resolving_lock = {}, threading.Lock()
def resolve_video(url):
    """A YouTube or Vimeo video address resolved to a stream; see resolve_youtube for what comes back. A video that
    is being resolved already (a card opened, then loaded) is waited for, not asked for a second time: the answer is
    then in the cache."""
    key = vimeo_id(url) or youtube_id(url) or url
    with _resolving_lock:
        ev = _resolving.get(key)
        mine = ev is None
        if mine: ev = _resolving[key] = threading.Event()
    if not mine: ev.wait(200)
    try: return resolve_vimeo(url) if vimeo_id(url) else resolve_youtube(url)
    finally:
        if mine:
            with _resolving_lock: _resolving.pop(key, None)
            ev.set()

def vimeo_list(q, n=200):
    """The videos of a Vimeo channel, user, showcase or group, or the one video an address names."""
    if vimeo_id(q):
        info = resolve_vimeo(q)
        if "error" in info: return info
        return {"query": q, "entries": [{"id": info["id"], "site": "vimeo", "url": info["key"], "title": info["title"], "duration": info["duration"],
                                         "channel": "Vimeo", "views": None, "thumb": info["thumbnail"]}]}
    d = yt_flat(q, n, 240)
    if "error" in d: return d
    entries = []
    for e in d.get("entries") or []:
        if not e or not re.fullmatch(r"\d{5,}", str(e.get("id") or "")): continue
        entries.append({"id": str(e["id"]), "site": "vimeo", "url": f"https://vimeo.com/{e['id']}", "title": e.get("title") or str(e["id"]), "duration": e.get("duration"),
                        "channel": d.get("title") or "Vimeo", "views": None, "thumb": e.get("thumbnail") or f"proxy/vimeo-thumb?id={e['id']}"})
    return {"query": q, "entries": entries}

# A flat listing carries no pictures. Vimeo's oEmbed answer names a video's thumbnail; asked once per video, on demand.
_vimeo_thumbs = {}
def vimeo_thumb(num):
    if not re.fullmatch(r"\d{5,}", num or ""): return None
    if num in _vimeo_thumbs: return _vimeo_thumbs[num]
    req = urllib.request.Request("https://vimeo.com/api/oembed.json?width=480&url=" + urllib.parse.quote(f"https://vimeo.com/{num}", safe=""), headers={"User-Agent": UA})
    try:
        with urllib.request.urlopen(req, timeout=20, context=ssl_context()) as r:
            _vimeo_thumbs[num] = json.load(r).get("thumbnail_url") or None
    except urllib.error.HTTPError as e:
        if e.code in (403, 404): _vimeo_thumbs[num] = None          # no picture for an outsider; any other fault may pass
        return None
    except Exception: return None
    return _vimeo_thumbs[num]

# Moving Image Archive's own search: describe a shot in words, their index matches it against
# the picture content. Proxied here because their API sends no CORS headers; 24 results a page.
MIA_API = "https://www.movingimagearchive.com/api/search"
_mia_cache = {}
def mia_search(q, offset=0):
    if not q: return {"error": "empty query"}
    key = (q.lower(), offset)
    hit = _mia_cache.get(key)
    if hit and time.time() - hit[1] < 600: return hit[0]
    body = json.dumps({"query": q, "color": "all", "aspectRatio": "all", "offset": offset}).encode()
    req = urllib.request.Request(MIA_API, data=body, headers={"User-Agent": UA, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=30, context=ssl_context()) as r:
            d = json.load(r)
    except Exception as e:
        logev("warn", "mia.search", f"{q[:60]}: {e}")
        return {"error": f"Moving Image Archive search failed: {e}"}
    out = {"query": q, "offset": offset, "hasMore": bool(d.get("hasMore")),
           "clips": [{k: c.get(k) for k in ("id", "sourceSlug", "sourceTitle", "sourceYear", "startSeconds", "endSeconds", "durationSeconds", "videoUrl", "thumbnailUrl", "colorMode", "aspectRatio", "score")} for c in d.get("clips") or []]}
    _mia_cache[key] = (out, time.time())
    return out

# Public Footage (publicfootagearchive.com): US government film cut by the shot, public domain, with a search that
# matches words against what is in the picture. Their pages' own addresses, asked from here because they send no CORS
# headers. Nothing of it is stored: an answer is remembered for an hour so that a search repeated costs them nothing.
PFA = "https://publicfootagearchive.com"
PFA_IN = ("", "stock-shots", "spies", "iron-curtain")
_pfa_cache = {}
_pfa_films = None
def pfa_json(path):
    req = urllib.request.Request(PFA + path, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=30, context=ssl_context()) as r:
        return json.load(r)
_pfa_shown = None
def pfa_films():
    """The site's films by slug, and (`_pfa_shown`) the shots it shows for each: what the tab lists before a search."""
    global _pfa_films, _pfa_shown
    if _pfa_films is None:
        try: films = pfa_json("/data/films.json")
        except Exception: return {}                    # asked again at the next call
        _pfa_films = {f["slug"]: {"title": f.get("title") or "", "year": f.get("year") or ""} for f in films}
        shown, seen = [], set()
        for f in films:
            for s in f.get("shots") or []:
                c = pfa_clip(s, _pfa_films, f.get("collection") or "")
                if c and c["id"] not in seen: seen.add(c["id"]); shown.append(c)
        _pfa_shown = shown
    return _pfa_films
def pfa_clip(s, films, collection=""):
    sid = str(s.get("id") or "")
    if not re.fullmatch(r"[A-Za-z0-9-]{1,60}", sid): return None
    film = films.get(sid.rsplit("-", 1)[0]) or {}
    return {"id": sid, "caption": s.get("caption") or "", "length": s.get("length"), "film": film.get("title") or "", "year": film.get("year") or "",
            "collection": collection, "videoUrl": f"{PFA}/download/{sid}", "thumbnailUrl": f"{PFA}/media/{sid}.jpg"}
def pfa_browse():
    pfa_films()
    return {"clips": _pfa_shown} if _pfa_shown is not None else {"error": "Public Footage did not answer"}
def pfa_search(q, within=""):
    if not q: return {"error": "empty query"}
    if within not in PFA_IN: within = ""
    key = (q.lower(), within)
    hit = _pfa_cache.get(key)
    if hit and time.time() - hit[1] < 3600: return hit[0]
    try: shots = pfa_json(f"/api/search?in={within}&q={urllib.parse.quote(q)}")
    except Exception as e:
        logev("warn", "pfa.search", f"{q[:60]}: {e}")
        return {"error": f"Public Footage search failed: {e}"}
    films = pfa_films()
    clips = [c for c in (pfa_clip(s, films, within) for s in (shots if isinstance(shots, list) else [])) if c]
    out = {"query": q, "in": within, "clips": clips}
    _pfa_cache[key] = (out, time.time())
    return out

# SponsorBlock: community-marked ranges (sponsor reads, intros, outros, non-music parts of
# music videos ...) from the public API, keyed by video id. Short timeout; never blocks playback.
SB_CATEGORIES = ["sponsor", "selfpromo", "intro", "outro", "interaction", "music_offtopic", "preview", "filler"]
_sb_cache = {}
def sponsorblock(vid):
    hit = _sb_cache.get(vid)
    if hit and time.time() - hit[1] < 3600: return hit[0]
    segs = []
    try:
        q = urllib.parse.urlencode({"videoID": vid, "categories": json.dumps(SB_CATEGORIES)})
        req = urllib.request.Request("https://sponsor.ajay.app/api/skipSegments?" + q, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=5, context=ssl_context()) as r:
            for s in json.load(r):
                a, b = s.get("segment", [0, 0])
                if b > a: segs.append({"start": round(a, 2), "end": round(b, 2), "category": s.get("category")})
    except urllib.error.HTTPError as e:
        if e.code != 404: print(f"  sponsorblock: {e}")
    except Exception as e:
        logev("warn", "sponsorblock", f"{vid}: {e}")
    segs.sort(key=lambda s: s["start"])
    _sb_cache[vid] = (segs, time.time())
    return segs

# ---------- cache ----------
class Cache:
    def __init__(self, folder, cap, reserve):
        self.dir, self.cap, self.reserve = folder, cap, reserve
        self.lock = threading.RLock()
        self.index_path = os.path.join(folder, "index.json")
        self.entries = {}
        self.fetching = {}           # key -> thread
        self.growing = {}            # key -> a file fetched in pieces whose size is known ahead: played while it arrives
        self.fetch_on_play = True
        try: os.makedirs(folder, exist_ok=True)
        except OSError: pass                      # stick absent at start: created on first use
        try:
            self.entries = json.load(open(self.index_path, encoding="utf-8")).get("entries", {})
        except Exception:
            self.entries = {}
        # drop entries whose files are gone, and stale .part files
        for k, e in list(self.entries.items()):
            if not os.path.isfile(os.path.join(folder, e["file"])): del self.entries[k]
        for r, _, fs in os.walk(folder):
            for f in fs:
                if f.endswith(".part"):
                    try: os.remove(os.path.join(r, f))
                    except OSError: pass
        self.save()

    @staticmethod
    def key(url): return hashlib.sha1(url.encode()).hexdigest()[:16]

    def save(self):
        with self.lock:
            try:
                os.makedirs(self.dir, exist_ok=True)
                tmp = self.index_path + ".tmp"
                json.dump({"entries": self.entries, "saved": time.time()}, open(tmp, "w", encoding="utf-8"), indent=1)
                os.replace(tmp, self.index_path)
            except OSError as e:
                print(f"  cache: could not write index ({e})")

    def used(self): return sum(e["bytes"] for e in self.entries.values() if e.get("complete"))

    def info(self):
        with self.lock:
            try: free = shutil.disk_usage(self.dir).free
            except OSError: free = None
            return {"enabled": True, "dir": self.dir, "cap": self.cap, "reserve": self.reserve, "used": self.used(),
                    "count": sum(1 for e in self.entries.values() if e.get("complete")), "fetching": len(self.fetching),
                    "free": free}

    def path_for(self, url, title=None):
        p = urllib.parse.urlparse(url)
        site, vid = ytdlp_site(url), youtube_id(url) or (vimeo_id(url) or "").split("/")[0]
        if site:
            slug = re.sub(r"[^A-Za-z0-9]+", "-", title or "").strip("-")[:60]
            return os.path.join(site, f"{vid}{'-' + slug if slug else ''}.mp4")
        name = urllib.parse.unquote(p.path.rsplit("/", 1)[-1]) or "video"
        name = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "_", name)[:80]
        base, ext = os.path.splitext(name)
        ext = ext if ext.lower() in (".mp4", ".m4v", ".webm", ".mov", ".mkv", ".ogv") else ".mp4"
        host = re.sub(r"[^a-z0-9.-]", "_", p.hostname or "host")
        return os.path.join(host, f"{base}-{self.key(url)[:8]}{ext}")

    def complete_file(self, url):
        with self.lock:
            e = self.entries.get(self.key(url))
            if e and e.get("complete"):
                path = os.path.join(self.dir, e["file"])
                if not stick_present() or not os.path.isfile(path): return None      # stick gone: stream it instead
                e["lastUsed"] = time.time(); self.save()
                return path
        return None

    def make_room(self, size):
        """Evict least recently used complete clips until `size` fits under the cap and
        the disk keeps its reserve. Returns False if it cannot fit at all."""
        if size > self.cap: return False
        if not stick_present(): return False
        with self.lock:
            victims = sorted((e for e in self.entries.values() if e.get("complete")), key=lambda e: e.get("lastUsed") or e.get("added") or 0)
            def fits():
                return self.used() + size <= self.cap and shutil.disk_usage(self.dir).free - size >= self.reserve
            while not fits() and victims:
                v = victims.pop(0)
                try: os.remove(os.path.join(self.dir, v["file"]))
                except OSError: pass
                self.entries = {k: e for k, e in self.entries.items() if e is not v}
                print(f"  cache: evicted {v['file']}")
            self.save()
            return fits()

    def fetch(self, url, source=None, title=None):
        """Download the whole file in the background (once per key). `source` is the address
        to download from when it differs from the key (YouTube's expiring stream url)."""
        if not stick_present(): return
        k = self.key(url)
        with self.lock:
            if k in self.fetching or (k in self.entries and self.entries[k].get("complete")): return
            t = threading.Thread(target=self._fetch, args=(url, k, source or url, title), daemon=True)
            self.fetching[k] = t
        t.start()

    def _fetch(self, url, k, source, title):
        try:
            if source.startswith("ytdlp:"):                 # a stream in pieces: yt-dlp fetches it, its size is known only afterwards
                if not self.make_room(60_000_000): print(f"  cache: no room for {url[:60]}"); return
                rel = self.path_for(url, title); full = os.path.join(self.dir, rel); part = full[:-4] + ".fetching.mp4"
                os.makedirs(os.path.dirname(full), exist_ok=True)
                grow = self.growing[k] = {"part": part, "full": full, "total": None, "have": 0, "ended": False}
                try: size = pieces_download(source, part, grow)
                except Exception:
                    grow["ended"] = True
                    try: os.remove(part)
                    except OSError: pass
                    raise
                for attempt in range(40):                   # someone playing it while it arrived may hold the file open for a moment
                    try: os.replace(part, full); break
                    except PermissionError:
                        if attempt == 39: raise
                        time.sleep(0.1)
                grow["ended"] = True
                with self.lock:
                    self.entries[k] = {"url": url, "file": rel.replace("\\", "/"), "bytes": size, "added": time.time(), "lastUsed": time.time(), "complete": True, **({"title": title} if title else {})}
                    self.save()
                self.make_room(0)
                print(f"  cache: stored {rel} ({size/1e6:.1f} MB, from pieces), {self.used()/1e9:.2f}/{self.cap/1e9:.1f} GB used")
                return
            size = upstream_size(source)
            if not size or not self.make_room(size):
                print(f"  cache: not caching {url[:60]} ({'unknown size' if not size else 'no room'})"); return
            rel = self.path_for(url, title); full = os.path.join(self.dir, rel); part = full + ".part"
            os.makedirs(os.path.dirname(full), exist_ok=True)
            t0 = time.time()
            try:
                with open(part, "wb") as f: got = download(source, f, size)
            except Exception:
                try: os.remove(part)
                except OSError: pass
                raise
            speed.record(source, got, time.time() - t0)
            if got != size:
                os.remove(part); logev("warn", "cache.fetch", f"size mismatch for {rel} ({got} of {size})"); return
            os.replace(part, full)
            with self.lock:
                self.entries[k] = {"url": url, "file": rel.replace("\\", "/"), "bytes": size, "added": time.time(), "lastUsed": time.time(), "complete": True, **({"title": title} if title else {})}
                self.save()
            print(f"  cache: stored {rel} ({size/1e6:.1f} MB), {self.used()/1e9:.2f}/{self.cap/1e9:.1f} GB used")
        except Exception as e:
            logev("error", "cache.fetch", f"cache fetch failed for {url[:80]}: {e}")
        finally:
            with self.lock: self.fetching.pop(k, None)

    def clear(self):
        with self.lock:
            for e in self.entries.values():
                try: os.remove(os.path.join(self.dir, e["file"]))
                except OSError: pass
            self.entries = {}; self.save()

cache = Cache(CACHE_DIR, CACHE_CAP, RESERVE) if (CACHE_ON and PROXY_ON) else None

# ---------- keeping a clip ----------
# "Keep" makes a streamed clip a permanent part of the library: the file goes into the clips
# folder (a Destockd shot next to the other Destockd shots, anything else under kept/<source>/),
# its thumbnail beside it, and vj-elato-kept.json remembers which address it came from, so the
# catalogs show it as local. A clip the cache already holds is moved, not downloaded again;
# unlike the cache, kept clips are never removed to make room.
KEPT_FILE = "vj-elato-kept.json"
def safe_name(s, n=80): return re.sub(r'[<>:"/\\|?*\x00-\x1f]', "_", s or "").strip(" .")[:n] or "clip"

class Keeper:
    def __init__(self):
        self.lock = threading.RLock()
        self.jobs = {}               # address -> {state: working | done | error, got, size, file, how, error}

    def read(self):
        try: return json.load(open(os.path.join(STICK, KEPT_FILE), encoding="utf-8")).get("clips", {})
        except Exception: return {}
    def write(self, clips):
        tmp = os.path.join(STICK, KEPT_FILE + ".tmp")
        json.dump({"clips": clips, "saved": time.strftime("%Y-%m-%dT%H:%M:%S")}, open(tmp, "w", encoding="utf-8"), indent=1)
        os.replace(tmp, os.path.join(STICK, KEPT_FILE))
    def full(self, rel): return os.path.join(STICK, rel.replace("/", os.sep))

    def listed(self):
        """Kept clips whose files are there, for the library scan."""
        return [{"url": u, "file": e["file"], "title": e.get("title"), "kept": True} for u, e in self.read().items() if os.path.isfile(self.full(e["file"]))]
    def file_for(self, url):
        e = self.read().get(url)
        return self.full(e["file"]) if e and stick_present() and os.path.isfile(self.full(e["file"])) else None

    def dest_for(self, url, title, source):
        p = urllib.parse.urlparse(url)
        site, vid = ytdlp_site(url), youtube_id(url) or (vimeo_id(url) or "").split("/")[0]
        if site:
            slug = re.sub(r"[^A-Za-z0-9]+", "-", title or "").strip("-")[:60]
            return f"kept/{site}/{vid}{'-' + slug if slug else ''}.mp4"
        parts = [urllib.parse.unquote(x) for x in p.path.split("/") if x]
        base, ext = os.path.splitext(safe_name(parts[-1] if parts else "video"))
        if ext.lower() not in VIDEO_EXT: ext = ".mp4"
        if (p.hostname or "").endswith("destockd.com") and len(parts) >= 2:
            return f"destockd/{safe_name(parts[-2])}/{base}{ext}"          # where download_destockd.py puts them too
        return f"kept/{safe_name(source or p.hostname or 'web', 40)}/{base}-{Cache.key(url)[:8]}{ext}"

    def keep(self, url, title=None, source=None, thumb=None):
        if not re.match(r"^https?://", url or ""): return {"state": "error", "error": "not a web address"}
        if READ_ONLY or not stick_present(): return {"state": "error", "error": "the clips folder cannot be written right now"}
        src = url
        if ytdlp_site(url):
            info = resolve_video(url)
            if "error" in info: return {"state": "error", "error": info["error"]}
            url, src, title = info["key"], info["url"], info["title"]
        with self.lock:
            j = self.jobs.get(url)
            if j and j["state"] == "working": return j
            j = self.jobs[url] = {"state": "working", "url": url, "got": 0, "size": 0}
        threading.Thread(target=self._run, args=(j, url, src, title, source, thumb), daemon=True).start()
        return j

    def _run(self, j, url, src, title, source, thumb):
        try:
            rel = self.dest_for(url, title, source); full = self.full(rel)
            os.makedirs(os.path.dirname(full), exist_ok=True)
            if os.path.isfile(full): j["how"] = "already there"
            else:
                part = full + ".part"
                cached = cache.complete_file(url) if cache else None
                if cached:
                    try: os.replace(cached, full)
                    except OSError:                        # another drive, or the file is being played: copy, the cache keeps its own
                        shutil.copyfile(cached, part); os.replace(part, full)
                    else:
                        with cache.lock: cache.entries.pop(cache.key(url), None); cache.save()
                    j["how"] = "moved from the cache"
                elif src.startswith("ytdlp:"):
                    if shutil.disk_usage(STICK).free < 300e6: raise OSError("not enough room in the clips folder")
                    tmp = full[:-4] + ".fetching.mp4"
                    try: j["got"] = j["size"] = pieces_download(src, tmp)
                    except Exception:
                        try: os.remove(tmp)
                        except OSError: pass
                        raise
                    os.replace(tmp, full); j["how"] = "downloaded"
                else:
                    size = upstream_size(src) or 0; j["size"] = size
                    if size and shutil.disk_usage(STICK).free - size < 200e6: raise OSError("not enough room in the clips folder")
                    t0 = time.time()
                    with open(part, "wb") as f: download(src, f, size, lambda n: j.__setitem__("got", n))
                    speed.record(src, j["got"], time.time() - t0)
                    if size and j["got"] != size:
                        os.remove(part); raise OSError(f"download broke off ({j['got']} of {size} bytes)")
                    os.replace(part, full); j["how"] = "downloaded"
            if thumb and re.match(r"^https?://", thumb) and not any(os.path.isfile(os.path.splitext(full)[0] + e) for e in IMAGE_EXT):
                try:
                    with upstream(thumb) as r: data = r.read(3_000_000)
                    if data: open(os.path.splitext(full)[0] + ".jpg", "wb").write(data)
                except Exception: pass                     # a card without a picture grabs a frame instead
            with self.lock:
                clips = self.read()
                clips[url] = {"file": rel, "title": title, "source": source, "added": time.strftime("%Y-%m-%dT%H:%M:%S")}
                self.write(clips)
            j.update(state="done", file=rel)
            logev("info", "keep", f"kept {rel} ({j['how']})", url=url[:120])
        except Exception as e:
            j.update(state="error", error=str(e))
            logev("error", "keep", f"could not keep {url[:80]}: {e}")

keeper = Keeper() if PROXY_ON else None

# ---------- the stick, served ----------
# With the server running, the controller takes its clip library from here instead of the
# browser's folder picker: no permission prompts, works in any browser, and the player gets
# plain same-origin URLs. Only the library folder (<home>/clips) is served.
VIDEO_EXT = (".mp4", ".m4v", ".webm", ".mov", ".mkv", ".ogv")
IMAGE_EXT = (".jpg", ".jpeg", ".png", ".webp")
COLLECTIONS_FILE = "vj-elato-collections.json"

def scan_stick():
    files, images = [], {}
    for r, dirs, fs in os.walk(STICK):
        rel_dir = os.path.relpath(r, STICK).replace("\\", "/")
        rel_dir = "" if rel_dir == "." else rel_dir + "/"
        dirs[:] = [d for d in dirs if not d.startswith(".") and d.lower() not in ("system volume information", "$recycle.bin")]
        for f in fs:
            if f.startswith("."): continue
            rel = rel_dir + f; low = f.lower()
            if low.endswith(VIDEO_EXT):
                try: size = os.path.getsize(os.path.join(r, f))
                except OSError: size = 0
                files.append({"path": rel, "name": f, "bytes": size, "folder": rel_dir.split("/")[0] if rel_dir else ""})
            elif low.endswith(IMAGE_EXT):
                images[os.path.splitext(rel)[0]] = rel
    files.sort(key=lambda x: x["path"].lower())
    for f in files:
        f["thumb"] = images.get(os.path.splitext(f["path"])[0])
    def read_json(name):
        try: return json.load(open(os.path.join(STICK, name), encoding="utf-8"))
        except Exception: return None
    own = (read_json(COLLECTIONS_FILE) or {}).get("collections", {})
    return {"root": STICK, "writable": not READ_ONLY and os.access(STICK, os.W_OK), "files": files,
            "index": read_json("destockd-index.json"), "own": own,
            "cache": [{"url": e["url"], "file": "cache/" + e["file"], "title": e.get("title")} for e in (cache.entries.values() if cache else []) if e.get("complete")]
                     + (keeper.listed() if keeper else [])}

def stick_path(rel):
    rel = urllib.parse.unquote(rel)
    if ".." in rel.replace("\\", "/").split("/"): return None
    full = os.path.abspath(os.path.join(STICK, rel.replace("/", os.sep)))
    if not full.startswith(os.path.join(os.path.abspath(STICK), "")) or not os.path.isfile(full): return None
    return full


# ---------- session log ----------
# One JSON line per event, from the pages (POST /log) and from this server, into a session
# file in <home>/logs. When the tool runs staged off a removable drive there are two: one next to
# the running copy ("laptop", which survives the drive being pulled) and one in <home>/logs on
# the drive ("stick"). Bounded:
# a file stops at LOG_FILE_CAP and old sessions are pruned, more strictly on the stick.
LOG_FILE_CAP = 2_000_000
LOG_KEEP = {"laptop": 10, "stick": 5}
VERSION = ""
try: VERSION = open(os.path.join(ROOT, "version.txt"), encoding="utf-8").read().strip()
except OSError: pass

class SessionLog:
    def __init__(self):
        self.name = time.strftime("session-%Y%m%d-%H%M%S.jsonl")
        self.lock = threading.Lock()
        self.dirs = {"laptop": os.path.join(ROOT, "logs")}
        if STAGED: self.dirs["stick"] = os.path.join(HOME, "logs")
        elif not can_write(self.dirs["laptop"]): self.dirs["laptop"] = os.path.join(user_data_dir(), "logs")
        self.capped = set()
        for where, d in self.dirs.items(): self.prune(where, d)
        self.write({"ts": int(time.time() * 1000), "src": "server", "level": "info", "type": "session.start",
                    "message": f"VJ Elato server started", "details": {"version": VERSION, "root": ROOT, "home": HOME, "staged": STAGED, "stick": STICK, "stickPresent": stick_present(),
                    "port": PORT, "proxy": PROXY_ON, "cache": CACHE_ON, "cacheCap": CACHE_CAP, "ytdlp": bool(YTDLP), "ytMax": YT_MAX, "adapt": ADAPT, "python": sys.version.split()[0], "os": sys.platform}})
    def prune(self, where, d):
        try:
            files = sorted(f for f in os.listdir(d) if f.startswith("session-") and f.endswith(".jsonl"))
            for f in files[:-LOG_KEEP[where] + 1] if len(files) >= LOG_KEEP[where] else []:
                os.remove(os.path.join(d, f))
        except OSError: pass
    def write(self, event):
        line = json.dumps(event, ensure_ascii=False) + "\n"
        with self.lock:
            for where, d in self.dirs.items():
                if where in self.capped: continue
                if where == "stick" and not stick_present(): continue
                try:
                    os.makedirs(d, exist_ok=True)
                    path = os.path.join(d, self.name)
                    if os.path.exists(path) and os.path.getsize(path) > LOG_FILE_CAP:
                        with open(path, "a", encoding="utf-8") as f: f.write(json.dumps({"ts": int(time.time() * 1000), "src": "server", "level": "warn", "type": "log.capped", "message": "log file reached its size cap; further events are not written here"}) + "\n")
                        self.capped.add(where); continue
                    with open(path, "a", encoding="utf-8") as f: f.write(line)
                except OSError:
                    pass
    def current(self, where="laptop"):
        return os.path.join(self.dirs.get(where, self.dirs["laptop"]), self.name)

slog = None
def logev(level, type_, message, **details):
    print(f"  {level}: {message}")
    if slog: slog.write({"ts": int(time.time() * 1000), "src": "server", "level": level, "type": type_, "message": message, **({"details": details} if details else {})})

# ---------- handler ----------
class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def log_message(self, *a): pass
    def end_headers(self):
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    # --- static files with Range ---
    def send_head(self):
        path = self.translate_path(self.path)
        return self.send_file_head(path)

    def send_file_head(self, path):
        m = re.match(r"bytes=(\d*)-(\d*)", self.headers.get("Range", ""))
        if not m or os.path.isdir(path) or not os.path.isfile(path):
            if path != self.translate_path(self.path):          # a cache file: serve whole
                f = open(path, "rb")
                self.send_response(200)
                self.send_header("Content-Type", self.guess_type(path))
                self.send_header("Content-Length", str(os.path.getsize(path)))
                self.end_headers()
                return f
            return super().send_head()
        size = os.path.getsize(path)
        if m.group(1): start = int(m.group(1)); end = int(m.group(2)) if m.group(2) else (start + PIECE - 1 if PIECE else size - 1)      # "from here on": one piece
        else: start = max(0, size - int(m.group(2))); end = size - 1
        end = min(end, size - 1)
        if start > end: self.send_error(416); return None
        f = open(path, "rb"); f.seek(start)
        self.send_response(206)
        self.send_header("Content-Type", self.guess_type(path))
        self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("Content-Length", str(end - start + 1))
        self.end_headers()
        self._remaining = end - start + 1
        return f

    def send_growing(self, grow):
        """Answers a Range from a file that is still being fetched and whose final size is known: the headers at once,
        the bytes as they come. The file is opened anew for each chunk, so that it can be renamed when it is whole."""
        size = grow["total"]
        m = re.match(r"bytes=(\d*)-(\d*)", self.headers.get("Range", ""))
        if m and m.group(1): start = int(m.group(1)); end = int(m.group(2)) if m.group(2) else (start + PIECE - 1 if PIECE else size - 1)
        elif m and m.group(2): start = max(0, size - int(m.group(2))); end = size - 1
        else: start, end = 0, size - 1
        end = min(end, size - 1)
        if start > end: self.send_error(416); return
        self.send_response(206 if m else 200)
        self.send_header("Content-Type", "video/mp4")
        if m: self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("Content-Length", str(end - start + 1))
        self.send_header("Accept-Ranges", "bytes")
        self.end_headers()
        pos, idle = start, time.time()
        try:
            while pos <= end:
                have = size if grow["ended"] and os.path.isfile(grow["full"]) else grow["have"]
                if have <= pos:
                    if grow["ended"] or not grow["total"] or time.time() - idle > 120: break       # it failed or stalled: the browser asks again
                    time.sleep(0.05); continue
                path = grow["full"] if grow["ended"] and os.path.isfile(grow["full"]) else grow["part"]
                try:
                    with open(path, "rb") as f:
                        f.seek(pos); chunk = f.read(min(CHUNK, end + 1 - pos, have - pos))
                except OSError: time.sleep(0.05); continue      # renamed between the look and the open
                if not chunk: time.sleep(0.05); continue
                self.wfile.write(chunk); pos += len(chunk); idle = time.time()
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError): pass
        if pos <= end: self.close_connection = True             # cut short: the length promised was not sent

    def copyfile(self, src, dst):
        n = getattr(self, "_remaining", None)
        if n is None: return super().copyfile(src, dst)
        while n > 0:
            chunk = src.read(min(CHUNK, n))
            if not chunk: break
            dst.write(chunk); n -= len(chunk)
        self._remaining = None

    # --- proxy ---
    def do_GET(self):
        u = urllib.parse.urlparse(self.path)
        if not PROXY_ON and u.path.startswith("/proxy"): return self.send_error(404)
        if u.path.startswith("/stick/") and not stick_present():
            return self.json({"error": "stick absent", "stick": STICK}, 503)
        if u.path == "/log/current" or u.path == "/log/stick":
            path = slog.current("stick" if u.path.endswith("stick") else "laptop") if slog else None
            if not path or not os.path.isfile(path): return self.send_error(404)
            data = open(path, "rb").read()
            self.send_response(200); self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.send_header("Content-Disposition", f'attachment; filename="{os.path.basename(path)}"')
            self.send_header("Content-Length", str(len(data))); self.end_headers(); self.wfile.write(data); return
        if u.path == "/log/list":
            out = {}
            for where, d in (slog.dirs.items() if slog else []):
                try: out[where] = sorted(f for f in os.listdir(d) if f.endswith(".jsonl"))
                except OSError: out[where] = []
            return self.json(out)
        if u.path == "/scenes":                        # the controller's scenes, kept in the library folder so that the stick carries them
            try: return self.json(json.load(open(os.path.join(STICK, SCENES_FILE), encoding="utf-8")))
            except (OSError, ValueError): return self.json({"scenes": []})
        if u.path == "/midi/user":                     # device files written by the guided setup, kept in the library folder
            out = []
            try:
                for f in sorted(os.listdir(STICK)):
                    if f.startswith(MIDI_PREFIX) and f.endswith(".json"):
                        try: out.append(json.load(open(os.path.join(STICK, f), encoding="utf-8")))
                        except Exception: pass
            except OSError: pass
            return self.json({"devices": out})
        if u.path == "/stick/index": return self.json(scan_stick())
        if u.path == "/stick/keep":                    # how a keep is going
            url = urllib.parse.parse_qs(u.query).get("url", [""])[0]
            return self.json((keeper.jobs.get(url) if keeper else None) or {"state": "none"})
        if u.path.startswith("/stick/"):
            full = stick_path(u.path[len("/stick/"):])
            if not full: return self.send_error(404)
            f = self.send_file_head(full)
            if f:
                try: self.copyfile(f, self.wfile)
                except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError): pass
                finally: f.close()
            return
        if u.path == "/proxy": return self.proxy(u)
        if u.path == "/proxy/info": return self.json({"proxy": True, "cache": cache.info() if cache else {"enabled": False}, "fetchOnPlay": bool(cache and cache.fetch_on_play), "stick": STICK, "youtube": bool(YTDLP), "speed": speed.mbps(), "adapt": ADAPT, "ytMax": YT_MAX, "stickLibrary": True, "keep": bool(keeper) and not READ_ONLY, "stickPresent": stick_present(), "stickPath": STICK, "version": VERSION, "log": slog.name if slog else None})
        if u.path == "/proxy/resolve":
            url = urllib.parse.parse_qs(u.query).get("url", [""])[0]
            info = resolve_video(url)
            return self.json({k: v for k, v in info.items() if k != "url"})
        if u.path == "/proxy/search":
            qs = urllib.parse.parse_qs(u.query)
            return self.json(youtube_search(qs.get("q", [""])[0].strip(), int(qs.get("n", ["20"])[0])))
        if u.path == "/proxy/vimeo-thumb":
            t = vimeo_thumb(urllib.parse.parse_qs(u.query).get("id", [""])[0])
            if not t: self.send_error(404, "no picture"); return
            self.send_response(302); self.send_header("Location", t); self.send_header("Cache-Control", "max-age=86400"); self.send_header("Content-Length", "0"); self.end_headers(); return
        if u.path == "/proxy/mia-search":
            qs = urllib.parse.parse_qs(u.query)
            return self.json(mia_search(qs.get("q", [""])[0].strip(), int(qs.get("offset", ["0"])[0])))
        if u.path == "/proxy/pfa-browse": return self.json(pfa_browse())
        if u.path == "/proxy/pfa-search":
            qs = urllib.parse.parse_qs(u.query)
            return self.json(pfa_search(qs.get("q", [""])[0].strip(), qs.get("in", [""])[0]))
        if u.path == "/proxy/list":
            return self.json({"entries": [{"url": e["url"], "file": "cache/" + e["file"], "bytes": e["bytes"], "lastUsed": e.get("lastUsed"), "title": e.get("title")} for e in (cache.entries.values() if cache else []) if e.get("complete")]})
        return super().do_GET()

    def do_POST(self):
        u = urllib.parse.urlparse(self.path)
        body = self.rfile.read(int(self.headers.get("Content-Length") or 0)) or b"{}"
        if u.path == "/proxy/settings" and cache:
            try: data = json.loads(body)
            except Exception: data = {}
            if "fetchOnPlay" in data: cache.fetch_on_play = bool(data["fetchOnPlay"])
            return self.json({"fetchOnPlay": cache.fetch_on_play})
        if u.path == "/log":
            try: events = json.loads(body).get("events", [])
            except Exception: events = []
            if slog:
                for e in events[:200]:
                    if isinstance(e, dict) and "type" in e: slog.write({k: e[k] for k in ("ts", "src", "level", "type", "message", "details", "count") if k in e})
            return self.json({"ok": True, "n": len(events)})
        if u.path == "/midi/user":
            try: data = json.loads(body)
            except Exception: data = None
            if not isinstance(data, dict) or not isinstance(data.get("controls"), dict) or not isinstance(data.get("roles"), dict) or not data.get("device"):
                return self.json({"saved": False, "error": "not a device file"}, 400)
            name = re.sub(r"[^a-z0-9]+", "-", str(data["device"]).lower()).strip("-")[:40] or "controller"
            try:
                os.makedirs(STICK, exist_ok=True)
                tmp = os.path.join(STICK, MIDI_PREFIX + name + ".json.tmp")
                json.dump(data, open(tmp, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
                os.replace(tmp, os.path.join(STICK, MIDI_PREFIX + name + ".json"))
                logev("info", "midi.setup", f"device file saved: {data['device'][:60]} ({len(data['controls'])} controls)")
                return self.json({"saved": True, "file": MIDI_PREFIX + name + ".json"})
            except OSError as e:
                return self.json({"saved": False, "error": str(e)})
        if u.path == "/scenes":
            try: data = json.loads(body)
            except Exception: data = None
            if not isinstance(data, dict) or not isinstance(data.get("scenes"), list): return self.json({"saved": False, "error": "not a list of scenes"}, 400)
            try:
                os.makedirs(STICK, exist_ok=True)
                tmp = os.path.join(STICK, SCENES_FILE + ".tmp")
                json.dump({"scenes": data["scenes"][:12], "saved": time.strftime("%Y-%m-%dT%H:%M:%S")}, open(tmp, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
                os.replace(tmp, os.path.join(STICK, SCENES_FILE))
                return self.json({"saved": True})
            except OSError as e:
                return self.json({"saved": False, "error": str(e)})
        if u.path == "/stick/collections":
            if not stick_present(): return self.json({"saved": False, "error": "stick absent"})
            try: data = json.loads(body)
            except Exception: data = {}
            try:
                tmp = os.path.join(STICK, COLLECTIONS_FILE + ".tmp")
                json.dump({"collections": data.get("collections", {}), "saved": time.strftime("%Y-%m-%dT%H:%M:%S")}, open(tmp, "w", encoding="utf-8"), indent=1)
                os.replace(tmp, os.path.join(STICK, COLLECTIONS_FILE))
                return self.json({"saved": True})
            except OSError as e:
                return self.json({"saved": False, "error": str(e)})
        if u.path == "/stick/keep" and keeper:
            try: data = json.loads(body)
            except Exception: data = {}
            return self.json(keeper.keep(data.get("url"), data.get("title"), data.get("source"), data.get("thumb")))
        if u.path == "/proxy/clear" and cache:
            cache.clear(); return self.json({"cleared": True, "cache": cache.info()})
        self.send_error(404)

    def json(self, obj, status=200):
        data = json.dumps(obj).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers(); self.wfile.write(data)

    def proxy(self, u):
        url = urllib.parse.parse_qs(u.query).get("url", [""])[0]
        if not re.match(r"^https?://", url): self.send_error(400, "url must be http(s)"); return
        source, title = url, None
        site = ytdlp_site(url)
        if site:
            info = resolve_video(url)
            if "error" in info:
                if not info.get("blocked"): logev("error", f"{site}.resolve", f"{url[:80]}: {info['error']}")
                self.send_error(502, f"{'Vimeo' if site == 'vimeo' else 'YouTube'}: {info['error']}"); return
            url, source, title = info["key"], info["url"], info["title"]
        kept = keeper.file_for(url) if keeper else None     # a clip kept while it plays goes on from its file
        if kept:
            f = self.send_file_head(kept)
            if f:
                try: self.copyfile(f, self.wfile)
                except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError): pass
                finally: f.close()
            return
        if source.startswith("ytdlp:"):                     # comes only in pieces: fetched whole into the cache, then played from there
            if not cache: self.send_error(502, "Vimeo: this video comes only in pieces, which needs the cache"); return
            if not cache.complete_file(url):
                cache.fetch(url, source, title)
                k, t0 = cache.key(url), time.time()
                while k in cache.fetching and time.time() - t0 < 600:
                    grow = cache.growing.get(k)
                    if grow and grow["total"] and not grow["ended"]: return self.send_growing(grow)      # its size is known: played while it arrives
                    time.sleep(0.1)
                if not cache.complete_file(url):
                    logev("error", "vimeo.pieces", f"could not fetch {url[:80]} whole")
                    self.send_error(502, "Vimeo: could not fetch this video"); return
        if cache:
            local = cache.complete_file(url)
            if local:
                f = self.send_file_head(local)
                if f:
                    try: self.copyfile(f, self.wfile)
                    finally: f.close()
                return
            # a still picture passes through uncached: the cache holds clips, and would file it as one
            if cache.fetch_on_play and not re.search(r"\.(png|jpe?g|gif|webp|avif|svg|bmp)$", urllib.parse.urlparse(url).path, re.I): cache.fetch(url, source, title)
        rng = piece_range(self.headers.get("Range"))
        r = err = None
        for attempt in range(3):                       # a reset connection or a failed name lookup often works a moment later
            try: r = upstream(source, rng); break
            except urllib.error.HTTPError as e: err = e; break
            except Exception as e: err = e; time.sleep(0.4 * (attempt + 1))
        if r is None:
            logev("error", "proxy.upstream", f"upstream failed for {source[:80]}: {err}")
            self.send_error(502, f"upstream failed: {err}"); return
        # where this answer starts and ends in the file, to pick it up again if the source breaks off
        m = re.match(r"bytes (\d+)-(\d+)/", r.headers.get("Content-Range") or "")
        start, end = (int(m[1]), int(m[2])) if m else (0, None)
        if not m and r.status == 200 and (r.headers.get("Content-Length") or "").isdigit(): end = int(r.headers["Content-Length"]) - 1
        sent = resumed = 0
        try:
            self.send_response(r.status)
            for h in ("Content-Type", "Content-Length", "Content-Range", "Last-Modified", "ETag"):
                v = r.headers.get(h)
                if v: self.send_header(h, v)
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            try:
                while True:
                    try: chunk = r.read(CHUNK)
                    except (OSError, http.client.HTTPException): chunk = b""
                    if not chunk:
                        if end is None or start + sent > end or resumed >= 8: break
                        resumed += 1; r.close(); time.sleep(0.3)
                        try: r = upstream(source, f"bytes={start + sent}-{end}")
                        except Exception as e:
                            logev("warn", "proxy.upstream", f"stream broke off at {start + sent} for {source[:80]}: {e}"); break
                        if r.status != 206: break
                        continue
                    self.wfile.write(chunk); sent += len(chunk)
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                pass                                   # the browser moved on, normal for video
        finally:
            r.close()

def already_running(port):
    """True if a VJ Elato server answers on this port."""
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/proxy/info", timeout=1.5) as r:
            return "stickLibrary" in json.loads(r.read().decode("utf-8"))
    except Exception: return False

if __name__ == "__main__":
    # The port may be taken. By another VJ Elato: show that one and stop. By anything else: take
    # the next free one of the following ten (the pages only use relative addresses).
    class Server(ThreadingHTTPServer):
        allow_reuse_address = os.name != "nt"      # on Windows that option lets two servers share a port unnoticed
        # How many connections may wait to be taken up. Python's five is for a toy: two pages loading their scripts at once,
        # or a tab of thumbnails, ask for more than that in one instant, and Windows refuses the ones over (measured
        # 2026-12-11: of bursts of sixty at once, one connection in five was lost with five, none with 128). The browser then shows a broken picture or a page that never starts.
        request_queue_size = 128
    srv = None
    for port in range(PORT, PORT + 11):
        try: srv = Server(("127.0.0.1", port), Handler); PORT = port; break
        except OSError:
            if OPEN and already_running(port):
                print(f"VJ Elato is already running at http://localhost:{port}/ ; opening it.")
                webbrowser.open(f"http://localhost:{port}/"); sys.exit(0)
            print(f"  port {port} is in use, trying the next one")
    if not srv: sys.exit(f"no free port between {PORT} and {PORT + 10}")
    srv.daemon_threads = True
    slog = SessionLog()
    print(f"  log: {slog.current()}" + (f"  and {slog.current('stick')}" if STAGED and stick_present() else ""))
    url = f"http://localhost:{PORT}/"
    print(f"VJ Elato: serving {ROOT}\n  {url}   (Ctrl+C to stop)")
    print(f"  clips: {STICK}" + ("" if stick_present() else "  (not present right now)") + ("  (read-only: no cache, collections are not saved)" if READ_ONLY else ""))
    if not PROXY_ON: print("  proxy off")
    elif cache: print(f"  proxy on, cache {CACHE_DIR} ({cache.used()/1e9:.2f}/{CACHE_CAP/1e9:.1f} GB used, {cache.info()['count']} clips)")
    else: print("  proxy on, cache off")
    if PROXY_ON: print(f"  youtube via {YTDLP[-1]}, up to {YT_MAX}p, {'quality follows the measured link' if ADAPT else 'fixed quality'}" if YTDLP else "  youtube off (no yt-dlp found)")
    if OPEN: threading.Timer(0.8, lambda: webbrowser.open(url)).start()
    try: srv.serve_forever()
    except KeyboardInterrupt: pass
