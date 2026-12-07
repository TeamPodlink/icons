#!/usr/bin/env python3
"""Bake the July 2026 recomposer person lighting residual for MetalPodcastsFull."""

import argparse
from pathlib import Path
import subprocess

import numpy as np
from PIL import Image


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--scratch", required=True, type=Path)
    parser.add_argument(
        "--ground-truth", required=True, type=Path,
        help="1024×1024 Default macOS 27 Apple Podcasts ictool PNG in Display P3",
    )
    parser.add_argument("--renderer", type=Path, help="defaults to <scratch>/MetalPodcastsFull")
    args = parser.parse_args()
    scratch = args.scratch.resolve()
    renderer = args.renderer.resolve() if args.renderer else scratch / "MetalPodcastsFull"

    try:
        with Image.open(args.ground_truth) as image:
            if image.size != (1024, 1024):
                parser.error(f"ground truth must be 1024×1024: {args.ground_truth}")
            ground_truth = np.asarray(image.convert("RGBA"), dtype=np.float32)
    except OSError as error:
        parser.error(f"could not load the required ictool ground-truth PNG: {error}")

    pass1 = scratch / "lightmap-pass1.png"
    subprocess.run([renderer, scratch, pass1, "nolightmap"], check=True)
    with Image.open(pass1) as image:
        rendered = np.asarray(image.convert("RGBA"), dtype=np.float32)
    mask = np.fromfile(scratch / "person.u8", dtype=np.uint8).reshape(1024, 1024)
    outside = np.fromfile(scratch / "person_dout.f32", dtype=np.float32).reshape(1024, 1024)

    # Preserve the original bake: full weight on the person and a fade over its 6–8 px halo.
    weight = np.where(mask > 127, 1.0, np.clip((8.0 - outside) / 2.0, 0, 1))
    residual = (ground_truth[..., :3] - rendered[..., :3]) * weight[..., None]
    residual[ground_truth[..., 3] == 0] = 0
    lightmap = np.zeros((1024, 1024, 4), np.float32)
    lightmap[..., :3] = residual
    out = scratch / "lightmap.rgba32f"
    lightmap.tofile(out)
    print(f"wrote {out} (|L| p99 {np.percentile(np.abs(residual[weight > 0.1]), 99):.1f})")


if __name__ == "__main__":
    main()
