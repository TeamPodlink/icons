"""Regression cases for the read-only stroke audit, independent of generated exports."""

import io
import json
import tempfile
import unittest
import xml.etree.ElementTree as ET
from contextlib import redirect_stdout
from pathlib import Path
from runpy import run_path
from unittest.mock import patch

HERE = Path(__file__).resolve().parent
module = run_path(str(HERE / "audit-strokes.py"))
audit = module["audit"]


def glyph(asset):
    return list(audit((HERE.parent / "platforms" / asset).read_text()))


def circle(r, x=0):
    return f"M{x + r} 0A{r} {r} 0 1 0 {x - r} 0A{r} {r} 0 1 0 {x + r} 0Z"


class StrokeAuditTests(unittest.TestCase):
    def test_instagram_keeps_flash_separate(self):
        frame, lens = glyph("instagram/Instagram.icon/Assets/Glyph.svg")
        self.assertEqual((frame["kind"], frame["contours"]), ("closed", [0, 1]))
        self.assertEqual((lens["kind"], lens["contours"]), ("ring", [3, 4]))
        self.assertAlmostEqual(frame["width"], 90.09, places=1)
        self.assertAlmostEqual(lens["radius"], 211.73, places=1)

    def test_pocket_casts_softened_ends(self):
        rows = glyph("pocketcasts/PocketCasts.icon/Assets/Path.svg")
        outer, inner = [r for r in rows if r["path"] == 0]
        for row, width in [(outer, 10.56), (inner, 9.22)]:
            self.assertEqual(row["kind"], "butt-arc")
            self.assertTrue(row["large"] and row["sweep"])
            self.assertAlmostEqual(row["width"], width, places=2)
            self.assertGreater(row["deviation"], 0.1)
        json.dumps(rows, allow_nan=False)

    def test_podfriend_intervening_details_include_use_elements(self):
        mouth, eye = glyph("podfriend/Podfriend.icon/Assets/icon.svg")
        self.assertEqual(
            (mouth["kind"], mouth["fillPath"], mouth["intervening"]), ("border-above", 0, 2)
        )
        self.assertEqual((eye["kind"], eye["fillPath"], eye["intervening"]), ("border-above", 4, 3))
        self.assertGreater(mouth["deviation"], mouth["p95Deviation"])

    def test_kofi_shared_mug(self):
        # The original bundle has an extra white silhouette under the charcoal
        # one. Remove that occluded copy to reproduce the three visible fills.
        svg = ET.parse(HERE.parent / "platforms/kofi/Kofi.icon/Assets/icon.svg")
        group = svg.find(".//{*}g[@mask]")
        self.assertEqual(
            [path.get("fill") for path in group[:4]], ["white", "white", "#202020", "white"]
        )
        del group[1]
        outer, dark = audit(ET.tostring(group))
        self.assertEqual((outer["kind"], dark["kind"]), ("border-behind", "border-behind"))
        self.assertAlmostEqual(outer["width"], 30.4, places=1)
        stack = outer["stack"]
        self.assertEqual(stack["fillPath"], dark["fillPath"])
        white, charcoal = stack["strokes"]
        self.assertEqual((white["paint"], charcoal["paint"]), ("white", "#202020"))
        self.assertAlmostEqual(white["width"], 64.5, places=1)
        self.assertAlmostEqual(charcoal["width"], 34.1, places=1)

    def test_fill_rule_and_off_center_hole(self):
        d = circle(10) + circle(8)
        self.assertFalse(list(audit(f'<svg><path d="{d}"/></svg>')))
        (ring,) = audit(f'<svg style="fill-rule:evenodd"><path d="{d}"/></svg>')
        self.assertAlmostEqual(ring["width"], 2, places=2)
        d = circle(10) + circle(8, x=1)
        self.assertFalse(list(audit(f'<svg fill-rule="evenodd"><path d="{d}"/></svg>')))

    def test_caps_and_implicit_close(self):
        cases = {
            "round-line": "M2 0H8A2 2 0 0 1 8 4H2A2 2 0 0 1 2 0Z",
            "round-arc": "M0 -10A10 10 0 0 1 10 0A1 1 0 0 1 8 0A8 8 0 0 0 0 -8A1 1 0 0 1 0 -10Z",
            "butt-arc": "M10 0A10 10 0 0 1 -10 0H-8A8 8 0 0 0 8 0",
        }
        for kind, d in cases.items():
            with self.subTest(kind=kind):
                (row,) = audit(f'<svg><path d="{d}"/></svg>')
                self.assertEqual(row["kind"], kind)
                self.assertAlmostEqual(row["width"], 4 if kind == "round-line" else 2, places=2)

    def test_wider_sweep_is_opt_in(self):
        d = circle(10) + circle(8, x=0.08)
        svg = f'<svg fill-rule="evenodd"><path d="{d}"/></svg>'
        self.assertFalse(list(audit(svg)))
        (row,) = audit(svg, tolerance=0.05)
        self.assertEqual(row["kind"], "ring")
        self.assertGreater(row["deviation"] / row["width"], 0.02)
        self.assertFalse(list(audit(svg)))

    def test_combined_scan_tracks_styles_without_counting_shapes_twice(self):
        svg = f'<svg fill-rule="evenodd"><path d="{circle(10) + circle(8)}"/></svg>'
        with tempfile.TemporaryDirectory() as tmp:
            for name in ("demo-square", "demo-flat-square", "demo-flat-ios", "other-square"):
                Path(tmp, name + ".svg").write_text(svg)
            args = ["audit-strokes.py", "--variant", "both", "--json", "--only", "demo"]
            output = io.StringIO()
            main = module["main"]
            with patch.dict(main.__globals__, ICONS=Path(tmp)), patch("sys.argv", args), redirect_stdout(output):
                main()
            rows = json.loads(output.getvalue())
            self.assertCountEqual(
                [(row["icon"], row["variant"]) for row in rows], [("demo", "flat"), ("demo", "glass")]
            )

    def test_skip_hidden_geometry_and_existing_strokes(self):
        path = f'<path fill-rule="evenodd" d="{circle(10) + circle(8)}"/>'
        for tag in [
            "defs",
            "mask",
            "clipPath",
            'g style="display:none"',
            'g stroke="red"',
            'g fill="none"',
        ]:
            with self.subTest(tag=tag):
                self.assertFalse(list(audit(f"<svg><{tag}>{path}</{tag.split()[0]}></svg>")))

    def test_unrelated_silhouettes_do_not_form_a_border(self):
        for attr in ['transform="translate(1 0)"', 'opacity=".5"', 'fill="red"', 'style="mask:url(#m)"']:
            with self.subTest(attr=attr):
                svg = f'<svg><path fill="red" d="{circle(10)}"/><path {attr} d="{circle(8)}"/></svg>'
                self.assertFalse(list(audit(svg)))
