import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useLocation, useSearchParams } from "react-router";
import Fuse from "fuse.js";
import { ArrowDownUp, ArrowUpDown, Check, FileDown, Ruler, Search, Spline, TrendingUp, X } from "lucide-react";
import { IconCard } from "@/components/icon-card";
import { WarningBanner } from "@/components/warning-banner";
import { PageCard } from "@/components/page-card";
import { lensesEnabled, type Card, type CompareReference } from "@/lib/platforms";
import { gridOrderOf } from "@/lib/grid-order";
import { anchorCount, PUBLIC_SORTS, sortCards, svgSize, type Sort } from "@/lib/sort";
import { VariantToggle } from "@/components/segmented";
import { parseIconVariant } from "@/lib/icon-variant";
import { useHeaderCenterSlot } from "@/src/app";

function useIsWideHeader() {
  const [wide, setWide] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia("(min-width: 1024px)").matches : false
  );
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setWide(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return wide;
}

function useUrlState(key: string, initial: string) {
  const [params, setParams] = useSearchParams();
  const value = params.get(key) ?? initial;
  const set = (v: string) => {
    const next = new URLSearchParams(window.location.search);
    if (v && v !== initial) next.set(key, v);
    else next.delete(key);
    setParams(next, { replace: true, preventScrollReset: true });
  };
  return [value, set] as const;
}

/**
 * Scroll memory for the grid, keyed by history entry (location.key). The
 * grid unmounts when a card opens its detail takeover, and the scroller
 * is the PageCard viewport — not the window — so the router's own scroll
 * restoration can't cover it. Positions are recorded as the user scrolls
 * and restored in a layout effect on mount: that effect runs inside the
 * router's view-transition commit, so a back navigation captures the
 * grid already scrolled to place and the return morph lands on the
 * correct visible cell.
 */
const scrollMemory = new Map<string, number>();

function useScrollMemory(anchorRef: React.RefObject<HTMLElement | null>) {
  const { key } = useLocation();
  useLayoutEffect(() => {
    const viewport = anchorRef.current?.closest(".overflow-y-auto");
    if (!(viewport instanceof HTMLElement)) return;
    const saved = scrollMemory.get(key);
    if (saved !== undefined) viewport.scrollTop = saved;
    const onScroll = () => scrollMemory.set(key, viewport.scrollTop);
    viewport.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      viewport.removeEventListener("scroll", onScroll);
      scrollMemory.set(key, viewport.scrollTop);
    };
  }, [key, anchorRef]);
}

/** Dev-only sort labels exist only where /dev does (lensesEnabled
 *  folds to a constant, so a released build drops them). */
const SORT_META: Partial<Record<Sort, { label: string; Icon: typeof ArrowUpDown }>> = {
  latest: { label: "Latest", Icon: ArrowUpDown },
  alphabetical: { label: "A-Z", Icon: ArrowDownUp },
  popular: { label: "Popular", Icon: TrendingUp },
  size: { label: "File size", Icon: FileDown },
  ...(lensesEnabled && {
    anchors: { label: "Anchor points", Icon: Spline },
    drift: { label: "Visual difference", Icon: Ruler },
    artwork: { label: "Artwork difference", Icon: Ruler },
  }),
};

/** A card's ranking figure, shown as its chip. */
export type Score = { value: number; label: string; unit: "rmse" | "bytes" | "anchors" };

/** Shows the CURRENT sort; tapping reveals the options with the current
 *  one checked. */
function SortMenu({ sort, sorts, onChange }: { sort: Sort; sorts: readonly Sort[]; onChange: (s: Sort) => void }) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const { label, Icon } = SORT_META[sort]!;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex cursor-pointer items-center space-x-1.5 rounded-md px-2 py-1.5 text-sm text-neutral-600 hover:bg-neutral-200 hover:text-black dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
      >
        <Icon size={16} strokeWidth={1.8} />
        <span className="whitespace-nowrap">{label}</span>
      </button>
      {open && (
        <div
          role="listbox"
          aria-label="Sort order"
          className="absolute right-0 top-full z-50 mt-1 w-56 rounded-md border border-neutral-200 bg-white p-1 shadow-md dark:border-neutral-800 dark:bg-neutral-900"
        >
          {sorts.map((s) => {
            const { label: l, Icon: I } = SORT_META[s]!;
            return (
              <button
                key={s}
                type="button"
                role="option"
                aria-selected={s === sort}
                onClick={() => {
                  onChange(s);
                  setOpen(false);
                }}
                className="flex w-full cursor-pointer items-center justify-between rounded px-2 py-1.5 text-sm text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
              >
                <span className="flex items-center space-x-1.5">
                  <I size={15} strokeWidth={1.8} />
                  <span>{l}</span>
                </span>
                {s === sort && <Check size={15} strokeWidth={2} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function Directory({
  cards,
  defaultSort,
  sorts = PUBLIC_SORTS,
  metric,
  toolbar,
  linkBase,
  comparison = null,
}: {
  cards: Card[];
  /** The sort this grid opens on; kept out of the URL. */
  defaultSort: Sort;
  /** The sort menu's options. */
  sorts?: readonly Sort[];
  /** /dev only: the figure the drift sorts rank by, also shown as the
   *  card chip under those sorts. */
  metric?: (card: Card, sort: Sort) => Score | null;
  /** /dev only: controls centered in the toolbar, replacing the
   *  Liquid Glass / Flat switch. */
  toolbar?: ReactNode;
  /** Detail route prefix for the cards (IconCard). */
  linkBase?: string;
  /** /dev only: the comparison pair the cards show. */
  comparison?: CompareReference | null;
}) {
  const [query, setQuery] = useUrlState("search", "");
  const location = useLocation();
  const [sortRaw, setSort] = useUrlState("sort", defaultSort);
  const sort = sorts.find((s) => s === sortRaw) ?? defaultSort;
  const [variantRaw, setVariant] = useUrlState("variant", "glass");
  const variant = parseIconVariant(variantRaw);
  const inputRef = useRef<HTMLInputElement>(null);
  const headerSlot = useHeaderCenterSlot();
  const inHeader = useIsWideHeader() && headerSlot !== null;
  // Anchor inside the PageCard viewport, for scroll save/restore.
  const toolbarRef = useRef<HTMLDivElement>(null);
  useScrollMemory(toolbarRef);

  const fuse = useMemo(
    () =>
      new Fuse(cards, {
        keys: ["title", "platform.id", "platform.aliases"],
        threshold: 0.35,
        ignoreLocation: true,
      }),
    [cards]
  );

  const score = (card: Card): Score | null => {
    if (sort === "size") {
      const value = svgSize(card, variant);
      return value === null ? null : { value, label: "SVG file size", unit: "bytes" };
    }
    if (lensesEnabled && sort === "anchors") {
      const value = anchorCount(card, variant);
      return value === null ? null : { value, label: "Anchor points", unit: "anchors" };
    }
    return query ? null : metric?.(card, sort) ?? null;
  };

  const shown = useMemo(() => {
    const list = query ? fuse.search(query).map((r) => r.item) : [...cards];
    // Search results stay relevance-ordered, except under File size or Anchor points.
    if (query && sort !== "size" && !(lensesEnabled && sort === "anchors")) return list;
    return sortCards(list, sort, metric && ((card) => metric(card, sort)?.value ?? null), variant);
  }, [cards, fuse, query, sort, metric, variant]);

  // The detail's ← / → walk this exact order (see lib/grid-order.ts).
  const gridOrder = useMemo(
    () => gridOrderOf(shown, location.pathname + location.search),
    [shown, location.pathname, location.search]
  );

  const searchField = (compact: boolean) => (
    <div className={compact ? "relative w-full max-w-sm" : "relative mb-2"}>
      <Search
        size={compact ? 15 : 18}
        className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400"
      />
      <input
        ref={inputRef}
        type="search"
        placeholder={`Search ${cards.length} icons...`}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && setQuery("")}
        className={
          compact
            ? "shadow-xs h-8 w-full rounded-md border border-neutral-200 bg-white pl-8 pr-8 text-sm focus:border-neutral-400 focus:outline-none dark:border-neutral-800 dark:bg-neutral-900 [&::-webkit-search-cancel-button]:hidden"
            : "shadow-xs w-full rounded-md border border-neutral-200 bg-white py-1.5 pl-10 pr-9 text-lg focus:border-neutral-400 focus:outline-none dark:border-neutral-800 dark:bg-neutral-900 [&::-webkit-search-cancel-button]:hidden"
        }
      />
      {query && (
        <button
          type="button"
          aria-label="Clear search"
          title="Clear search"
          onClick={() => {
            setQuery("");
            inputRef.current?.focus();
          }}
          className="absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-neutral-400 hover:bg-neutral-200/70 hover:text-black dark:hover:bg-neutral-800 dark:hover:text-white"
        >
          <X size={compact ? 14 : 16} strokeWidth={1.8} />
        </button>
      )}
    </div>
  );

  return (
    <>
      {inHeader ? createPortal(searchField(true), headerSlot) : searchField(false)}
      <PageCard withSearch viewportClassName="@container">
        <div
          ref={toolbarRef}
          className="sticky top-0 z-40 grid min-h-12 grid-cols-[1fr_auto] items-center gap-2 border-b border-neutral-200 bg-white/80 px-4 py-1.5 backdrop-blur-sm @md:grid-cols-[1fr_auto_1fr] dark:border-neutral-800 dark:bg-neutral-900/40"
        >
          <p className="font-mono text-sm text-neutral-600 dark:text-neutral-400">
            {`${shown.length} ${shown.length === 1 ? "result" : "results"}`}
          </p>
          <div className="order-3 col-span-2 flex items-center justify-center gap-2 @md:order-none @md:col-span-1">
            {toolbar ?? <VariantToggle value={variant} onChange={setVariant} />}
          </div>
          <div className="flex items-center justify-end">
            <SortMenu sort={sort} sorts={sorts} onChange={setSort} />
          </div>
        </div>
        <WarningBanner />
        <div className="p-3 @lg:p-4">
          {shown.length === 0 ? (
            <div className="flex flex-col items-center justify-center space-y-2 py-24 text-center">
              <p className="text-lg font-medium">Icon not found</p>
              <p className="text-sm text-neutral-500 dark:text-neutral-400">
                “{query}” didn’t match any icons.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,8.25rem),1fr))] gap-3 @lg:grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] @2xl:gap-4">
              {shown.map((card) => (
                <IconCard key={card.key} card={card} linkBase={linkBase} comparison={comparison}
                  gridOrder={gridOrder} score={score(card)} variant={variant} />
              ))}
            </div>
          )}
        </div>
      </PageCard>
    </>
  );
}
