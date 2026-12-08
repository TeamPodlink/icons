import type { Card } from "@/lib/platforms";
import type { IconVariant } from "@/lib/icon-variant";

/** Grid sort orders. The public grids offer the first four; Visual and
 *  Artwork difference rank the /dev grid's drift worklist. */
export type Sort = "latest" | "alphabetical" | "popular" | "size" | "drift" | "artwork";
export const PUBLIC_SORTS: readonly Sort[] = ["latest", "alphabetical", "popular", "size"];

/** Alphabetical compare that ignores punctuation, so "’sodes" sorts
 *  under S instead of leading the list on its apostrophe. */
export const byTitle = (a: string, b: string) =>
  a.localeCompare(b, undefined, { ignorePunctuation: true });

/** Bytes of the SVG a grid card shows (glass variant, superellipse). */
/** The served superellipse SVG's size in the given variant; null when
 *  the data has none (e.g. stale generated data). */
export const svgSize = (card: Card, variant: IconVariant = "glass") =>
  card.platform.svgBytes?.[variant] ?? null;

/**
 * Sort a card list in place and return it. `metric` ranks the /dev drift
 * sorts (highest first); without one they fall back to A-Z.
 */
export function sortCards(
  list: Card[],
  sort: Sort,
  metric?: (card: Card) => number | null,
  variant: IconVariant = "glass"
): Card[] {
  const by = (value: (card: Card) => number | null, fallback: number) => (a: Card, b: Card) =>
    (value(b) ?? fallback) - (value(a) ?? fallback) || byTitle(a.title, b.title);
  if (sort === "size") return list.sort(by((card) => svgSize(card, variant), -1));
  if (sort === "popular")
    // Snapshot rank (curated pins for OP3-unmeasurable platforms like
    // YouTube, then OP3 share order); unranked sink to the bottom; ties A-Z.
    return list.sort(
      (a, b) =>
        (a.platform.popularityRank ?? Infinity) - (b.platform.popularityRank ?? Infinity) ||
        byTitle(a.title, b.title)
    );
  if ((sort === "drift" || sort === "artwork") && metric) return list.sort(by(metric, -1));
  if (sort === "latest")
    // Newest first-addition date first (meta.json "added", mined from git
    // history); undated sink to the bottom; ties A-Z.
    return list.sort(
      (a, b) =>
        (b.platform.added ?? "").localeCompare(a.platform.added ?? "") ||
        byTitle(a.title, b.title)
    );
  return list.sort((a, b) => byTitle(a.title, b.title));
}
