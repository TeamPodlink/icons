# Optical placement

The complete play glyph is translated 1.3 SVG units left (41.6 points on a 1024-point canvas, 4.0625% of the width), preserving its scale and vertical placement. The prior placement centered its filled area but left the long right-hand tip visually crowded against the edge. The revised placement balances the silhouette’s bounds with the rightward optical allowance of a play triangle.

The same transform is stored in this bundle’s Assets/icon.svg, ../icon.svg, and ../badge.svg. Square, Squircle, and their dark renders inherit it. Keep the background full bleed and do not independently reposition the white center or colored ribbons.
