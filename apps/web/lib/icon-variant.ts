/** The three flat shapes @podlink/icons ships. The site shows and serves
 *  the superellipse only (the npm package offers all three); the /dev
 *  comparisons read the iOS one, the mask every Liquid Glass render has. */
export type VectorShape = "superellipse" | "ios" | "square";

/** The two variants of every flat icon: "glass" keeps the effects that
 *  approximate Liquid Glass and the canvas rim (the default look); "flat"
 *  drops them, leaving the mark as the brand drew it (pipeline/README.md,
 *  "Glass and flat variants: the markers"). */
export const ICON_VARIANTS = ["glass", "flat"] as const;
export type IconVariant = (typeof ICON_VARIANTS)[number];

export const ICON_VARIANT_LABELS: Record<IconVariant, string> = {
  glass: "Glass",
  flat: "Flat",
};

export function parseIconVariant(value: string | null): IconVariant {
  return value === "flat" ? "flat" : "glass";
}
