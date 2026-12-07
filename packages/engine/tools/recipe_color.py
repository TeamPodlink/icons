"""Measured Icon Composer color transfer into the engine working space."""

from io import BytesIO

import numpy as np
from PIL import Image, ImageCms


_M_P3_XYZ = np.array([[0.4865709, 0.2656677, 0.1982173],
                      [0.2289746, 0.6917385, 0.0792869],
                      [0.0000000, 0.0451134, 1.0439444]])
_M_SRGB_XYZ = np.array([[0.4123908, 0.3575843, 0.1804808],
                        [0.2126390, 0.7151687, 0.0721923],
                        [0.0193308, 0.1191948, 0.9505322]])
_P3_TO_SRGB = np.linalg.inv(_M_SRGB_XYZ) @ _M_P3_XYZ
_SRGB_TO_P3 = np.linalg.inv(_P3_TO_SRGB)


def _lin(u):
    u = np.asarray(u, np.float64)
    return np.where(u <= 0.04045, u / 12.92, ((u + 0.055) / 1.055) ** 2.4)


def _enc(u):
    u = np.clip(np.asarray(u, np.float64), 0, 1)
    return np.where(u <= 0.0031308, 12.92 * u, 1.055 * u ** (1 / 2.4) - 0.055)


def srgb_to_render(rgb01):
    # sRGB color -> P3-coded engine values (0..255)
    p3 = _enc(_SRGB_TO_P3 @ _lin(np.clip(rgb01, 0, 1)))
    return [round(float(v) * 255, 1) for v in p3]


def _enc_arr(u):  # like _enc but preserves array shape for image data
    u = np.clip(np.asarray(u, np.float64), 0, 1)
    return np.where(u <= 0.0031308, 12.92 * u, 1.055 * u ** (1 / 2.4) - 0.055)


def srgb_to_render_img(rgb):
    # vectorized srgb_to_render for HxWx3 arrays (0..1) -> 0..255 floats
    return _enc_arr(np.einsum("ij,hwj->hwi", _SRGB_TO_P3, _lin(rgb))) * 255


def read_ictool_render(path, mode="RGBA"):
    """Decode an ictool PNG into Display P3 channel values for calibration."""
    with Image.open(path) as image:
        profile = image.info.get("icc_profile")
        tagged_srgb = "srgb" in image.info
        if profile:
            name = ImageCms.getProfileDescription(ImageCms.getOpenProfile(BytesIO(profile)))
            tagged_srgb = "srgb" in name.lower()
        pixels = np.asarray(image.convert(mode), dtype=np.float64)
    if tagged_srgb:
        pixels[..., :3] = np.rint(srgb_to_render_img(pixels[..., :3] / 255))
    return pixels


def p3_to_render_img(rgb):
    # vectorized p3_to_render (the display-p3 solid soft-knee law) for
    # HxWx3 arrays — measured to govern Display-P3-TAGGED raster pixels
    # too (probe-raster.py: worst 1.1/255 over the 10-color grid)
    lin = np.sign(rgb) * np.where(np.abs(rgb) <= 0.04045, np.abs(rgb) / 12.92,
                                  ((np.abs(rgb) + 0.055) / 1.055) ** 2.4)
    e = np.einsum("ij,hwj->hwi", _P3_TO_SRGB, lin)
    e = np.sign(e) * np.where(np.abs(e) <= 0.0031308, 12.92 * np.abs(e),
                              1.055 * np.abs(e) ** (1 / 2.4) - 0.055)
    A = 0.238
    e = np.where(e < 0, -A * (1 - np.exp(-np.abs(e) / A)), e)
    el = np.sign(e) * np.where(np.abs(e) <= 0.04045, np.abs(e) / 12.92,
                               ((np.abs(e) + 0.055) / 1.055) ** 2.4)
    return _enc_arr(np.einsum("ij,hwj->hwi", _SRGB_TO_P3, el)) * 255


def p3_to_render(rgb01):
    # declared display-p3 SOLID -> P3-coded render value. Measured
    # (probe-p3-solid.py, 35-color grid): the sRGB round trip is
    # EXTENDED-RANGE — in-gamut values come back exactly; only negative
    # sRGB channels are compressed, by a soft knee in mirrored-encoded
    # space (y = -a(1-exp(-|x|/a)), a = 0.238, max err 2.3/255; hard
    # clipping missed sonnet's navy by 16/255 in red). Values > 1 pass
    # through (identity within 0.005 linear). Gradient STOPS compress
    # harder — that is the separate stop law (gradient_stop_ext).
    e = _enc_ext(_P3_TO_SRGB @ _lin(rgb01))
    A = 0.238
    e = np.where(e < 0, -A * (1 - np.exp(-np.abs(e) / A)), e)
    p3 = np.clip(_enc_ext(_SRGB_TO_P3 @ _lin_ext(e)), 0, 1)
    return [round(float(v) * 255, 1) for v in p3]


# CoreSVG gradient-stop law (measured 2026-08-17, probe-gradient-law.py +
# probe-p3-gradient.py). Stops — and only stops; solid fills are exact —
# are clamped PER CHANNEL in UNCLIPPED linear sRGB (out-of-gamut
# display-p3 stops keep their extended-range values until then):
#   R' = clamp(R, -0.0258 G + 0.0018 B - 0.0009, 1.0054 - 0.0075 G)
#   G' = clamp(G, 0.0185 R + 0.0320 B, gceil(R, B))   [the original law]
#   B' = clamp(B, -0.0015 R - 0.0017 G - 0.0002, 1.0024)
# with gceil a measured 2x3 table over (R, B) clamped to [0,1] — the
# green ceiling saturates toward 1 as either other channel rises. The
# ramp is a plain lerp of the MIRROR-ENCODED clamped stops in extended
# encoded sRGB; per pixel the (possibly negative) result converts
# sRGB->P3 in linear light and only the final P3-coded value clips.
# All 18 instrument pair-curves fit at <= 1.6 RMSE (the old law left
# out-of-gamut p3 pairs at up to 4.4; podvine's field missed by 27/255
# in red under the engine's P3-coded lerp).


def _lin_ext(u):  # mirrored (extended-range) sRGB decode
    u = np.asarray(u, np.float64)
    return np.sign(u) * np.where(np.abs(u) <= 0.04045, np.abs(u) / 12.92,
                                 ((np.abs(u) + 0.055) / 1.055) ** 2.4)


def _enc_ext(u):  # mirrored (extended-range) sRGB encode
    u = np.asarray(u, np.float64)
    return np.sign(u) * np.where(np.abs(u) <= 0.0031308, 12.92 * np.abs(u),
                                 1.055 * np.abs(u) ** (1 / 2.4) - 0.055)


def gradient_stop_ext(spec):
    # resolved stop color -> transformed stop in EXTENDED encoded sRGB
    space, c = spec
    srgb = _P3_TO_SRGB @ _lin(c) if space == "p3" else _lin(np.clip(c, 0, 1))
    R, G, B = (float(v) for v in srgb)
    Rc, Bc = min(max(R, 0.0), 1.0), min(max(B, 0.0), 1.0)
    g0 = np.interp(Bc, [0.0, 0.152, 1.0], [0.9520, 0.9838, 0.9940])
    g1 = np.interp(Bc, [0.0, 0.152, 1.0], [0.9907, 0.9907, 1.0])
    return _enc_ext(np.array([
        np.clip(R, -0.0258 * G + 0.0018 * B - 0.0009, 1.0054 - 0.0075 * G),
        np.clip(G, 0.0185 * R + 0.0320 * B, g0 + (g1 - g0) * Rc),
        np.clip(B, -0.0015 * R - 0.0017 * G - 0.0002, 1.0024),
    ]))


def _ramp_to_render(e):
    # extended encoded sRGB ramp value -> P3-coded 0..255 (negatives
    # propagate through the linear-light conversion; clip only at output)
    p3 = np.clip(_enc_ext(_SRGB_TO_P3 @ _lin_ext(e)), 0, 1)
    return [round(float(v) * 255, 1) for v in p3]


def resample_law_stops(stops):
    # [(offset, spec, alpha)] -> (st, cs, als) sampling the law curve
    # densely enough that the engine's piecewise-linear P3-coded lerp
    # stays within tol. The engine lerps stored P3-coded colors; the law
    # curve lives in extended encoded sRGB, so intermediate stops are
    # inserted wherever the two disagree. Stop alpha lerps linearly in t
    # composited in encoded space (measured: the glow-probe fade's
    # implied alpha is exactly 1-t per channel in encoded sRGB).
    knots = [(float(o), gradient_stop_ext(spec), float(al)) for o, spec, al in stops]
    TOL = 0.4  # 0..255 units

    def law_at(e0, e1, u):
        return _ramp_to_render(e0 + (e1 - e0) * u)

    out = [(knots[0][0], law_at(knots[0][1], knots[0][1], 0.0), knots[0][2])]
    for (o0, e0, al0), (o1, e1, al1) in zip(knots, knots[1:]):
        seg = [(0.0, np.array(law_at(e0, e1, 0.0))), (1.0, np.array(law_at(e0, e1, 1.0)))]
        for _ in range(5 if o1 - o0 > 1e-6 else 0):  # up to 33 samples/segment
            refined = [seg[0]]
            split = False
            for (u0, c0), (u1, c1) in zip(seg, seg[1:]):
                um = (u0 + u1) / 2
                cm = np.array(law_at(e0, e1, um))
                if np.abs((c0 + c1) / 2 - cm).max() > TOL:
                    refined.append((um, cm))
                    split = True
                refined.append((u1, c1))
            seg = refined
            if not split:
                break
        for u, c in seg[1:]:
            out.append((o0 + (o1 - o0) * u, [round(float(v), 1) for v in c],
                        al0 + (al1 - al0) * u))
    return ([round(o, 4) for o, _, _ in out], [c for _, c, _ in out],
            [round(al, 3) for _, _, al in out])
