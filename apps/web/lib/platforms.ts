import type { IconVariant, VectorShape } from "./icon-variant";
import type { PlatformCategory } from "../../../packages/icons/src/core/types";
import categoryList from "../../../packages/icons/src/data/platform-categories.json";
import raw from "./platforms.gen.json";
import { lensData } from "@/lib/dev-data";

export interface GlassBundle {
  slug: string;
  title: string;
  variant: string | null;
  recipe: boolean;
  rmse: number | null;
  pngBytes: number | null;
  /** Provenance rung: decanted | appstore-artwork | flat-svg | flat-svg-split | flat-svg-browser | null (pre-monorepo, unlabeled). */
  source: string | null;
  /** Facet drift: central-crop RMSE between the light Liquid Glass master
   *  and the flat icon, from the committed snapshot
   *  apps/web/lib/facet-drift.json (pipeline/audit-facet-drift.mjs
   *  --write). null when unmeasured (no flat, or snapshot predates the
   *  bundle). Drives the /dev "Visual difference" sort. */
  drift: number | null;
  /** The same audit against the bundle rendered with its material off
   *  (audit-facet-drift.mjs --material-off): the artwork-only drift of a
   *  material pair. Null for pairs without material — their master is
   *  already material-free — and until the audit has run with the flag. */
  driftMaterialOff: number | null;
  /** The same audit against the store's own raster (audit-facet-drift.mjs
   *  --reference store): the developer's icon as the store shows it,
   *  which Apple renders with its own pipeline. Null without a store
   *  raster or until that audit has run. */
  driftStore: number | null;
  /** Light Liquid Glass versus official App Store raster. */
  driftGlassStore: number | null;
  /** What the store raster is: "liquid-glass" (Apple's own render, with
   *  the canvas rim) or "legacy" (a pre-Liquid Glass full-bleed square,
   *  no rim). Comparisons against a legacy square leave out the rim band. */
  storeArt: "liquid-glass" | "legacy" | null;
  /** App Store id from meta.json, when the platform ships an iOS app we
   *  have identified. Drives the /dev detail's Store segment: the store's
   *  own 1024 marketing icon (pipeline/fetch-appstore-artwork.mjs →
   *  public/raster/<slug>.png, generated, gitignored). */
  appStoreId: number | null;
  /** Google Play package name, for an Android-only platform: the same
   *  segment, the Play listing's 512 icon. */
  playStoreId: string | null;
  /** What the drift IS, from the committed apps/web/lib/drift-diagnosis.json
   *  snapshot (pipeline/audit-drift-diagnosis.mjs --write): primary cause
   *  plus every cause that fired — material | artwork | plate | registration
   *  | geometry | shading, or floor when central <= 5. null when
   *  undiagnosed. Drives the /dev "drift: …" lenses. */
  diagnosis: { primary: DriftCause; causes: DriftCause[] } | null;
}

export type DriftCause =
  | "material" | "artwork" | "colour" | "plate" | "registration" | "filter" | "geometry" | "shading" | "floor";
/** Lens label per cause, in the order the worklist should be read. */
export const DRIFT_LENSES: Record<Exclude<DriftCause, "floor">, string> = {
  registration: "drift: registration",
  plate: "drift: plate",
  filter: "drift: filter",
  geometry: "drift: geometry",
  artwork: "drift: artwork",
  colour: "drift: colour",
  shading: "drift: shading",
  material: "drift: material",
};

export interface Platform {
  id: string;
  name: string;
  active: boolean;
  /** Primary first (packages/icons/src/data/platform-categories.json). */
  categories: PlatformCategory[];
  /** Old/alternate spellings from meta.json — resolvePlatform() accepts
   *  them so /icon/<alias> deep links keep working. */
  aliases: string[];
  url: string | null;
  /** First-addition date (YYYY-MM-DD) from git history. Drives the
   *  directory's "Latest" sort. */
  added: string | null;
  /** OP3 top-apps download share (percent), from the committed
   *  apps/web/lib/op3-popularity.json snapshot
   *  (pipeline/fetch-popularity.mjs). null when OP3 has no data for
   *  the platform. */
  popularity: number | null;
  /** Position in the Popular sort: curated pins (snapshot adjustments) + OP3 share order. */
  popularityRank: number | null;
  guidelinesUrl: string | null;
  hasFlat: boolean;
  /** Bytes of the glass-variant SVG per shape (static/icons/<id>[-shape].svg). */
  svgBytes: Record<IconVariant, number | null>;
  /** Where icon.svg came from — meta.json `flatSource`: "official" is a
   *  vector the brand published (brand kit, site logo, source repo);
   *  "drawn" is ours, whether hand-drawn or measured off a raster. null
   *  = not yet attested. Provenance only; the bundle's `source` says how
   *  the Liquid Glass bundle was BUILT, which is a different question. */
  flatSource: "official" | "drawn" | null;
  /** Sources whose assets are pixels rather than vectors: "glass" when a
   *  bundle's Assets/ holds anything but SVG, "flat" when icon.svg
   *  embeds an <image>. Empty = all vector. Derived by
   *  pipeline/build-data.mjs; drives the /dev "raster elements" lens. */
  rasterFacets: ("glass" | "flat")[];
  bundles: GlassBundle[];
}

/** Bundle fields only maintainer views use. platforms.gen.json omits
 *  them; they come from @/lib/dev-data, which production builds stub
 *  out, so every one is null on the released site. */
export type LensFields = Pick<
  GlassBundle,
  | "appStoreId"
  | "playStoreId"
  | "drift"
  | "driftMaterialOff"
  | "driftStore"
  | "driftGlassStore"
  | "storeArt"
  | "diagnosis"
>;

const NO_LENS: LensFields = {
  appStoreId: null,
  playStoreId: null,
  drift: null,
  driftMaterialOff: null,
  driftStore: null,
  driftGlassStore: null,
  storeArt: null,
  diagnosis: null,
};

type RawPlatform = Omit<Platform, "bundles"> & {
  bundles: Omit<GlassBundle, keyof LensFields>[];
};

export const platforms: Platform[] = (raw as RawPlatform[]).map((p) => ({
  ...p,
  bundles: p.bundles.map((b) => ({ ...b, ...NO_LENS, ...lensData[b.slug] })),
}));

/** Same flat-lowercase normalization @podlink/icons uses for
 *  resolvePlatformId: trim, lowercase, strip everything non-alphanumeric
 *  ("Amazon Music" / "amazon-music" → "amazonmusic"). */
function normalizePlatformInput(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

const platformIdMap = new Map<string, Platform>();
for (const p of platforms) {
  platformIdMap.set(normalizePlatformInput(p.id), p);
  for (const alias of p.aliases)
    platformIdMap.set(normalizePlatformInput(alias), p);
}

/** Resolve a /icon/:id route param — canonical id or meta.json alias,
 *  any casing/punctuation — to its platform. */
export function resolvePlatform(input: string): Platform | undefined {
  return platformIdMap.get(normalizePlatformInput(input));
}

/**
 * QA lenses are MAINTAINER TOOLING, not visitor-facing navigation: they
 * are worklists of our own gaps, served under /dev only. They are on for
 * the dev server; `VITE_SHOW_LENSES=1` forces them on for a deployed
 * preview.
 *
 * Both env reads fold to a constant at build time, so a production
 * build genuinely DROPS the lens machinery and the /dev routes rather
 * than merely hiding them (src/app.tsx registers them only behind this
 * flag). Declared here, above `cards`, because that eager `map` reads it.
 */
export const lensesEnabled =
  import.meta.env.DEV || import.meta.env.VITE_SHOW_LENSES === "1";

/**
 * QA lenses: every lens is an actionable worklist of identifiable
 * problems — informational facts (provenance, feature coverage) are data
 * on the card, not lenses. "drift: <cause>" lists the pairs whose
 * vector-vs-Liquid-Glass drift has that cause (every cause that fired);
 * "raster elements" is the vectorisation backlog — platforms with a
 * bundle built from PNG layers or a flat SVG that embeds an <image>;
 * "missing flat" and "missing url" are the meta.json backfills.
 */
export function debugLenses(p: Platform, b: GlassBundle | null): string[] {
  const lenses: string[] = [];
  for (const cause of b?.diagnosis?.causes ?? [])
    if (cause !== "floor") lenses.push(DRIFT_LENSES[cause]);
  if (p.rasterFacets.length > 0) lenses.push("raster elements");
  if (!p.hasFlat) lenses.push("missing flat");
  if (!p.url) lenses.push("missing url");
  return lenses;
}

/** A directory card: one per active platform. */
export interface Card {
  /** The platform id: unique per grid, and the view-transition key. */
  key: string;
  title: string;
  platform: Platform;
  /** The platform's Liquid Glass bundle (one per platform today), whose
   *  audit figures the /dev grid sorts and compares by. */
  bundle: GlassBundle | null;
  /** /dev lenses this card belongs to; empty on a released build. */
  lenses: string[];
}

/** Every active platform, including any without a flat yet (the /dev
 *  "missing flat" lens shows those). Retired platforms appear nowhere. */
export const cards: Card[] = platforms
  .filter((p) => p.active)
  .map((p) => {
    const bundle = p.bundles[0] ?? null;
    return {
      key: p.id,
      title: p.name,
      platform: p,
      bundle,
      lenses: lensesEnabled ? debugLenses(p, bundle) : [],
    };
  });

/** The public grids' cards: every active platform with a flat icon. */
export const catalogCards = cards.filter((c) => c.platform.hasFlat);

/** Grid sort orders a category opens on (components/directory.tsx). */
export type DefaultSort = "popular" | "alphabetical";

export interface Category {
  id: PlatformCategory;
  label: string;
  /** Grid route: the category id at the root (/podcasts, /resources). */
  path: string;
  /** Popular where OP3 measures the platforms (podcast apps, and music
   *  apps by their podcast listening); A-Z where it measures none or
   *  almost none of them, since Popular would just be A-Z with the few
   *  measured ones pinned on top. */
  defaultSort: DefaultSort;
  /** Every platform listing this category, primary or not. */
  cards: Card[];
}

const POPULAR_CATEGORIES = new Set<string>(["podcasts", "music"]);

export const categories: Category[] = (
  categoryList as { id: PlatformCategory; label: string }[]
).map(({ id, label }) => ({
  id,
  label,
  path: `/${id}`,
  defaultSort: POPULAR_CATEGORIES.has(id) ? "popular" : "alphabetical",
  cards: catalogCards.filter((c) => c.platform.categories.includes(id)),
}));

/** Lenses with member counts, sorted by name; empty on a released build. */
export function getLenses(): { name: string; slug: string; count: number }[] {
  if (!lensesEnabled) return [];
  const counts = new Map<string, number>();
  for (const c of cards)
    for (const lens of c.lenses) counts.set(lens, (counts.get(lens) ?? 0) + 1);
  return [...counts.entries()]
    .map(([name, count]) => ({ name, slug: lensSlug(name), count }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function lensSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function cardsForLens(slug: string): Card[] {
  if (!lensesEnabled) return [];
  return cards.filter((c) => c.lenses.some((lens) => lensSlug(lens) === slug));
}

/**
 * Where Liquid Glass raster assets are served from. Production builds set
 * VITE_ASSET_BASE to the immutable R2 release prefix
 * (https://icon-assets.podlink.com/<version>); locally the pipeline syncs
 * rendered assets into public/library.
 */
export const ASSET_BASE = import.meta.env.VITE_ASSET_BASE ?? "/library";

/** Liquid Glass raster path for a bundle slug (AVIF-primary asset set). */
export function assetPath(
  slug: string,
  opts: {
    size?: 32 | 64 | 128 | 256 | 512;
    format?: "avif" | "webp";
  } = {}
): string {
  return opts.size
    ? `${ASSET_BASE}/${slug}-${opts.size}.${opts.format ?? "avif"}`
    : `${ASSET_BASE}/${slug}.png`;
}

/** Static SVG name, as packages/icons/scripts/build-static.ts writes it:
 *  `<id>[-flat][-ios|-square].svg` — the variant before the shape, and
 *  the defaults (glass, superellipse) unsuffixed. */
export function flatFilename(
  id: string,
  shape: VectorShape = "superellipse",
  variant: IconVariant = "glass"
): string {
  return `${id}${variant === "flat" ? "-flat" : ""}${shape === "superellipse" ? "" : `-${shape}`}.svg`;
}

/** Flat SVG path for a platform id, shape and variant. */
export function flatPath(
  id: string,
  shape: VectorShape = "superellipse",
  variant: IconVariant = "glass"
): string {
  return `/flat/${flatFilename(id, shape, variant)}`;
}

/** The /dev Store segment's image: the App Store's 1024 artwork, or
 *  Google Play's 512 icon for an Android-only platform. */
export function rasterPath(slug: string): string {
  return `/raster/${slug}.png`;
}

/** Comparison pairs, stored in the ref URL parameter on the /dev grid and
 *  detail. */
export type CompareReference = "glass" | "store" | "glass-store";
export const parseCompareReference = (raw: string | null): CompareReference | null =>
  raw === "glass" || raw === "store" || raw === "glass-store" ? raw : null;

export const comparisonLabels: Record<CompareReference, string> = {
  glass: "Vector ↔ Liquid Glass",
  store: "Vector ↔ Store",
  "glass-store": "Liquid Glass ↔ App Store",
};

export function comparisonScore(bundle: GlassBundle, reference: CompareReference): number | null {
  return reference === "glass-store" ? bundle.driftGlassStore : reference === "store" ? bundle.driftStore : bundle.drift;
}

/** Which store the /dev Store segment's image came from, for captions. */
export function rasterSource(b: GlassBundle): string | null {
  if (b.appStoreId != null) return `App Store artwork · id ${b.appStoreId}`;
  if (b.playStoreId != null) return `Google Play artwork · ${b.playStoreId}`;
  return null;
}
