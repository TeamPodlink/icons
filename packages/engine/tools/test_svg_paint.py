import unittest
import xml.etree.ElementTree as ET
from io import BytesIO

import numpy as np
from PIL import Image, PngImagePlugin

from recipe_color import read_ictool_render, srgb_to_render
from svg_paint import SvgArtwork, bounds, stroke_outline
from svg_geometry import parse_path


def artwork(contents, root_attrs=""):
    return SvgArtwork(ET.fromstring(
        f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" '
        f'viewBox="0 0 1024 1024" {root_attrs}>{contents}</svg>'
    )).layers({})


def projected_t(fill, point):
    start = np.array([fill["x0"], fill["y0"]])
    axis = np.array([fill["x1"], fill["y1"]]) - start
    return (np.array(point) - start) @ axis / (axis @ axis)


class SvgPaintTest(unittest.TestCase):
    def test_inherited_fill_rule_and_opacity(self):
        layers = artwork("""
            <g fill="currentColor" color="#e30" fill-rule="evenodd" fill-opacity="50%" opacity=".8">
                <g opacity=".5"><path d="M0 0H20V20H0Z" color="blue"/></g>
                <path d="M5 5H30V30H5Z" fill="inherit" fill-opacity=".2"/>
                <path d="M0 0H90V90Z" fill="none"/>
            </g>
        """)
        self.assertEqual([layer["t"] for layer in layers], ["begin", "path", "path", "end"])
        self.assertEqual(layers[0]["op"], .8)
        self.assertEqual(layers[1]["fill"]["c"], srgb_to_render([0, 0, 1]))
        self.assertEqual(layers[1]["rule"], "evenodd")
        self.assertEqual(layers[1]["op"], .25)
        self.assertEqual(layers[2]["op"], .2)

    def test_inline_style_takes_precedence(self):
        layers = artwork("""
            <path d="M0 0H20V20H0Z" fill="red" fill-rule="nonzero"
                  style="fill:rgba(0 255 0 / 75%); fill-rule: evenodd; opacity: .5 !important"/>
        """)
        self.assertEqual(layers[0]["fill"]["c"], srgb_to_render([0, 1, 0]))
        self.assertEqual(layers[0]["rule"], "evenodd")
        self.assertEqual(layers[0]["op"], .375)

    def test_split_preserves_document_order_and_same_paint_overlap(self):
        layers = artwork("""
            <defs><path id="unused" d="M0 0H400V400Z" fill="blue"/></defs>
            <g fill-rule="evenodd">
                <path d="M0 0H60V60H0Z" fill="red"/>
                <path d="M5 5H65V65H5Z" fill="red"/>
                <path d="M10 10H70V70H10Z" fill="blue"/>
                <path d="M15 15H75V75H15Z" fill="red"/>
            </g>
        """)
        reds_and_blues = [[1, 0, 0], [1, 0, 0], [0, 0, 1], [1, 0, 0]]
        self.assertEqual([l["fill"]["c"] for l in layers], list(map(srgb_to_render, reds_and_blues)))
        self.assertEqual([l["seg"][0] for l in layers], [0, 5, 10, 15])

    def test_object_bounding_box_gradient_transform_and_inherited_stops(self):
        [layer] = artwork("""
            <defs>
                <linearGradient id="stops" x2="0%" y2="100%">
                    <stop stop-color="#f80"/>
                    <stop offset="50%" style="stop-color: red;stop-opacity:.8"/>
                    <stop offset="1" stop-color="#00f"/>
                </linearGradient>
                <linearGradient id="ramp" xlink:href="#stops" gradientTransform="rotate(90 .5 .5)"/>
            </defs>
            <path d="M10 20H210V120H10Z" transform="translate(20 40)" fill="url('#ramp')"/>
        """)
        f = layer["fill"]
        self.assertAlmostEqual(projected_t(f, (230, 80)), 0)
        self.assertAlmostEqual(projected_t(f, (30, 140)), 1)
        self.assertEqual(f["as"][f["st"].index(.5)], .8)
        self.assertIn(.5, f["st"])

    def test_user_space_gradient_uses_element_transform(self):
        [layer] = artwork("""
            <linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="10" y2="10"
                            gradientTransform="translate(20 30)">
                <stop stop-color="black"/><stop offset="1" stop-color="white"/>
            </linearGradient>
            <g transform="translate(100 200)">
                <rect width="100" height="100" transform="scale(2 5)" fill="url(#g)"/>
            </g>
        """)
        self.assertAlmostEqual(projected_t(layer["fill"], (140, 350)), 0)
        self.assertAlmostEqual(projected_t(layer["fill"], (160, 400)), 1)
        self.assertAlmostEqual(projected_t(layer["fill"], (160, 350)), .5)

    def test_bounding_box_radial_gradient_is_elliptical_after_transform(self):
        [layer] = artwork("""
            <radialGradient id="g" fx="40%" gradientTransform="translate(.1 0)">
                <stop stop-color="white"/><stop offset="1" stop-color="black"/>
            </radialGradient>
            <rect width="200" height="80" x="50" y="30" fill="url(#g)"/>
        """)
        f = layer["fill"]
        matrix = np.reshape(f["m"], (2, 3))
        np.testing.assert_allclose(matrix @ [170, 70, 1], [0, 0], atol=1e-9)
        np.testing.assert_allclose(matrix @ [270, 70, 1], [1, 0])
        np.testing.assert_allclose(matrix @ [170, 110, 1], [0, 1])
        np.testing.assert_allclose(f["focal"], [-.2, 0, 0])

    def test_cubic_bounds_exclude_control_points(self):
        np.testing.assert_allclose(bounds(parse_path("M0 0C0 100 100 100 100 0")), (0, 0, 100, 75))

    def test_compact_arc_flags(self):
        self.assertEqual(parse_path("M0 0A5 5 0 0110 0"),
                         parse_path("M0 0A5 5 0 0 1 10 0"))

    def test_stroke_outline_connects_arcs_to_following_segments(self):
        props = {"stroke": "white", "stroke-width": "2", "stroke-linecap": "round"}
        outline = stroke_outline("M10.525 7.61A8.854 8.854 0 0 1 16 5.728C20.9 5.728 24.888 9.7 24.888 14.625", props)
        for segment, following in zip(outline, outline[1:] + outline[:1]):
            np.testing.assert_array_equal(segment[-1], following[0])

    def test_empty_clip_leaves_artwork_visible(self):
        [layer] = artwork("""
            <defs><clipPath id="empty"/></defs>
            <g clip-path="url(#empty)"><rect width="20" height="20" fill="red"/></g>
        """)
        self.assertNotIn("clips", layer)

    def test_srgb_ground_truth_converts_to_recipe_space(self):
        buffer = BytesIO()
        metadata = PngImagePlugin.PngInfo()
        metadata.add(b"sRGB", b"\0")
        Image.new("RGBA", (1, 1), (162, 56, 255, 127)).save(buffer, format="PNG", pnginfo=metadata)
        buffer.seek(0)
        np.testing.assert_array_equal(read_ictool_render(buffer)[0, 0], [150, 63, 246, 127])


if __name__ == "__main__":
    unittest.main()
