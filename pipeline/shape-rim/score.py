# Cwd-relative session instrument (run from a scratch directory; needs Chrome and the glass masters in
# packages/refraction/assets, and `pnpm --filter @podlink/icons build` first).
# python3 score.py <ios|superellipse> slug… — the built static flat, with its canvas rim and with the rim
# stripped, against the light glass master, over the EDGE BAND only: pixels within 40 px (of 1024) of the
# master's outer edge that are opaque on both sides. Two figures per column: at 1024, and after a 4x4 box
# average (256, the audit's scoring size). The audit's `central` crop cannot see the rim at all.
import numpy as np, os, re, subprocess, sys, pathlib
from geom import geom, load
R = str(pathlib.Path(__file__).resolve().parents[2])
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
shape, slugs = sys.argv[1], sys.argv[2:]
suffix = "" if shape == "superellipse" else f"-{shape}"
os.makedirs("score", exist_ok=True)

def raster(svg, out, size=1024):
    open("score/_i.svg", "w").write(svg)
    open("score/_w.html", "w").write(f'<!doctype html><html><head><style>html,body{{margin:0;padding:0}}img{{width:{size}px;height:{size}px;display:block}}</style></head><body><img src="_i.svg"></body></html>')
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", f"--screenshot={os.path.abspath(out)}", f"--window-size={size},{size}",
                    "--default-background-color=00000000", os.path.abspath("score/_w.html")], check=True, capture_output=True)

def strip(svg):
    out, n = re.subn(r'<g><defs><path id="[^"]+-rim-o".*</g></g></g>(?=</g></svg>$)', "", svg, flags=re.S)
    assert n == 1, "no rim found"
    return out

box = lambda a: a.reshape(256, 4, 256, 4, -1).mean((1, 3))
rows = []
for slug in slugs:
    g = load(f"{R}/packages/refraction/assets/{slug}.png")
    s, _ = geom(g[..., 3])
    svg = open(f"{R}/packages/icons/static/icons/{slug}{suffix}.svg").read()
    res = []
    for tag, text in (("none", strip(svg)), ("rim", svg)):
        out = f"score/{slug}{suffix}-{tag}.png"
        raster(text, out)
        f = load(out)
        m = (s >= 0) & (s < 40) & (g[..., 3] >= 250) & (f[..., 3] >= 250)
        m2 = box(m[..., None].astype(float))[..., 0] >= 1
        res += [np.sqrt(((f - g)[..., :3][m] ** 2).mean()), np.sqrt(((box(f) - box(g))[..., :3][m2] ** 2).mean())]
    rows.append(res)
    print(f"{slug:16s} {shape}: none {res[0]:6.2f} / {res[1]:6.2f}   rim {res[2]:6.2f} / {res[3]:6.2f}")
m = np.array(rows).mean(0)
print(f"{'MEAN':16s} {shape}: none {m[0]:6.2f} / {m[1]:6.2f}   rim {m[2]:6.2f} / {m[3]:6.2f}   ({len(rows)} pairs)")
