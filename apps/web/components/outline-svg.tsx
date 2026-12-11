import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import {
  extractOutlineAnchors,
  fetchOutlineSvgTemplate,
  instantiateOutlineSvg,
} from "@/lib/outline-mode";

const ANCHOR_PX = 4.5;
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 32;

interface Viewport {
  zoom: number;
  /** Offset of the viewport center from the icon's base viewBox center, in SVG units. */
  dx: number;
  dy: number;
}

const DEFAULT_VIEWPORT: Viewport = { zoom: 1, dx: 0, dy: 0 };

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

function clampViewport(next: Viewport, vbW: number, vbH: number, fillCanvas: boolean): Viewport {
  const minZoom = fillCanvas ? MIN_ZOOM : 1;
  const zoom = clamp(next.zoom, minZoom, MAX_ZOOM);
  if (!fillCanvas && zoom <= 1.001) return DEFAULT_VIEWPORT;
  const limitX = vbW * 0.75;
  const limitY = vbH * 0.75;
  return {
    zoom,
    dx: clamp(next.dx, -limitX, limitX),
    dy: clamp(next.dy, -limitY, limitY),
  };
}

/**
 * Renders an exported icon SVG in Adobe Illustrator–style Outline Mode:
 * crisp non-scaling hairline strokes with all fills, gradients, blurs,
 * shadows, and clipping masks stripped and mask/clip paths revealed.
 */
export function OutlineSvg({
  src,
  alt,
  className,
  strokeWidth = 1,
  lazy = false,
  overflowVisible = false,
  showAnchors = false,
  interactive = false,
  fillCanvas = false,
}: {
  src: string;
  alt: string;
  className?: string;
  strokeWidth?: number;
  lazy?: boolean;
  overflowVisible?: boolean;
  showAnchors?: boolean;
  interactive?: boolean;
  fillCanvas?: boolean;
}) {
  const hostRef = useRef<HTMLSpanElement>(null);
  const svgHostRef = useRef<HTMLSpanElement>(null);
  const rawId = useId();
  const prefix = useMemo(() => `ol_${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}_`, [rawId]);
  const [visible, setVisible] = useState(!lazy);
  const [template, setTemplate] = useState<string | null>(null);
  const [box, setBox] = useState({ w: 512, h: 512 });
  const [viewport, setViewport] = useState<Viewport>(DEFAULT_VIEWPORT);
  const [dragging, setDragging] = useState(false);

  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;
  const boxRef = useRef(box);
  boxRef.current = box;
  const dragRef = useRef<{
    pointerId: number;
    lastX: number;
    lastY: number;
  } | null>(null);

  useEffect(() => {
    if (!lazy || visible) return;
    const node = hostRef.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: "200px" }
    );
    io.observe(node);
    return () => io.disconnect();
  }, [lazy, visible]);

  useLayoutEffect(() => {
    if (!showAnchors && !interactive) return;
    const node = hostRef.current;
    if (!node) return;
    const update = () => {
      const w = node.clientWidth;
      const h = node.clientHeight;
      if (w > 0 && h > 0) setBox((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };
    update();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(update);
    ro.observe(node);
    return () => ro.disconnect();
  }, [showAnchors, interactive]);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    fetchOutlineSvgTemplate(src)
      .then((tpl) => {
        if (!cancelled) setTemplate(tpl);
      })
      .catch(() => {
        if (!cancelled) setTemplate(null);
      });
    return () => {
      cancelled = true;
    };
  }, [src, visible]);

  const html = useMemo(
    () => (template ? instantiateOutlineSvg(template, prefix) : null),
    [template, prefix]
  );

  // Memoize the prop object itself so drag-state re-renders don't replace
  // the live SVG DOM and wipe out the imperative zoomed viewBox.
  const innerHtml = useMemo(() => (html ? { __html: html } : undefined), [html]);

  const anchors = useMemo(
    () => ((showAnchors || interactive) && template ? extractOutlineAnchors(template) : null),
    [showAnchors, interactive, template]
  );

  const baseViewBox = anchors?.viewBox ?? ([0, 0, 32, 32] as const);
  const [baseVbX, baseVbY, baseVbW, baseVbH] = baseViewBox;

  const baseVbRef = useRef(baseViewBox);
  baseVbRef.current = baseViewBox;

  /** Compute visible SVG viewBox dimensions for a given zoom level. */
  const viewSizeForZoom = useCallback(
    (zoom: number, bw: number, bh: number, vbW: number, vbH: number): [number, number] => {
      if (!fillCanvas) return [vbW / zoom, vbH / zoom];
      // Match the detail hero's 100% size (max 512px, centered with breathing room).
      const heroPx = Math.max(64, Math.min(bw - 48, bh - 96, 512));
      const ppu = (heroPx / Math.max(vbW, vbH)) * zoom;
      return [bw / ppu, bh / ppu];
    },
    [fillCanvas]
  );

  const activeViewBox = useMemo<readonly [number, number, number, number]>(() => {
    if (!interactive && !fillCanvas) return baseViewBox;
    const [vw, vh] = viewSizeForZoom(viewport.zoom, box.w, box.h, baseVbW, baseVbH);
    const cx = baseVbX + baseVbW / 2 + viewport.dx;
    const cy = baseVbY + baseVbH / 2 + viewport.dy;
    return [cx - vw / 2, cy - vh / 2, vw, vh];
  }, [interactive, fillCanvas, viewport, box.w, box.h, baseViewBox, baseVbX, baseVbY, baseVbW, baseVbH, viewSizeForZoom]);

  // Synchronize the live SVG viewBox so strokes stay crisp 1px vectors at every zoom level.
  useLayoutEffect(() => {
    if (!interactive && !fillCanvas) return;
    const svg = svgHostRef.current?.querySelector("svg");
    if (!svg) return;
    const [vx, vy, vw, vh] = activeViewBox;
    svg.setAttribute("viewBox", `${vx} ${vy} ${vw} ${vh}`);
  }, [interactive, fillCanvas, html, activeViewBox]);

  const zoomAt = useCallback(
    (factor: number, fx: number, fy: number) => {
      const [, , vbW, vbH] = baseVbRef.current;
      const { w: bw, h: bh } = boxRef.current;
      setViewport((cur) => {
        const minZoom = fillCanvas ? MIN_ZOOM : 1;
        const nextZoom = clamp(cur.zoom * factor, minZoom, MAX_ZOOM);
        if (!fillCanvas && nextZoom <= 1.001) return DEFAULT_VIEWPORT;
        const [vw0, vh0] = viewSizeForZoom(cur.zoom, bw, bh, vbW, vbH);
        const [vw1, vh1] = viewSizeForZoom(nextZoom, bw, bh, vbW, vbH);
        return clampViewport(
          {
            zoom: nextZoom,
            dx: cur.dx + (fx - 0.5) * (vw0 - vw1),
            dy: cur.dy + (fy - 0.5) * (vh0 - vh1),
          },
          vbW,
          vbH,
          fillCanvas
        );
      });
    },
    [fillCanvas, viewSizeForZoom]
  );

  const resetZoom = useCallback(() => {
    setViewport(DEFAULT_VIEWPORT);
  }, []);

  // Trackpad pinch-to-zoom (ctrlKey wheel / Safari gesture) and two-finger pan.
  useEffect(() => {
    if (!interactive) return;
    const node = hostRef.current;
    if (!node) return;

    const onWheel = (e: WheelEvent) => {
      const rect = node.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const scaleMode = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? rect.height : 1;
      const dy = e.deltaY * scaleMode;
      const dx = e.deltaX * scaleMode;

      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const fx = clamp((e.clientX - rect.left) / rect.width, 0, 1);
        const fy = clamp((e.clientY - rect.top) / rect.height, 0, 1);
        const clampedDy = clamp(dy, -80, 80);
        const factor = Math.exp(-clampedDy * 0.01);
        zoomAt(factor, fx, fy);
        return;
      }

      // Two-finger trackpad scroll pans freely in full-canvas mode, or once zoomed in.
      const cur = viewportRef.current;
      if (fillCanvas || cur.zoom > 1.001) {
        e.preventDefault();
        const [, , vbW, vbH] = baseVbRef.current;
        const [vw, vh] = viewSizeForZoom(cur.zoom, rect.width, rect.height, vbW, vbH);
        setViewport((prev) =>
          clampViewport(
            {
              zoom: prev.zoom,
              dx: prev.dx + (dx / rect.width) * vw,
              dy: prev.dy + (dy / rect.height) * vh,
            },
            vbW,
            vbH,
            fillCanvas
          )
        );
      }
    };

    // Safari trackpad pinch fires GestureEvent (scale relative to gesture start).
    let gestureScale = 1;
    let gestureActive = false;
    type SafariGestureEvent = Event & { scale?: number; clientX?: number; clientY?: number };

    const onGestureStart = (e: SafariGestureEvent) => {
      e.preventDefault();
      gestureActive = true;
      gestureScale = e.scale ?? 1;
    };
    const onGestureChange = (e: SafariGestureEvent) => {
      e.preventDefault();
      if (!gestureActive || !e.scale || gestureScale <= 0) return;
      const factor = e.scale / gestureScale;
      gestureScale = e.scale;
      const rect = node.getBoundingClientRect();
      const fx =
        e.clientX !== undefined && rect.width > 0
          ? clamp((e.clientX - rect.left) / rect.width, 0, 1)
          : 0.5;
      const fy =
        e.clientY !== undefined && rect.height > 0
          ? clamp((e.clientY - rect.top) / rect.height, 0, 1)
          : 0.5;
      zoomAt(factor, fx, fy);
    };
    const onGestureEnd = (e: Event) => {
      e.preventDefault();
      gestureActive = false;
      gestureScale = 1;
    };

    const onWheelWrapped = (e: WheelEvent) => {
      if (gestureActive && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        return;
      }
      onWheel(e);
    };

    node.addEventListener("wheel", onWheelWrapped, { passive: false });
    node.addEventListener("gesturestart", onGestureStart);
    node.addEventListener("gesturechange", onGestureChange);
    node.addEventListener("gestureend", onGestureEnd);
    return () => {
      node.removeEventListener("wheel", onWheelWrapped);
      node.removeEventListener("gesturestart", onGestureStart);
      node.removeEventListener("gesturechange", onGestureChange);
      node.removeEventListener("gestureend", onGestureEnd);
    };
  }, [interactive, fillCanvas, zoomAt, viewSizeForZoom]);

  // Keyboard zoom shortcuts (0 to reset, +/- to step) in full-canvas outline mode.
  useEffect(() => {
    if (!interactive || !fillCanvas) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (e.key === "0") {
        e.preventDefault();
        resetZoom();
      } else if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        zoomAt(1.5, 0.5, 0.5);
      } else if (e.key === "-") {
        e.preventDefault();
        zoomAt(1 / 1.5, 0.5, 0.5);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [interactive, fillCanvas, resetZoom, zoomAt]);

  const canPan = interactive && (fillCanvas || viewport.zoom > 1.001);

  const handlePointerDown = (e: React.PointerEvent<HTMLSpanElement>) => {
    if (!canPan || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      lastX: e.clientX,
      lastY: e.clientY,
    };
    setDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLSpanElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const [, , vbW, vbH] = baseVbRef.current;
    const cur = viewportRef.current;
    const [vw, vh] = viewSizeForZoom(cur.zoom, rect.width, rect.height, vbW, vbH);
    const deltaX = ((e.clientX - drag.lastX) / rect.width) * vw;
    const deltaY = ((e.clientY - drag.lastY) / rect.height) * vh;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    setViewport((prev) =>
      clampViewport(
        { zoom: prev.zoom, dx: prev.dx - deltaX, dy: prev.dy - deltaY },
        vbW,
        vbH,
        fillCanvas
      )
    );
  };

  const endDrag = (e: React.PointerEvent<HTMLSpanElement>) => {
    if (dragRef.current?.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setDragging(false);
  };

  const isModified =
    interactive &&
    (Math.abs(viewport.zoom - 1) > 0.005 || Math.abs(viewport.dx) > 0.01 || Math.abs(viewport.dy) > 0.01);

  const handleDoubleClick = (e: React.MouseEvent<HTMLSpanElement>) => {
    if (!interactive) return;
    if (isModified) {
      resetZoom();
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const fx = clamp((e.clientX - rect.left) / rect.width, 0, 1);
    const fy = clamp((e.clientY - rect.top) / rect.height, 0, 1);
    zoomAt(3, fx, fy);
  };

  const clipViewport = fillCanvas || !overflowVisible || isModified;

  const anchorPath = useMemo(() => {
    if (!showAnchors || !anchors || anchors.points.length === 0) return "";
    const [vx, vy, vw, vh] = activeViewBox;
    const half = ANCHOR_PX / 2;
    const padX = (ANCHOR_PX / box.w) * vw * 2;
    const padY = (ANCHOR_PX / box.h) * vh * 2;
    const parts: string[] = [];
    for (const [px, py] of anchors.points) {
      if (clipViewport && (px < vx - padX || px > vx + vw + padX || py < vy - padY || py > vy + vh + padY)) {
        continue;
      }
      const x = ((px - vx) / vw) * box.w - half;
      const y = ((py - vy) / vh) * box.h - half;
      parts.push(`M${x.toFixed(2)} ${y.toFixed(2)}h${ANCHOR_PX}v${ANCHOR_PX}h${-ANCHOR_PX}z`);
    }
    return parts.join("");
  }, [showAnchors, anchors, activeViewBox, box.w, box.h, clipViewport]);

  const zoomPct = Math.round(viewport.zoom * 100);
  const minZoom = fillCanvas ? MIN_ZOOM : 1;

  return (
    <span
      ref={hostRef}
      role="img"
      aria-label={alt}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onDoubleClick={handleDoubleClick}
      className={cn(
        "relative block text-neutral-900 dark:text-neutral-100",
        interactive && (isModified ? "touch-none" : "touch-pinch-zoom"),
        !fillCanvas &&
          isModified &&
          "rounded-2xl ring-1 ring-neutral-200/80 dark:ring-neutral-800/80",
        canPan && (dragging ? "cursor-grabbing" : "cursor-grab"),
        className
      )}
    >
      <span
        ref={svgHostRef}
        style={{ ["--ol-sw" as string]: `${strokeWidth}px` }}
        className={cn(
          "block h-full w-full",
          clipViewport
            ? "overflow-hidden rounded-[inherit] [&>svg]:overflow-hidden"
            : "[&>svg]:overflow-visible"
        )}
        dangerouslySetInnerHTML={innerHtml}
      />
      {showAnchors && anchors && anchorPath && (
        <svg
          aria-hidden="true"
          viewBox={`0 0 ${box.w} ${box.h}`}
          data-outline-anchors="true"
          className={cn(
            "pointer-events-none absolute inset-0 h-full w-full",
            clipViewport ? "overflow-hidden rounded-[inherit]" : "overflow-visible"
          )}
        >
          <path
            d={anchorPath}
            strokeWidth={1.15}
            className="fill-white stroke-blue-500 dark:fill-neutral-950 dark:stroke-blue-400"
          />
        </svg>
      )}
      {(showAnchors || interactive) && anchors && (
        <span
          className={cn(
            "pointer-events-none absolute flex items-center justify-between font-mono text-[11px] tabular-nums",
            fillCanvas ? "inset-x-4 bottom-4" : "inset-x-0 -bottom-7"
          )}
        >
          {interactive ? (
            <span
              className={cn(
                "pointer-events-auto inline-flex items-center gap-1 text-neutral-500 dark:text-neutral-400",
                fillCanvas &&
                  "rounded-full border border-neutral-200/80 bg-white/80 px-1.5 py-0.5 backdrop-blur-sm dark:border-neutral-800/80 dark:bg-neutral-950/80"
              )}
              onPointerDown={(e) => e.stopPropagation()}
              onDoubleClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                aria-label="Zoom out"
                disabled={viewport.zoom <= minZoom + 0.005}
                onClick={() => zoomAt(1 / 1.5, 0.5, 0.5)}
                className="inline-flex h-5 w-5 items-center justify-center rounded-full text-xs transition-colors hover:bg-neutral-200/70 disabled:opacity-35 dark:hover:bg-neutral-800"
              >
                −
              </button>
              <button
                type="button"
                aria-label="Reset zoom"
                disabled={!isModified}
                onClick={resetZoom}
                className="rounded-full px-1.5 py-0.5 transition-colors hover:bg-neutral-200/70 disabled:pointer-events-none dark:hover:bg-neutral-800"
              >
                {zoomPct}%
              </button>
              <button
                type="button"
                aria-label="Zoom in"
                disabled={viewport.zoom >= MAX_ZOOM - 0.01}
                onClick={() => zoomAt(1.5, 0.5, 0.5)}
                className="inline-flex h-5 w-5 items-center justify-center rounded-full text-xs transition-colors hover:bg-neutral-200/70 disabled:opacity-35 dark:hover:bg-neutral-800"
              >
                +
              </button>
            </span>
          ) : (
            <span />
          )}
          {showAnchors && (
            <span
              aria-hidden="true"
              className={cn(
                "select-none text-blue-600/80 dark:text-blue-400/80",
                fillCanvas &&
                  "rounded-full border border-neutral-200/80 bg-white/80 px-2.5 py-1 backdrop-blur-sm dark:border-neutral-800/80 dark:bg-neutral-950/80"
              )}
            >
              {anchors.points.length} {anchors.points.length === 1 ? "anchor" : "anchors"}
            </span>
          )}
        </span>
      )}
    </span>
  );
}
