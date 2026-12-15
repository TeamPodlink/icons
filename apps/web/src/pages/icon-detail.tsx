import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  Link,
  Navigate,
  useLocation,
  useParams,
  useSearchParams,
} from "react-router";
import { ArrowLeft, ChevronDown, SquareArrowOutUpRight } from "lucide-react";
import {
  ContextMenu,
  type ContextMenuItem,
} from "@/components/context-menu";
import { ExplodedToggle } from "@/components/outline-toggle";
import { useHeaderDetailSlot } from "@/src/app";
import { FlatArtwork } from "@/components/artwork";
import { PageCard } from "@/components/page-card";
import { copyItemsFor, downloadItemsFor, menuItemsFor } from "@/lib/asset-menus";
import { parseIconVariant, type IconVariant } from "@/lib/icon-variant";
import { VariantToggle } from "@/components/segmented";
import { resolvePlatform, type Platform } from "@/lib/platforms";
import { useTitle } from "@/lib/use-title";
import {
  cardTransitionStyle,
  setPendingReturnKey,
  useTransitionNavigate,
} from "@/lib/view-transition";
import { cn } from "@/lib/cn";
import { defaultGridOrder, readGridOrder } from "@/lib/grid-order";
import { NotFound } from "@/src/pages/not-found";

/** Square-hero sizing rule: fill the body column up to whichever bites
 *  first — the column width, the viewport height minus ~20rem of chrome
 *  and breathing room (header + toolbar + padding), or 512px. */
export const SQUARE_HERO_WIDTH = "min(100%, calc(100vh - 20rem), 32rem)";

const toolbarBtnCls =
  "flex cursor-pointer items-center space-x-1.5 rounded-md px-2 py-1.5 text-sm text-neutral-600 hover:bg-neutral-200 hover:text-black dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white";

/** Toolbar action: a labeled button (Copy / Download; no leading icon —
 *  the centered segmented control needs the room). With one leaf option
 *  it's a one-click button firing that action directly; with more it
 *  grows a chevron and opens the menu anchored to the button's
 *  bottom-right edge (ContextMenu in alignRight mode). Driven by the
 *  shared builders' item count, so it stays correct if the trees change. */
function ToolbarMenu({
  label,
  items,
}: {
  label: string;
  items: ContextMenuItem[];
}) {
  const btnRef = useRef<HTMLButtonElement>(null);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  // The menu's click-away pointerdown fires before this button's click:
  // remember whether the menu was open at press time so a second click
  // toggles closed instead of instantly reopening.
  const wasOpenRef = useRef(false);
  const single =
    items.length === 1 && !items[0].children ? items[0] : null;
  if (single)
    return (
      <button
        type="button"
        title={`${label} ${single.label}`}
        onClick={() => single.onSelect?.()}
        className={toolbarBtnCls}
      >
        <span>{label}</span>
      </button>
    );
  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={menu !== null}
        onPointerDown={() => {
          wasOpenRef.current = menu !== null;
        }}
        onClick={() => {
          if (wasOpenRef.current) {
            wasOpenRef.current = false;
            return;
          }
          const r = btnRef.current!.getBoundingClientRect();
          setMenu({ x: r.right, y: r.bottom + 4 });
        }}
        className={toolbarBtnCls}
      >
        <span>{label}</span>
        <ChevronDown size={14} strokeWidth={1.8} />
      </button>
      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          alignRight
          items={items}
          label={`${label} options`}
          onClose={() => setMenu(null)}
        />
      )}
    </>
  );
}

/** A segmented control of text-labelled options, for the toolbar center. */
/**
 * The detail chrome shared by /icon/:id and /dev/icon/:id: the grid's
 * PageCard with a sticky toolbar — back arrow, the platform name (the
 * page H1) and website link on the left, `center` in the middle, `actions`
 * on the right — over the centered hero. Resolves the route's id (aliases
 * canonicalize with a replace-navigation keeping the query; unknown ids
 * get the site 404) and wires ← / → to step through the grid the detail
 * was opened from. `home` is where Back goes on a direct load.
 */
export function DetailShell({
  home,
  children,
}: {
  home: string;
  children: (platform: Platform, setParam: (key: string, value: string | null) => void) => {
    center?: ReactNode;
    actions?: ReactNode;
    hero?: ReactNode;
    vector?: IconVariant;
    menu?: ContextMenuItem[];
    fullCanvas?: boolean;
  };
}) {
  const { id = "" } = useParams();
  const location = useLocation();
  const navigate = useTransitionNavigate();
  const [params, setParams] = useSearchParams();
  const detailSlot = useHeaderDetailSlot();
  const [exploded, setExploded] = useState(false);
  const [heroMenu, setHeroMenu] = useState<{ x: number; y: number } | null>(null);
  const platform = resolvePlatform(id);
  useTitle(platform ? `${platform.name} · Podcast Icon Studio` : "Not found · Podcast Icon Studio");

  // ← / → step to the previous / next platform of the grid this detail
  // was opened from (router state from the card; the home grid's Popular
  // order on a direct load). The step replaces the history entry, so
  // Back still returns to the grid in one hop, and carries the order on.
  // The query string (variant, comparison) travels with it. Editable
  // targets, modified keys and an open menu are left alone.
  useEffect(() => {
    const grid = readGridOrder(location.state) ?? defaultGridOrder();
    const base = location.pathname.slice(0, location.pathname.lastIndexOf("/"));
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.defaultPrevented) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (document.querySelector('[role="menu"]')) return;
      const i = grid.ids.indexOf(id);
      if (i < 0) return;
      const next = grid.ids[i + (e.key === "ArrowRight" ? 1 : -1)];
      if (!next) return;
      e.preventDefault();
      navigate(
        { pathname: `${base}/${next}`, search: location.search },
        { state: { grid }, replace: true }
      );
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [id, location.state, location.pathname, location.search, navigate]);

  if (!platform) return <NotFound />;
  if (platform.id !== id)
    return (
      <Navigate
        to={{
          pathname: location.pathname.replace(/[^/]*$/, platform.id),
          search: location.search,
        }}
        replace
      />
    );

  const p = platform;
  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value === null) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true, preventScrollReset: true });
  };
  const { center, actions, hero, vector, menu, fullCanvas: defaultCanvas } = children(p, setParam);
  const fullCanvas = defaultCanvas || (!!vector && exploded);
  const artwork = vector ? (
    <div style={cardTransitionStyle(p.id)} className={fullCanvas ? "h-full w-full" : undefined}>
      <FlatArtwork
        key={`${p.id}-${exploded}`}
        platform={p}
        variant={vector}
        showAnchors={defaultCanvas}
        fillCanvas={fullCanvas}
        exploded={exploded}
      />
    </div>
  ) : hero;

  // The back affordance: pop when there's in-app history to return to
  // (replaying any recorded morph); on a direct load go to `home`
  // instead. The router's history index is the truthful signal — a
  // query switch replaces (new location.key, same entry), so idx stays
  // 0 on a direct-loaded page. Recording the return key first lets the
  // destination grid card name itself during the commit, so the hero
  // morphs back into its cell.
  const back = () => {
    setPendingReturnKey(p.id);
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) navigate(-1);
    else navigate(home);
  };

  return (
    <PageCard viewportClassName="flex flex-col">
      {vector && detailSlot && createPortal(
        <ExplodedToggle active={exploded} onToggle={() => setExploded((on) => !on)} />,
        detailSlot
      )}
      {/* Narrow screens put the center control on a row of its own. */}
      <div className="sticky top-0 z-40 grid min-h-12 shrink-0 grid-cols-[1fr_auto] items-center gap-x-2 gap-y-1.5 border-b sm:grid-cols-[1fr_auto_1fr] border-neutral-200 bg-white/80 px-4 py-1.5 backdrop-blur-sm dark:border-neutral-800 dark:bg-neutral-900/40">
        <div className="flex min-w-0 items-center space-x-1.5">
          <button
            type="button"
            onClick={back}
            aria-label="Back to the directory"
            title="Back to the directory"
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-neutral-600 hover:bg-neutral-200 hover:text-black dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
          >
            <ArrowLeft size={16} strokeWidth={1.8} />
          </button>
          <h1 className="truncate text-sm font-medium">{p.name}</h1>
          {p.url && (
            <a
              href={p.url}
              target="_blank"
              rel="noreferrer noopener"
              title={`${p.name} website`}
              aria-label={`${p.name} website`}
              className="shrink-0 text-neutral-400 hover:text-black dark:text-neutral-500 dark:hover:text-white"
            >
              <SquareArrowOutUpRight size={13} strokeWidth={1.8} />
            </a>
          )}
        </div>
        <div className="order-3 col-span-2 flex justify-center empty:hidden sm:order-none sm:col-span-1 sm:empty:block">
          {center}
        </div>
        <div className="flex items-center justify-end space-x-0.5">{actions}</div>
      </div>

      {/* Only artwork participates in centering within the detail viewport. */}
      <div
        onContextMenu={(e) => {
          if (!menu?.length) return;
          e.preventDefault();
          setHeroMenu({ x: e.clientX, y: e.clientY });
        }}
        data-detail-artwork=""
        className={cn(
          "relative flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden",
          !fullCanvas && "px-6"
        )}
      >
        {fullCanvas ? (
          <div className="absolute inset-0">{artwork}</div>
        ) : (
          <div style={{ width: SQUARE_HERO_WIDTH }}>{artwork}</div>
        )}
      </div>

      {heroMenu && menu && (
        <ContextMenu
          x={heroMenu.x}
          y={heroMenu.y}
          items={menu}
          label={`${p.name} actions`}
          onClose={() => setHeroMenu(null)}
        />
      )}
    </PageCard>
  );
}

/**
 * /icon/:id: the superellipse SVG in the chosen variant (?variant=flat;
 * Glass is the default and stays out of the URL), with Copy and Download
 * for that SVG and the platform's Liquid Glass rasters.
 */
export function IconDetailPage() {
  const [params] = useSearchParams();
  const variant = parseIconVariant(params.get("variant"));
  return (
    <DetailShell home="/">
      {(p, setParam) => ({
        center: p.hasFlat ? (
          <VariantToggle
            value={variant}
            onChange={(v) => setParam("variant", v === "glass" ? null : v)}
          />
        ) : undefined,
        actions: p.hasFlat && (
          <>
            <ToolbarMenu label="Copy" items={copyItemsFor(p, [variant])} />
            <ToolbarMenu label="Download" items={downloadItemsFor(p, [variant])} />
          </>
        ),
        menu: menuItemsFor(p, [variant]),
        fullCanvas: p.hasFlat,
        vector: p.hasFlat ? variant : undefined,
      })}
    </DetailShell>
  );
}
