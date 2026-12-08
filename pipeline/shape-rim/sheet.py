# Cwd-relative session instrument (run from a scratch directory; needs Chrome, PIL, the glass masters).
# python3 sheet.py <before-dir> <after-dir> <out.png> slug… — the comparison sheet: house-squircle flat
# before / after, iOS-shape flat after, light glass master; at 256 px, and at 32 and 16 px (true size and
# pixel-zoomed), on a light and a dark page. Chrome rasterises every tile at device scale 1; PIL only
# crops, zooms (nearest neighbour) and labels.
import os, subprocess, sys, pathlib
from PIL import Image, ImageDraw, ImageFont
R = str(pathlib.Path(__file__).resolve().parents[2])
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
before, after, out, slugs = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2]), sys.argv[3], sys.argv[4:]
COLS = [("squircle, before", lambda s: f"{before}/{s}.svg"), ("squircle, rim", lambda s: f"{after}/{s}.svg"),
        ("iOS shape, rim", lambda s: f"{after}/{s}-ios.svg"), ("Liquid Glass", lambda s: f"{R}/packages/refraction/assets/{s}.png")]
PITCH, PAD = 276, 20
W, H = PAD + 4 * PITCH + 4 * 52 + 20, PAD + len(slugs) * PITCH
os.makedirs("sheet", exist_ok=True)
shots = {}
for theme, bg in (("light", "#ffffff"), ("dark", "#111113")):
    tiles = []
    for r, s in enumerate(slugs):
        y = PAD + r * PITCH
        for c, (_, src) in enumerate(COLS):
            tiles.append(f'<img src="file://{src(s)}" style="left:{PAD + c * PITCH}px;top:{y}px;width:256px;height:256px">')
            x = PAD + 4 * PITCH + c * 52
            tiles.append(f'<img src="file://{src(s)}" style="left:{x}px;top:{y}px;width:32px;height:32px">')
            tiles.append(f'<img src="file://{src(s)}" style="left:{x}px;top:{y + 52}px;width:16px;height:16px">')
    html = f'<!doctype html><html><head><style>html,body{{margin:0;background:{bg}}}img{{position:absolute;display:block}}</style></head><body>{"".join(tiles)}</body></html>'
    open(f"sheet/{theme}.html", "w").write(html)
    png = os.path.abspath(f"sheet/{theme}.png")
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--force-device-scale-factor=1", f"--screenshot={png}", f"--window-size={W},{H}",
                    "--allow-file-access-from-files", os.path.abspath(f"sheet/{theme}.html")], check=True, capture_output=True)
    shots[theme] = Image.open(png).convert("RGB")
try: font = ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", 15)
except OSError: font = ImageFont.load_default()
Z32, Z16 = 5, 8
panel_w = PAD + 4 * PITCH + 4 * 52 + 4 * (32 * Z32 + 10) + 4 * (16 * Z16 + 10) + 20
HEAD = 56
sheet = Image.new("RGB", (panel_w, 2 * (HEAD + H)), "#ffffff")
for p, (theme, bg, fg) in enumerate((("light", "#ffffff", "#111111"), ("dark", "#111113", "#eeeeee"))):
    y0 = p * (HEAD + H)
    d = ImageDraw.Draw(sheet); d.rectangle([0, y0, panel_w, y0 + HEAD + H], fill=bg)
    shot = shots[theme]
    sheet.paste(shot.crop((0, 0, PAD + 4 * PITCH + 4 * 52, H)), (0, y0 + HEAD))
    for c, (label, _) in enumerate(COLS):
        d.text((PAD + c * PITCH, y0 + 18), f"{label} · 256", fill=fg, font=font)
    xs = PAD + 4 * PITCH
    d.text((xs, y0 + 8), "32 and 16 px,", fill=fg, font=font); d.text((xs, y0 + 28), "true size (1x)", fill=fg, font=font)
    xz = xs + 4 * 52
    d.text((xz, y0 + 18), f"32 px, zoomed {Z32}x: before · rim · iOS rim · glass", fill=fg, font=font)
    xz16 = xz + 4 * (32 * Z32 + 10)
    d.text((xz16, y0 + 18), f"16 px, zoomed {Z16}x: same order", fill=fg, font=font)
    for r in range(len(slugs)):
        y = PAD + r * PITCH
        for c in range(4):
            x = xs + c * 52
            t32 = shot.crop((x - 2, y - 2, x + 34, y + 34)).resize((36 * Z32, 36 * Z32), Image.NEAREST)
            sheet.paste(t32.crop((0, 0, 32 * Z32 + 10, 36 * Z32)), (xz + c * (32 * Z32 + 10), y0 + HEAD + y))
            t16 = shot.crop((x - 2, y + 50, x + 18, y + 70)).resize((20 * Z16, 20 * Z16), Image.NEAREST)
            sheet.paste(t16.crop((0, 0, 16 * Z16 + 10, 20 * Z16)), (xz16 + c * (16 * Z16 + 10), y0 + HEAD + y))
sheet.save(out)
print(out, sheet.size)
