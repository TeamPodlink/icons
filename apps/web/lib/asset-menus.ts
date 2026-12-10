// Copy / Download menu trees, shared by the detail toolbar's anchored
// dropdowns and the grid card's context menu. Both follow the Liquid
// Glass / Vector toggle: the SVG comes in the selected variant, and the
// Liquid Glass rasters are offered only with Liquid Glass selected.
// Vector actions serve the superellipse SVG (the only shape the site
// offers; @podlink/icons ships all three). Liquid Glass actions use the
// Default rendition, with nested submenus for AVIF and WebP sizes.

import {
  CodeXml,
  Copy,
  Download,
  FileImage,
  FolderOpen,
  Image as ImageIcon,
} from "lucide-react";
import type { ContextMenuItem } from "@/components/context-menu";
import { MaterialsIcon } from "@/components/materials-icon";
import {
  copyImage,
  copySvg,
  copyText,
  downloadAsset,
} from "@/lib/asset-actions";
import { embedHtml } from "@/lib/embed-html";
import { ICON_VARIANT_LABELS, type IconVariant } from "@/lib/icon-variant";
import {
  assetPath,
  flatFilename,
  flatPath,
  type GlassBundle,
  type Platform,
} from "@/lib/platforms";

const SIZES = [32, 64, 128, 256, 512] as const;

/** One AVIF/WebP size submenu: 32…512 of the Default rendition. */
function sizeRows(bundle: GlassBundle, format: "avif" | "webp"): ContextMenuItem[] {
  return SIZES.map((size) => ({
    label: `${size} px`,
    onSelect: () =>
      downloadAsset(
        assetPath(bundle.slug, { size, format }),
        `${bundle.slug}-${size}.${format}`
      ),
  }));
}

/** Liquid Glass rasters ride with the glass variant. A platform with no
 *  flat icon offers no variants, and its rasters are all there is. */
const offersRasters = (variants: IconVariant[]) =>
  variants.length === 0 || variants.includes("glass");

/** "SVG" when one variant is on offer (the detail page's choice), else
 *  one row per variant: "Glass SVG", "Flat SVG". */
const svgLabel = (variant: IconVariant, variants: IconVariant[]) =>
  variants.length === 1 ? "SVG" : `${ICON_VARIANT_LABELS[variant]} SVG`;

/** Copy options: the SVG in each offered variant, then (with glass) the
 *  Liquid Glass PNG and its <picture> embed. */
export function copyItemsFor(platform: Platform, variants: IconVariant[]): ContextMenuItem[] {
  const bundle = offersRasters(variants) ? platform.bundles[0] : undefined;
  return [
    ...variants.map((variant) => ({
      label: svgLabel(variant, variants),
      icon: FileImage,
      onSelect: () =>
        copySvg(
          flatPath(platform.id, "superellipse", variant),
          `${platform.name} — ${ICON_VARIANT_LABELS[variant]} SVG`
        ),
    })),
    ...(bundle
      ? [
          {
            label: "Liquid Glass PNG",
            icon: ImageIcon,
            onSelect: () => copyImage(assetPath(bundle.slug), `${bundle.title} — 1024px PNG`),
          },
          {
            label: "Liquid Glass embed HTML",
            icon: CodeXml,
            onSelect: () => copyText(embedHtml(bundle), `${bundle.title} — <picture> embed`),
          },
        ]
      : []),
  ];
}

/** Download options: the SVG in each offered variant, then (with glass)
 *  the Liquid Glass rasters (PNG 1024, AVIF and WebP sizes). */
export function downloadItemsFor(platform: Platform, variants: IconVariant[]): ContextMenuItem[] {
  const bundle = offersRasters(variants) ? platform.bundles[0] : undefined;
  return [
    ...variants.map((variant) => ({
      label: svgLabel(variant, variants),
      icon: FileImage,
      onSelect: () =>
        downloadAsset(
          flatPath(platform.id, "superellipse", variant),
          flatFilename(platform.id, "superellipse", variant)
        ),
    })),
    ...(bundle
      ? [
          {
            label: "Liquid Glass",
            icon: MaterialsIcon,
            children: [
              {
                label: "PNG 1024",
                icon: ImageIcon,
                onSelect: () => downloadAsset(assetPath(bundle.slug), `${bundle.slug}.png`),
              },
              { label: "AVIF", icon: FileImage, children: sizeRows(bundle, "avif") },
              { label: "WebP", icon: FileImage, children: sizeRows(bundle, "webp") },
            ],
          },
        ]
      : []),
  ];
}

/** Dev server only: reveal a source in Finder through the vite.config.ts
 *  /__reveal middleware. import.meta.env.DEV folds at build time, so a
 *  production build drops the rows and their fetch. */
function revealItems(platform: Platform): ContextMenuItem[] {
  if (!import.meta.env.DEV) return [];
  const reveal = (facet: "flat" | "glass") => () =>
    void fetch(`/__reveal?${new URLSearchParams({ platform: platform.id, facet })}`);
  return [
    { label: "Open icon.svg in Finder", icon: FolderOpen, onSelect: reveal("flat") },
    ...(platform.bundles.length > 0
      ? [{ label: "Open .icon in Finder", icon: FolderOpen, onSelect: reveal("glass") }]
      : []),
  ];
}

/** The one context-menu tree — Copy ▸, Download ▸ and, on the dev
 *  server, the Finder reveals. The detail's hero menu IS this list; the
 *  grid card prepends "Open details", so the two can never drift apart. */
export function menuItemsFor(platform: Platform, variants: IconVariant[]): ContextMenuItem[] {
  if (!platform.hasFlat && platform.bundles.length === 0) return revealItems(platform);
  const shown = platform.hasFlat ? variants : [];
  return [
    { label: "Copy", icon: Copy, children: copyItemsFor(platform, shown) },
    { label: "Download", icon: Download, children: downloadItemsFor(platform, shown) },
    ...revealItems(platform),
  ];
}
