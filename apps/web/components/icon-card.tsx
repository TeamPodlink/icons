import { useLayoutEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { Maximize2, SquareArrowOutUpRight } from "lucide-react";
import {
  ContextMenu,
  type ContextMenuItem,
} from "@/components/context-menu";
import { TransitionLink } from "@/components/transition-link";
import { menuItemsFor } from "@/lib/asset-menus";
import { CompareArtwork } from "@/components/icon-detail";
import {
  assetPath,
  flatPath,
  type Card,
  type Facet,
  type GridComparison,
} from "@/lib/platforms";
import type { GridOrder } from "@/lib/grid-order";
import { parseGridShape, SUPERELLIPSE_MASK, type VectorShape } from "@/lib/vector-shape";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/cn";
import {
  CARD_VT_ATTR,
  CELL_VT_ATTR,
  consumePendingReturnKey,
  nameCardForTransition,
  useTransitionNavigate,
} from "@/lib/view-transition";

const previewCls = "pointer-events-none mb-4 mt-1.5 h-24 w-24 select-none";
const previewCommon = {
  loading: "lazy" as const,
  decoding: "async" as const,
};

function formatKilobytes(bytes: number) {
  const kb = bytes / 1000;
  return `${kb.toFixed(kb < 10 ? 1 : 0)} KB`;
}

/** The render is already cut to the iOS mask; the superellipse clips it
 *  further (lib/vector-shape.ts SUPERELLIPSE_MASK). */
const superellipseMask = {
  maskImage: SUPERELLIPSE_MASK,
  maskSize: "100% 100%",
  maskRepeat: "no-repeat",
} as const;

function GlassPreview({ card, shape }: { card: Card; shape: VectorShape }) {
  const cls = previewCls;
  const b = card.bundle!;
  const alt = `${card.title} app icon`;
  // 96px box: 128 rendition on 1x displays, 256 on 2x.
  const sized = (dark: boolean) => ({
    src: assetPath(b.slug, { size: 128, dark }),
    srcSet: `${assetPath(b.slug, { size: 128, dark })} 1x, ${assetPath(b.slug, { size: 256, dark })} 2x`,
  });
  const common = {
    ...previewCommon,
    width: 96,
    height: 96,
    style: shape === "squircle" ? superellipseMask : undefined,
  };
  if (!b.hasDark)
    return (
      <img {...sized(false)} alt={alt} {...common} className={cls} />
    );
  return (
    <>
      <img
        {...sized(false)}
        alt={alt}
        {...common}
        className={cn(cls, "dark:hidden")}
      />
      <img
        {...sized(true)}
        alt={alt}
        {...common}
        className={cn(cls, "hidden dark:block")}
      />
    </>
  );
}

function FlatPreview({ card, shape }: { card: Card; shape: VectorShape }) {
  return (
    <img
      src={flatPath(card.platform.id, shape)}
      alt={`${card.platform.name} icon`}
      {...previewCommon}
      width={96}
      height={96}
      className={previewCls}
    />
  );
}

/** Dev-only compare tile: the drift audit's 4× difference panel for the
 *  glass grid's App Store comparison, in the glass card's box
 *  (CompareArtwork in its compact form). */
function ComparePreview({ card, comparison }: { card: Card; comparison: GridComparison }) {
  return (
    <div className={previewCls}>
      <CompareArtwork platform={card.platform} bundle={card.bundle!} compact reference={comparison} />
    </div>
  );
}

/** A platform missing this facet: keep the card (catalog gaps stay
 *  visible, per the QA-lens ethos) with an explicit empty treatment. */
function MissingFlatPreview() {
  return (
    <div
      className={cn(
        previewCls,
        "flex items-center justify-center rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700"
      )}
    >
      <span className="px-2 text-center font-mono text-[11px] leading-tight text-neutral-400 dark:text-neutral-600">
        missing flat
      </span>
    </div>
  );
}

export function IconCard({
  card,
  facet = "glass",
  comparison = null,
  gridOrder,
  score = null,
}: {
  card: Card;
  /** The directory-level facet view; the card adapts artwork + actions. */
  facet?: Facet;
  /** The glass grid's dev-only App Store comparison: the card shows its
   *  compare panel and opens the detail's compare segment. */
  comparison?: GridComparison | null;
  /** The grid's order, carried to the detail so ← / → step through it. */
  gridOrder?: GridOrder;
  /** The value currently used to rank this card; absent for other sort orders. */
  score?: { value: number; label: string; unit: "rmse" | "bytes" } | null;
}) {
  const navigate = useTransitionNavigate();
  // Menu actions resolve to the rendition on screen (theme-scoped).
  const darkTheme = useTheme().resolvedTheme === "dark";
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const b = card.bundle;
  const p = card.platform;

  // Shared-element morph: the artwork carries no view-transition-name at
  // rest (a named element is lifted above the root snapshot in every
  // transition — 70 lifted cards would paint over the incoming detail).
  // Navigations to the detail name this one card imperatively for just
  // the transition window; the data attributes are the lookup handles.
  // The detail opens on the facet the grid was showing. A comparison
  // opens the detail's compare segment against the same pair (?ref=).
  // The glass grid's shape is a preview clip only: the detail shows (and
  // downloads) the render as shipped.
  const [params] = useSearchParams();
  const shape = parseGridShape(facet, params.get("shape"));
  const detailHref =
    comparison !== null
      ? `/icon/${p.id}?facet=compare&ref=${comparison}`
      : facet === "glass"
        ? `/icon/${p.id}`
        : `/icon/${p.id}?facet=vector${shape !== "squircle" ? `&shape=${shape}` : ""}`;

  const navState = gridOrder ? { grid: gridOrder } : undefined;
  const openDetails = () => {
    nameCardForTransition(card.key);
    navigate(detailHref, { state: navState });
  };

  // Return morph: the detail's back handler records this card's key
  // before navigating; consuming it here — a layout effect inside the
  // router's commit, before the new-state capture — names the freshly
  // mounted cell + artwork so the hero has a destination to shrink into.
  useLayoutEffect(() => {
    if (consumePendingReturnKey(card.key)) nameCardForTransition(card.key);
  }, [card.key]);

  // What this card actually shows: the glass view falls back to the flat
  // vector for platforms that have no glass bundle yet (card.facet). A
  // compare panel acts on the glass bundle's assets, as the detail's
  // compare segment does.
  const shown: Facet =
    facet === "glass" ? (card.facet === "glass" ? "glass" : "flat") : facet;
  const missing = shown === "flat" && !p.hasFlat;

  const title = facet === "flat" ? p.name : card.title;
  const isFileSize = score?.unit === "bytes";
  const scoreText = score && (isFileSize ? formatKilobytes(score.value) : score.value.toFixed(2));
  const scoreLabel = score
    ? isFileSize
      ? `${score.label}: ${score.value.toLocaleString("en-US")} bytes`
      : `${score.label}: ${scoreText} RMSE`
    : undefined;

  /** Right-click menu: "Open details", then exactly the detail hero's
   *  menu (lib/asset-menus.ts menuItemsFor — Copy ▸ / Download ▸ / dev
   *  Open in Finder), so the two views can never disagree. */
  const menuItems: ContextMenuItem[] = [
    {
      label: "Open details",
      icon: Maximize2,
      // Same navigation as a card click: background location + morph.
      onSelect: openDetails,
    },
    ...(missing ? [] : menuItemsFor(shown, p, b, darkTheme, shape)),
  ];

  return (
    <div
      {...{ [CELL_VT_ATTR]: card.key }}
      onContextMenu={(e) => {
        e.preventDefault();
        setMenu({ x: e.clientX, y: e.clientY });
      }}
      className="group relative flex flex-col items-center justify-center rounded-md border border-neutral-200 px-3.5 py-3 hover:bg-neutral-100/80 dark:border-neutral-800 dark:hover:bg-neutral-800/20"
    >
      <div className="flex h-6 w-full items-center justify-end space-x-2 pb-0.5">
        {score !== null && (
          <span
            title={isFileSize ? scoreLabel : `${scoreLabel}. Lower means a closer match.`}
            aria-label={scoreLabel}
            className={cn(
              "relative z-10 rounded-full border px-2 py-0.5 font-mono text-[11px] tabular-nums",
              isFileSize
                ? "border-neutral-300 text-neutral-600 dark:border-neutral-800 dark:text-neutral-400"
                : score.value <= 5
                  ? "border-emerald-300 text-emerald-600 dark:border-emerald-900 dark:text-emerald-500"
                  : "border-neutral-300 text-neutral-400 dark:border-neutral-800 dark:text-neutral-500"
            )}
          >
            {scoreText}
          </span>
        )}
        {shown === "flat" && facet === "glass" && (
          <span
            title="No Liquid Glass icon yet — flat vector shown. Contributions welcome!"
            className="rounded-full border border-neutral-300 px-2 py-0.5 font-mono text-[11px] text-neutral-400 dark:border-neutral-800 dark:text-neutral-500"
          >
            flat
          </span>
        )}
      </div>

      <div className="flex w-full justify-center transition-transform duration-150 ease-out group-hover:scale-[1.03]">
        <div {...{ [CARD_VT_ATTR]: card.key }}>
          {missing ? (
            <MissingFlatPreview />
          ) : comparison !== null && b ? (
            <ComparePreview card={card} comparison={comparison} />
          ) : shown === "glass" ? (
            <GlassPreview card={card} shape={shape} />
          ) : (
            <FlatPreview card={card} shape={shape} />
          )}
        </div>
      </div>

      <div className="mb-3 flex items-center justify-center space-x-1.5">
        <p className="truncate text-balance text-center text-[15px] font-medium">
          {title}
        </p>
        {/* Website link: above the stretched card link (z-10) and out of
            the morphing artwork wrapper; clicking it opens the site, not
            the detail. */}
        {p.url && (
          <a
            href={p.url}
            target="_blank"
            rel="noreferrer noopener"
            title={`${p.name} website`}
            aria-label={`${p.name} website`}
            onClick={(e) => e.stopPropagation()}
            className="relative z-10 shrink-0 text-neutral-400 hover:text-black dark:text-neutral-500 dark:hover:text-white"
          >
            <SquareArrowOutUpRight size={13} strokeWidth={1.8} />
          </a>
        )}
      </div>

      {/* Stretched link: the whole cell is the click target, and it's a
          real anchor so cmd/middle-click and copy-link semantics keep
          working (right-click bubbles to the cell's context menu). */}
      <TransitionLink
        to={detailHref}
        state={navState}
        aria-label={`${p.name} details`}
        title={`${p.name} details`}
        onClick={(e) => {
          // Name the artwork only for the navigation the link will run
          // itself — modified clicks (new tab) morph nothing.
          if (
            e.button === 0 &&
            !e.metaKey &&
            !e.altKey &&
            !e.ctrlKey &&
            !e.shiftKey
          )
            nameCardForTransition(card.key);
        }}
        className="absolute inset-0 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-neutral-400 dark:focus-visible:ring-neutral-600"
      />

      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          items={menuItems}
          label={`${p.name} actions`}
          onClose={() => setMenu(null)}
        />
      )}
    </div>
  );
}
