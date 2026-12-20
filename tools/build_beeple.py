"""Builds catalog/beeple.json: the videos of beeple's Vimeo channel of free VJ loops.

beeple (Mike Winkelmann) gives his VJ clips away: "All videos are released under the Creative
Commons license ... available for both commercial and non-commercial work in ANY form"
(https://www.beeple-crap.com/vjloops). The videos stay on Vimeo; this file only holds what a card
needs to show one: its number, title, length, year and the address of its picture.

    python tools/build_beeple.py [path to yt-dlp]

The list comes from yt-dlp's flat listing of the channel, each video's details from Vimeo's
oEmbed answer (asked with curl: this machine's Python cannot verify TLS). A video whose details
cannot be had keeps its title and gets no length or picture; the tool then asks for the picture
through the local server when the card is shown.
"""
import json, os, shutil, subprocess, sys, time, urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHANNEL = "https://vimeo.com/channels/beeple"
OUT = os.path.join(ROOT, "catalog", "beeple.json")

def ytdlp():
    if len(sys.argv) > 1: return [sys.argv[1]]
    for name in ("yt-dlp.exe", "yt-dlp"):
        p = os.path.join(ROOT, name)
        if os.path.isfile(p): return [p] if name.endswith(".exe") else [sys.executable, p]
    found = shutil.which("yt-dlp")
    if not found: sys.exit("yt-dlp not found: give its path as the argument")
    return [found]

def oembed(num):
    url = "https://vimeo.com/api/oembed.json?width=640&url=" + urllib.parse.quote(f"https://vimeo.com/{num}", safe="")
    for attempt in range(3):
        r = subprocess.run(["curl", "-s", "-m", "30", "-A", "vj-elato catalog builder", url], capture_output=True, text=True, encoding="utf-8", errors="replace")
        try: return json.loads(r.stdout)
        except Exception: time.sleep(1.5 * (attempt + 1))
    return {}

def main():
    r = subprocess.run([*ytdlp(), "--flat-playlist", "--no-warnings", "-J", CHANNEL], capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=900)
    if r.returncode != 0: sys.exit("listing failed: " + (r.stderr or "").strip()[-300:])
    listing = json.loads(r.stdout)
    items, bare = [], 0
    for e in listing.get("entries") or []:
        num = str(e.get("id") or "")
        if not num.isdigit(): continue
        d = oembed(num)
        it = {"id": num, "t": (d.get("title") or e.get("title") or num).strip()}
        if d.get("duration"): it["d"] = int(d["duration"])
        if d.get("thumbnail_url"): it["th"] = d["thumbnail_url"]
        if d.get("upload_date"): it["y"] = int(str(d["upload_date"])[:4])
        if not d: bare += 1
        items.append(it)
        print(f"  {len(items):3d}  {it['t'][:50]:50s} {it.get('d', '?')} s", flush=True)
        time.sleep(0.25)
    out = {"generated": time.strftime("%Y-%m-%d"), "source": CHANNEL, "name": listing.get("title") or "beeple",
           "licence": "Creative Commons, free for commercial and non-commercial work in any form (beeple-crap.com/vjloops)",
           "items": items}
    json.dump(out, open(OUT, "w", encoding="utf-8"), separators=(",", ":"), ensure_ascii=False)
    print(f"{len(items)} videos written to {OUT} ({bare} without details)")

if __name__ == "__main__": main()
