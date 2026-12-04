#!/usr/bin/env python3
"""Download the self-hosted font files into /fonts.

Run this once on any computer that has internet access:

    python3 tools/get_fonts.py

It downloads the exact fonts the site uses - Inter (400/500/600/700) and
Space Grotesk (500/600/700), both OFL-licensed - as .woff2 files into the
fonts/ folder. The site's css/fonts.css already points at these filenames,
so once they're here the site serves every font from your own domain and
never contacts Google. The files come from Fontsource (the same fonts,
packaged for self-hosting) over the jsDelivr CDN.

After it finishes, commit the fonts/ folder and deploy as usual.
"""
import os, sys, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONTS = os.path.join(ROOT, "fonts")
BASE = "https://cdn.jsdelivr.net/npm"

JOBS = []
for w in (400, 500, 600, 700):
    for sub in ("latin", "latin-ext"):
        JOBS.append((f"@fontsource/inter@5/files/inter-{sub}-{w}-normal.woff2",
                     f"inter-{sub}-{w}-normal.woff2"))
for w in (500, 600, 700):
    for sub in ("latin", "latin-ext"):
        JOBS.append((f"@fontsource/space-grotesk@5/files/space-grotesk-{sub}-{w}-normal.woff2",
                     f"space-grotesk-{sub}-{w}-normal.woff2"))

def main():
    os.makedirs(FONTS, exist_ok=True)
    ok = 0
    for path, name in JOBS:
        url = f"{BASE}/{path}"
        dest = os.path.join(FONTS, name)
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=30) as r:
                data = r.read()
            if len(data) < 500:
                raise ValueError("file too small, likely not a font")
            with open(dest, "wb") as f:
                f.write(data)
            print(f"  ok  {name}  ({len(data)//1024} KB)")
            ok += 1
        except Exception as e:
            print(f"  FAIL {name}: {e}", file=sys.stderr)
    print(f"\n{ok}/{len(JOBS)} fonts saved to fonts/")
    if ok != len(JOBS):
        print("Some files failed - re-run, or download them manually from fontsource.org.")
        sys.exit(1)
    print("Done. Commit the fonts/ folder and deploy.")

if __name__ == "__main__":
    main()
