import { useLayoutEffect, useState } from "react";
import { Maximize2, SquareArrowOutUpRight } from "lucide-react";
import {
  ContextMenu,
  type ContextMenuItem,
} from "@/components/context-menu";
import { TransitionLink } from "@/components/transition-link";
import { menuItemsFor } from "@/lib/asset-menus";
import { CompareArtwork } from "@/components/artwork";
import { OutlineSvg } from "@/components/outline-svg";
import { useOutlineMode } from "@/lib/outline-mode";
import {
  flatPath,
  lensesEnabled,
  type Card,
  type CompareReference,
} from "@/lib/platforms";
import type { GridOrder } from "@/lib/grid-order";
import type { IconVariant } from "@/lib/icon-variant";
import { cn } from "@/lib/cn";
import {
  CARD_VT_ATTR,
  CELL_VT_ATTR,
  consumePendingReturnKey,
  nameCardForTransition,
  useTransitionNavigate,
} from "@/lib/view-transition";

const previewCls = "pointer-events-none mb-4 mt-1.5 h-24 w-24 select-none";

function formatKilobytes(bytes: number) {
  const kb = bytes / 1000;
  return `${kb.toFixed(kb < 10 ? 1 : 0)} KB`;
}

/** The grid artwork: the superellipse SVG in the grid's variant. */
function FlatPreview({ card, variant }: { card: Card; variant: IconVariant }) {
  const { outline } = useOutlineMode();
  const src = flatPath(card.platform.id, "superellipse", variant);
  const alt = `${card.platform.name} icon`;
  if (outline) {
    return (
      <OutlineSvg
        src={src}
        alt={alt}
        className={previewCls}
        strokeWidth={0.75}
        lazy
      />
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      width={96}
      height={96}
      className={previewCls}
    />
  );
}

/** /dev compare tile: the drift audit's 4× difference panel for the
 *  grid's comparison pair (CompareArtwork in its compact form). */
function ComparePreview({ card, comparison }: { card: Card; comparison: CompareReference }) {
  return (
    <div className={previewCls}>
      <CompareArtwork platform={card.platform} bundle={card.bundle!} compact reference={comparison} />
    </div>
  );
}

/** /dev only: a platform without a flat yet keeps its card (catalog gaps
 *  stay visible, per the QA-lens ethos) with an explicit empty treatment. */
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

const chipClass =
  "relative z-10 rounded-full border px-1 py-0.5 font-mono text-[11px] only:px-2 @min-[8rem]:px-2";

export function IconCard({
  card,
  linkBase = "/icon",
  comparison = null,
  gridOrder,
  score = null,
  variant = "glass",
}: {
  card: Card;
  /** Detail route prefix: /icon, or /dev/icon from the /dev grid. */
  linkBase?: string;
  /** The /dev grid's comparison pair: the card shows its difference
   *  panel and opens the /dev detail's Compare segment on that pair. */
  comparison?: CompareReference | null;
  /** The grid's order, carried to the detail so ← / → step through it. */
  gridOrder?: GridOrder;
  /** The value currently used to rank this card; absent for other sort orders. */
  score?: { value: number; label: string; unit: "rmse" | "bytes" | "anchors" } | null;
  /** The grid's Liquid Glass / Flat choice; the detail opens on it. */
  variant?: IconVariant;
}) {
  const navigate = useTransitionNavigate();
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const p = card.platform;

  // Shared-element morph: the artwork carries no view-transition-name at
  // rest (a named element is lifted above the root snapshot in every
  // transition — 115 lifted cards would paint over the incoming detail).
  // Navigations to the detail name this one card imperatively for just
  // the transition window; the data attributes are the lookup handles.
  const detailHref =
    comparison !== null
      ? `${linkBase}/${p.id}?view=compare&ref=${comparison}`
      : `${linkBase}/${p.id}${variant === "flat" ? "?variant=flat" : ""}`;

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

  const isFileSize = score?.unit === "bytes";
  const isAnchors = score?.unit === "anchors";
  const isNeutralChip = isFileSize || isAnchors;
  const scoreText =
    score &&
    (isFileSize
      ? formatKilobytes(score.value)
      : isAnchors
        ? `${score.value.toLocaleString("en-US")} ${score.value === 1 ? "pt" : "pts"}`
        : score.value.toFixed(2));
  const scoreLabel = score
    ? isFileSize
      ? `${score.label}: ${score.value.toLocaleString("en-US")} bytes`
      : isAnchors
        ? `${score.label}: ${score.value.toLocaleString("en-US")}`
        : `${score.label}: ${scoreText} RMSE`
    : undefined;

  /** Right-click menu: "Open details", then exactly the detail hero's
   *  menu (lib/asset-menus.ts menuItemsFor) for the grid's Liquid Glass /
   *  Flat choice. */
  const menuItems: ContextMenuItem[] = [
    {
      label: "Open details",
      icon: Maximize2,
      // Same navigation as a card click: background location + morph.
      onSelect: openDetails,
    },
    ...menuItemsFor(p, [variant]),
  ];

  return (
    <div
      {...{ [CELL_VT_ATTR]: card.key }}
      onContextMenu={(e) => {
        e.preventDefault();
        setMenu({ x: e.clientX, y: e.clientY });
      }}
      className="group relative flex min-w-0 flex-col items-center justify-center rounded-md border border-neutral-200 px-2 py-3 hover:bg-neutral-100/80 @lg:px-3.5 dark:border-neutral-800 dark:hover:bg-neutral-800/20"
    >
      <div className="@container flex h-6 w-full items-center justify-end gap-1 whitespace-nowrap pb-0.5">
        {lensesEnabled && comparison !== null && comparison !== "glass" && card.bundle?.storeArt === "legacy" && (
          <span
            title="The store still serves this app's pre–Liquid Glass square icon, which has no canvas rim. The comparison leaves out the rim band."
            className={cn(chipClass, "mr-auto border-amber-300 text-amber-700 dark:border-amber-900 dark:text-amber-500")}
          >
            <span className="@min-[12rem]:hidden">Legacy</span>
            <span className="hidden @min-[12rem]:inline">pre–Liquid Glass</span>
          </span>
        )}
        {score !== null && (
          <span
            title={isNeutralChip ? scoreLabel : `${scoreLabel}. Lower means a closer match.`}
            aria-label={scoreLabel}
            className={cn(
              chipClass,
              "tabular-nums",
              isNeutralChip
                ? "border-neutral-300 text-neutral-600 dark:border-neutral-800 dark:text-neutral-400"
                : score.value <= 5
                  ? "border-emerald-300 text-emerald-600 dark:border-emerald-900 dark:text-emerald-500"
                  : "border-neutral-300 text-neutral-400 dark:border-neutral-800 dark:text-neutral-500"
            )}
          >
            {scoreText}
          </span>
        )}
      </div>

      <div className="flex w-full justify-center transition-transform duration-150 ease-out group-hover:scale-[1.03]">
        <div {...{ [CARD_VT_ATTR]: card.key }}>
          {lensesEnabled && comparison !== null && card.bundle ? (
            <ComparePreview card={card} comparison={comparison} />
          ) : p.hasFlat ? (
            <FlatPreview card={card} variant={variant} />
          ) : (
            <MissingFlatPreview />
          )}
        </div>
      </div>

      <div className="mb-3 flex w-full min-w-0 items-center justify-center space-x-1.5">
        <p title={card.title} className="min-w-0 truncate text-center text-[15px] font-medium">
          {card.title}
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
