#!/usr/bin/env python3
"""Patch, render, and score the recomposer Podcasts-Liquid.svg person block."""

import argparse
from pathlib import Path
import subprocess

import numpy as np
from PIL import Image

ap = argparse.ArgumentParser(description=__doc__)
ap.add_argument("--scratch", required=True, type=Path)
ap.add_argument("--svg", required=True, type=Path, help="original recomposer Podcasts-Liquid.svg")
ap.add_argument("--ground-truth", required=True, type=Path, help="1024×1024 ictool reference PNG")
ap.add_argument("--chrome", default="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
a = ap.parse_args()
S = a.scratch.resolve()
CALIBRATION = Path(__file__).resolve().parents[2] / "calibration"

BASE = a.svg.read_text(encoding="utf-8")
with Image.open(a.ground_truth) as image:
    GT = np.asarray(image.convert("RGBA"), dtype=np.float32)
with Image.open(CALIBRATION / "person-mask-1024.png") as image:
    pm = np.asarray(image.convert("L")) > 128
vis = GT[..., 3] > 0
yy = np.mgrid[0:1024, 0:1024][0]
HEAD = pm & (yy < 555); TORSO = pm & (yy >= 555) & (yy < 880); CAP = pm & (yy >= 880)

S.mkdir(parents=True, exist_ok=True)

def render_score(svg_text, name):
    p = S / f"{name}.svg"
    p.write_text(svg_text, encoding="utf-8")
    out = S / f"{name}.png"
    subprocess.run([a.chrome, "--headless=new", "--disable-gpu", "--hide-scrollbars",
                    f"--screenshot={out}", "--window-size=1024,1024",
                    "--default-background-color=00000000", p.as_uri()],
                   check=True, capture_output=True)
    r = np.asarray(Image.open(out).convert("RGBA")).astype(np.float32)
    d = r[..., :3] - GT[..., :3]
    vr = np.sqrt(np.mean(d[vis]**2))
    pr = np.sqrt(np.mean(d[pm & vis]**2))
    print(f"{name:24s} visible {vr:6.3f}  person {pr:6.3f}  head {np.sqrt(np.mean(d[HEAD&vis]**2)):5.2f} "
          f"torso {np.sqrt(np.mean(d[TORSO&vis]**2)):5.2f} cap {np.sqrt(np.mean(d[CAP&vis]**2)):5.2f}")
    return vr, pr

def patch(svg, repls):
    for old, new in repls:
        assert old in svg, f"NOT FOUND: {old[:60]}"
        svg = svg.replace(old, new)
    return svg

GR1_OLD = '<linearGradient id="gr1" x1="0" y1="375" x2="0" y2="690" gradientUnits="userSpaceOnUse">\n<stop offset="0" stop-color="#F7ECFF"/><stop offset="1" stop-color="#EBDAF9"/>\n</linearGradient>'
GR1_NEW = '<linearGradient id="gr1" x1="0" y1="375" x2="0" y2="690" gradientUnits="userSpaceOnUse">\n<stop offset="0" stop-color="#F6EBFE"/><stop offset="0.55" stop-color="#F6EAFE"/><stop offset="0.72" stop-color="#EEDFF9"/><stop offset="1" stop-color="#EBDAF9"/>\n</linearGradient>'

# cg: dip earlier (0.31->0.29, 0.325->0.303) and darker cap sector (0.86: .35->?, 1: .30->?)
def cg_variant(dip_start, dip_end, a86, a100):
    old = ('<stop offset="0.31" stop-color="#500091" stop-opacity="0.72"/>\n'
           '<stop offset="0.325" stop-color="#500091" stop-opacity="0.16"/>')
    new = (f'<stop offset="{dip_start}" stop-color="#500091" stop-opacity="0.72"/>\n'
           f'<stop offset="{dip_end}" stop-color="#500091" stop-opacity="0.16"/>')
    old2 = ('<stop offset="0.86" stop-color="#30006B" stop-opacity="0.35"/>\n'
            '<stop offset="1" stop-color="#30006B" stop-opacity="0.30"/>')
    new2 = (f'<stop offset="0.86" stop-color="#30006B" stop-opacity="{a86}"/>\n'
            f'<stop offset="1" stop-color="#30006B" stop-opacity="{a100}"/>')
    return [(old, new), (old2, new2)]

if __name__ == "__main__":
    render_score(BASE, "v-base")
    svgA = patch(BASE, [(GR1_OLD, GR1_NEW)])
    render_score(svgA, "v-A-headtone")
    svgAB1 = patch(svgA, cg_variant("0.29", "0.303", "0.35", "0.30"))
    render_score(svgAB1, "v-AB-dip")
    svgAB2 = patch(svgA, cg_variant("0.29", "0.303", "0.50", "0.42"))
    render_score(svgAB2, "v-AB-dipdark")
    svgAB3 = patch(svgA, cg_variant("0.29", "0.303", "0.60", "0.50"))
    render_score(svgAB3, "v-AB-dipdarker")
