import { catalogCards, type Card } from "@/lib/platforms";
import { sortCards } from "@/lib/sort";

/**
 * The grid a detail page was opened from, carried in router history state
 * so ← / → on the detail step through THAT grid's order — whatever
 * category, sort, search, lens or comparison produced it — rather than
 * some global order. `ids` are platform ids in grid order; `from` is the
 * grid's URL, for the record.
 */
export interface GridOrder {
  ids: string[];
  from: string;
}

export function gridOrderOf(shown: Card[], from: string): GridOrder {
  return { ids: shown.map((c) => c.platform.id), from };
}

/** The order carried in `location.state`, if a grid put one there. */
export function readGridOrder(state: unknown): GridOrder | null {
  const g = (state as { grid?: unknown } | null)?.grid;
  if (!g || typeof g !== "object") return null;
  const { ids, from } = g as Partial<GridOrder>;
  if (!Array.isArray(ids) || !ids.every((v) => typeof v === "string")) return null;
  return { ids, from: typeof from === "string" ? from : "/" };
}

/**
 * A detail opened directly (shared link, reload) has no grid behind it:
 * the arrows then walk the home grid's default order, Popular.
 */
export function defaultGridOrder(): GridOrder {
  return gridOrderOf(sortCards([...catalogCards], "popular"), "/");
}
