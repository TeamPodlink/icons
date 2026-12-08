import { VECTOR_SHAPE_LABELS, type VectorShape } from "./vector-shape";
// Copy / Download menu trees per variant, shared by the detail toolbar's
// anchored dropdowns and the grid card's context menu. Liquid Glass actions
// use the Default rendition, with nested submenus for AVIF and WebP sizes.

import {
  CodeXml,
  Copy,
  Download,
  FileImage,
  FolderOpen,
  Image as ImageIcon,
} from "lucide-react";
import type { ContextMenuItem } from "@/components/context-menu";
import {
  copyImage,
  copySvg,
  copyText,
  downloadAsset,
} from "@/lib/asset-actions";
import { embedHtml } from "@/lib/embed-html";
import {
  assetPath,
  flatFilename,
  flatPath,
  rasterPath,
  type AssetFacet,
  type Facet,
  type GlassBundle,
  type Platform,
} from "@/lib/platforms";

const SIZES = [32, 64, 128, 256, 512] as const;

/** One AVIF/WebP size submenu: 32…512 of the visible rendition. */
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

function glassCopyItems(bundle: GlassBundle): ContextMenuItem[] {
  return [
    {
      label: "PNG 1024",
      icon: ImageIcon,
      onSelect: () =>
        copyImage(
          assetPath(bundle.slug),
          `${bundle.title} — 1024px PNG`
        ),
    },
    {
      label: "Embed HTML",
      icon: CodeXml,
      onSelect: () =>
        copyText(embedHtml(bundle), `${bundle.title} — <picture> embed`),
    },
  ];
}

function glassDownloadItems(bundle: GlassBundle): ContextMenuItem[] {
  return [
    {
      label: "PNG 1024",
      icon: ImageIcon,
      onSelect: () =>
        downloadAsset(
          assetPath(bundle.slug),
          `${bundle.slug}.png`
        ),
    },
    {
      label: "AVIF",
      icon: FileImage,
      children: sizeRows(bundle, "avif"),
    },
    {
      label: "WebP",
      icon: FileImage,
      children: sizeRows(bundle, "webp"),
    },
  ];
}

function vectorCopyItems(platform: Platform, shape: VectorShape): ContextMenuItem[] {
  return [
    {
      label: "SVG",
      icon: FileImage,
      onSelect: () =>
        copySvg(flatPath(platform.id, shape), `${platform.name} — ${VECTOR_SHAPE_LABELS[shape]} SVG`),
    },
  ];
}

function vectorDownloadItems(platform: Platform, shape: VectorShape): ContextMenuItem[] {
  return [
    {
      label: "SVG",
      icon: FileImage,
      onSelect: () =>
        downloadAsset(flatPath(platform.id, shape), flatFilename(platform.id, shape)),
    },
  ];
}

/** Dev-only Raster facet: the store's own icon (App Store 1024 or Google Play 512) as one PNG. */
function rasterCopyItems(bundle: GlassBundle): ContextMenuItem[] {
  return [
    {
      label: "Store PNG",
      icon: ImageIcon,
      onSelect: () =>
        copyImage(rasterPath(bundle.slug), `${bundle.title} — store PNG`),
    },
  ];
}
function rasterDownloadItems(bundle: GlassBundle): ContextMenuItem[] {
  return [
    {
      label: "Store PNG",
      icon: ImageIcon,
      onSelect: () =>
        downloadAsset(rasterPath(bundle.slug), `${bundle.slug}-store.png`),
    },
  ];
}

/** Copy options for the facet on screen. */
export function copyItemsFor(
  facet: AssetFacet,
  platform: Platform,
  bundle: GlassBundle | null,
  shape: VectorShape = "squircle"
): ContextMenuItem[] {
  if (facet === "raster") return bundle && (bundle.appStoreId != null || bundle.playStoreId != null) ? rasterCopyItems(bundle) : [];
  if (facet === "glass") return bundle ? glassCopyItems(bundle) : [];
  return vectorCopyItems(platform, shape);
}

/** Dev server only: reveal the facet's source in Finder through the
 *  vite.config.ts /__reveal middleware (the .icon bundle for glass,
 *  icon.svg for vector). import.meta.env.DEV folds
 *  at build time, so a production build drops the row and its fetch. */
function revealItems(
  facet: AssetFacet,
  platform: Platform,
  bundle: GlassBundle | null
): ContextMenuItem[] {
  if (!import.meta.env.DEV || facet === "raster") return [];
  return [
    {
      label: "Open in Finder",
      icon: FolderOpen,
      onSelect: () => {
        const q = new URLSearchParams({ platform: platform.id, facet });
        if (bundle) q.set("slug", bundle.slug);
        void fetch(`/__reveal?${q}`);
      },
    },
  ];
}

/** The one context-menu tree for a facet on screen — Copy ▸, Download ▸
 *  and, on the dev server, Open in Finder. The detail's hero menu IS this
 *  list; the grid card prepends "Open details" to the same list, so the
 *  two can never drift apart. Empty when the facet has no assets. */
export function menuItemsFor(
  facet: AssetFacet,
  platform: Platform,
  bundle: GlassBundle | null,
  shape: VectorShape = "squircle"
): ContextMenuItem[] {
  const copy = copyItemsFor(facet, platform, bundle, shape);
  const download = downloadItemsFor(facet, platform, bundle, shape);
  if (!copy.length && !download.length) return [];
  return [
    { label: "Copy", icon: Copy, children: copy },
    { label: "Download", icon: Download, children: download },
    ...revealItems(facet, platform, bundle),
  ];
}

/** The full download range for the facet on screen. */
export function downloadItemsFor(
  facet: AssetFacet,
  platform: Platform,
  bundle: GlassBundle | null,
  shape: VectorShape = "squircle"
): ContextMenuItem[] {
  if (facet === "raster") return bundle && (bundle.appStoreId != null || bundle.playStoreId != null) ? rasterDownloadItems(bundle) : [];
  if (facet === "glass")
    return bundle ? glassDownloadItems(bundle) : [];
  return vectorDownloadItems(platform, shape);
}
