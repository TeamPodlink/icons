// The artwork heroes: the flat vector (public detail), and the Liquid
// Glass rendition and difference panel (/dev only).

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { shapes } from "../../../packages/icons/src/core/shapes";
import {
  assetPath,
  comparisonLabels,
  flatPath,
  rasterPath,
  type CompareReference,
  type GlassBundle,
  type Platform,
} from "@/lib/platforms";
import type { IconVariant } from "@/lib/icon-variant";
import { ExplodedSvg } from "@/components/exploded-svg";
import { OutlineSvg } from "@/components/outline-svg";
import { useOutlineMode } from "@/lib/outline-mode";
import { useParallax } from "@/lib/use-parallax";
import { cn } from "@/lib/cn";
import { iconTransitionName } from "@/lib/view-transition";
import { assetRevisions } from "@/lib/dev-data";

function shapeMaskStyle(path: string): CSSProperties {
  const url = `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="${path}"/></svg>`
  )}")`;
  return {
    maskImage: url,
    maskSize: "100% 100%",
    maskRepeat: "no-repeat",
    WebkitMaskImage: url,
    WebkitMaskSize: "100% 100%",
    WebkitMaskRepeat: "no-repeat",
  };
}

const SUPERELLIPSE_SHINE_MASK = shapeMaskStyle(shapes.superellipse.svgPath(32));
const IOS_SHINE_MASK = shapeMaskStyle(shapes.ios.svgPath(32));

/** The Liquid Glass Default rendition (/dev detail only), with the
 *  shared-element name and the pointer parallax. Fills its container's
 *  width as a square, so it serves the 512px rendition (1024px PNG covers
 *  2x displays). */
export function GlassArtwork({ bundle, transitionKey }: { bundle: GlassBundle; transitionKey: string }) {
  const parallax = useParallax<HTMLDivElement>();
  const preview = assetPath(bundle.slug, { size: 512 });

  return (
    <div className="relative w-full py-2">
      {/* Named for the card → detail shared-element morph; tilts and
          shines under the pointer. */}
      <div
        ref={parallax.ref}
        style={{ viewTransitionName: iconTransitionName(transitionKey) }}
        className="relative aspect-square w-full"
      >
        <img
          src={preview}
          srcSet={`${preview} 1x, ${assetPath(bundle.slug)} 2x`}
          alt={`${bundle.title} app icon`}
          decoding="async"
          width={512}
          height={512}
          className="h-full w-full select-none"
        />
        {/* Specular highlight tracking the pointer; masked to the exact iOS
            squircle silhouette so the shine never leaks past the corners. */}
        <div
          ref={parallax.shineRef}
          aria-hidden="true"
          style={IOS_SHINE_MASK}
          className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300"
        />
      </div>
    </div>
  );
}

const IMG_MIN_ZOOM = 1;
const IMG_MAX_ZOOM = 16;

interface ImageViewport {
  zoom: number;
  tx: number;
  ty: number;
}

const DEFAULT_IMG_VIEWPORT: ImageViewport = { zoom: 1, tx: 0, ty: 0 };

function clampNum(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

function clampImageViewport(
  next: ImageViewport,
  bw: number,
  bh: number,
  heroPx: number
): ImageViewport {
  const zoom = clampNum(next.zoom, IMG_MIN_ZOOM, IMG_MAX_ZOOM);
  if (zoom <= 1.001) return DEFAULT_IMG_VIEWPORT;
  // Taper pan allowance smoothly to 0 as zoom returns to 100%, so pinching out
  // glides the icon cleanly back to center.
  const allowance = Math.min(1, zoom - 1);
  const maxX = (bw * 0.45 + heroPx * 0.5 * zoom) * allowance;
  const maxY = (bh * 0.45 + heroPx * 0.5 * zoom) * allowance;
  return {
    zoom,
    tx: clampNum(next.tx, -maxX, maxX),
    ty: clampNum(next.ty, -maxY, maxY),
  };
}

function heroSizeForBox(bw: number, bh: number): number {
  return Math.max(64, Math.min(bw - 48, bh - 96, 512));
}

/** The superellipse SVG in the chosen variant, scaled up to fill its
 *  container's width as a square, with pointer parallax at 100% and
 *  full-canvas trackpad pinch-to-zoom & panning when `fillCanvas` is set.
 *  Named `icon-<platform id>` for the card ↔ hero morph. */
export function FlatArtwork({
  platform,
  variant = "glass",
  showAnchors = false,
  fillCanvas = false,
  exploded = false,
}: {
  platform: Platform;
  variant?: IconVariant;
  showAnchors?: boolean;
  fillCanvas?: boolean;
  exploded?: boolean;
}) {
  const { outline } = useOutlineMode();
  const showOutline = outline && !exploded;
  const src = flatPath(platform.id, "superellipse", variant);
  const alt = `${platform.name} icon`;

  const canvasRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 512, h: 512 });
  const [viewport, setViewport] = useState<ImageViewport>(DEFAULT_IMG_VIEWPORT);
  const [dragging, setDragging] = useState(false);

  const boxRef = useRef(box);
  boxRef.current = box;
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;
  const dragRef = useRef<{
    pointerId: number;
    lastX: number;
    lastY: number;
  } | null>(null);

  useEffect(() => {
    if (showOutline) {
      dragRef.current = null;
      setDragging(false);
    }
  }, [showOutline]);

  const isZoomed = !showOutline && fillCanvas && viewport.zoom > 1.001;
  const parallax = useParallax<HTMLDivElement>(!showOutline && !exploded && !isZoomed);

  useLayoutEffect(() => {
    if (!fillCanvas || showOutline) return;
    const node = canvasRef.current;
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
  }, [fillCanvas, showOutline]);

  const zoomAt = useCallback((factor: number, clientX: number, clientY: number) => {
    const node = canvasRef.current;
    const rect = node?.getBoundingClientRect();
    const bw = rect && rect.width > 0 ? rect.width : boxRef.current.w;
    const bh = rect && rect.height > 0 ? rect.height : boxRef.current.h;
    const cx = rect ? clientX - rect.left - bw / 2 : 0;
    const cy = rect ? clientY - rect.top - bh / 2 : 0;
    const heroPx = heroSizeForBox(bw, bh);
    setViewport((cur) => {
      const nextZoom = clampNum(cur.zoom * factor, IMG_MIN_ZOOM, IMG_MAX_ZOOM);
      if (nextZoom <= 1.001) return DEFAULT_IMG_VIEWPORT;
      const ratio = nextZoom / cur.zoom;
      return clampImageViewport(
        {
          zoom: nextZoom,
          tx: cx - (cx - cur.tx) * ratio,
          ty: cy - (cy - cur.ty) * ratio,
        },
        bw,
        bh,
        heroPx
      );
    });
  }, []);

  const zoomCenter = useCallback((factor: number) => {
    const { w: bw, h: bh } = boxRef.current;
    const heroPx = heroSizeForBox(bw, bh);
    setViewport((cur) => {
      const nextZoom = clampNum(cur.zoom * factor, IMG_MIN_ZOOM, IMG_MAX_ZOOM);
      if (nextZoom <= 1.001) return DEFAULT_IMG_VIEWPORT;
      const ratio = nextZoom / cur.zoom;
      return clampImageViewport(
        { zoom: nextZoom, tx: cur.tx * ratio, ty: cur.ty * ratio },
        bw,
        bh,
        heroPx
      );
    });
  }, []);

  const resetZoom = useCallback(() => {
    setViewport(DEFAULT_IMG_VIEWPORT);
  }, []);

  // Trackpad pinch-to-zoom (ctrlKey wheel / Safari GestureEvent) and two-finger pan.
  useEffect(() => {
    if (!fillCanvas || showOutline) return;
    const node = canvasRef.current;
    if (!node) return;

    const onWheel = (e: WheelEvent) => {
      const rect = node.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const scaleMode = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? rect.height : 1;
      const dy = e.deltaY * scaleMode;
      const dx = e.deltaX * scaleMode;

      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const clampedDy = clampNum(dy, -80, 80);
        zoomAt(Math.exp(-clampedDy * 0.01), e.clientX, e.clientY);
        return;
      }

      const cur = viewportRef.current;
      if (cur.zoom > 1.001) {
        e.preventDefault();
        const heroPx = heroSizeForBox(rect.width, rect.height);
        setViewport((prev) =>
          clampImageViewport(
            { zoom: prev.zoom, tx: prev.tx - dx, ty: prev.ty - dy },
            rect.width,
            rect.height,
            heroPx
          )
        );
      }
    };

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
      if (e.clientX !== undefined && e.clientY !== undefined) {
        zoomAt(factor, e.clientX, e.clientY);
      } else {
        zoomCenter(factor);
      }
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
  }, [fillCanvas, showOutline, zoomAt, zoomCenter]);

  useEffect(() => {
    if (!fillCanvas || showOutline) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (e.key === "0") {
        e.preventDefault();
        resetZoom();
      } else if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        zoomCenter(1.5);
      } else if (e.key === "-") {
        e.preventDefault();
        zoomCenter(1 / 1.5);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fillCanvas, showOutline, resetZoom, zoomCenter]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isZoomed || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      lastX: e.clientX,
      lastY: e.clientY,
    };
    setDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const { w: bw, h: bh } = boxRef.current;
    const heroPx = heroSizeForBox(bw, bh);
    const dx = e.clientX - drag.lastX;
    const dy = e.clientY - drag.lastY;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    setViewport((prev) =>
      clampImageViewport(
        {
          zoom: prev.zoom,
          tx: prev.tx + dx,
          ty: prev.ty + dy,
        },
        bw,
        bh,
        heroPx
      )
    );
  };

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setDragging(false);
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isZoomed) {
      resetZoom();
      return;
    }
    zoomAt(3, e.clientX, e.clientY);
  };

  if (showOutline && fillCanvas) {
    return (
      <div
        style={{ viewTransitionName: iconTransitionName(platform.id) }}
        className="relative h-full w-full"
      >
        <OutlineSvg
          src={src}
          alt={alt}
          className="h-full w-full select-none"
          strokeWidth={1}
          showAnchors={showAnchors}
          interactive
          fillCanvas
        />
      </div>
    );
  }

  if (fillCanvas) {
    const heroPx = heroSizeForBox(box.w, box.h);
    const zoomPct = Math.round(viewport.zoom * 100);
    return (
      <div
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onDoubleClick={handleDoubleClick}
        className={cn(
          "relative flex h-full w-full items-center justify-center overflow-hidden",
          isZoomed ? "touch-none" : "touch-pinch-zoom",
          isZoomed && (dragging ? "cursor-grabbing" : "cursor-grab")
        )}
      >
        {exploded ? (
          <ExplodedSvg
            key={src}
            src={src}
            alt={alt}
            outline={outline}
            box={box}
            viewport={viewport}
            resetZoom={resetZoom}
          />
        ) : (
          <div
            style={
              isZoomed
                ? {
                    width: heroPx,
                    height: heroPx,
                    transform: `translate(${viewport.tx}px, ${viewport.ty}px) scale(${viewport.zoom})`,
                    transformOrigin: "center",
                  }
                : { width: heroPx, height: heroPx }
            }
            className="relative shrink-0"
          >
            <div
              ref={parallax.ref}
              style={{ viewTransitionName: iconTransitionName(platform.id) }}
              className="relative h-full w-full"
            >
              <img
                src={src}
                alt={alt}
                decoding="async"
                draggable={false}
                width={512}
                height={512}
                className="h-full w-full select-none"
              />
              <div
                ref={parallax.shineRef}
                aria-hidden="true"
                style={SUPERELLIPSE_SHINE_MASK}
                className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300"
              />
            </div>
          </div>
        )}

        {isZoomed && (
          <span
            className="absolute bottom-4 left-4 inline-flex items-center gap-1 rounded-full border border-neutral-200/80 bg-white/80 px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-neutral-500 backdrop-blur-sm dark:border-neutral-800/80 dark:bg-neutral-950/80 dark:text-neutral-400"
            onPointerDown={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label="Zoom out"
              onClick={() => zoomCenter(1 / 1.5)}
              className="inline-flex h-5 w-5 items-center justify-center rounded-full text-xs transition-colors hover:bg-neutral-200/70 dark:hover:bg-neutral-800"
            >
              −
            </button>
            <button
              type="button"
              aria-label="Reset zoom"
              onClick={resetZoom}
              className="rounded-full px-1.5 py-0.5 transition-colors hover:bg-neutral-200/70 dark:hover:bg-neutral-800"
            >
              {zoomPct}%
            </button>
            <button
              type="button"
              aria-label="Zoom in"
              disabled={viewport.zoom >= IMG_MAX_ZOOM - 0.01}
              onClick={() => zoomCenter(1.5)}
              className="inline-flex h-5 w-5 items-center justify-center rounded-full text-xs transition-colors hover:bg-neutral-200/70 disabled:opacity-35 dark:hover:bg-neutral-800"
            >
              +
            </button>
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="w-full py-2">
      <div
        ref={parallax.ref}
        style={{ viewTransitionName: iconTransitionName(platform.id) }}
        className="relative aspect-square w-full"
      >
        {showOutline ? (
          <OutlineSvg
            src={src}
            alt={alt}
            className="h-full w-full select-none"
            strokeWidth={1}
            overflowVisible
            showAnchors={showAnchors}
            interactive={showAnchors}
          />
        ) : (
          <>
            <img
              src={src}
              alt={alt}
              decoding="async"
              width={512}
              height={512}
              className="h-full w-full select-none"
            />
            <div
              ref={parallax.shineRef}
              aria-hidden="true"
              style={SUPERELLIPSE_SHINE_MASK}
              className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300"
            />
          </>
        )}
      </div>
    </div>
  );
}

/** Version local comparison inputs by content, leaving immutable CDN URLs alone. */
function comparisonSource(src: string): string {
  const revision = assetRevisions[src];
  return revision ? `${src}?v=${revision}` : src;
}

/** Width of the canvas rim band left out against a legacy store square,
 *  as a fraction of the icon (ictool's rim light runs ~30 px deep at 1024). */
const RIM_BAND = 0.04;

/** Square erosion of a 0/1 mask by `r` pixels (two separable passes). */
function erode(mask: Uint8Array, size: number, r: number): Uint8Array {
  const pass = (src: Uint8Array, horizontal: boolean) => {
    const dst = new Uint8Array(src.length);
    for (let line = 0; line < size; line++) {
      let run = 0;
      const at = (k: number) => (horizontal ? line * size + k : k * size + line);
      const runs = new Int32Array(size);
      for (let k = 0; k < size; k++) runs[k] = run = src[at(k)] ? run + 1 : 0;
      run = 0;
      for (let k = size - 1; k >= 0; k--) {
        run = src[at(k)] ? run + 1 : 0;
        dst[at(k)] = runs[k] > r && run > r ? 1 : 0;
      }
    }
    return dst;
  };
  return pass(pass(mask, true), false);
}

/** Four-times absolute difference for the selected pair of light artwork.
 * Scores use the central 60% crop; the canvas shows the whole shared area. */
export function CompareArtwork({
  platform,
  bundle,
  compact = false,
  reference,
}: {
  platform: Platform;
  bundle: GlassBundle;
  /** Grid-tile form: 256² canvas — the card already carries the drift
   *  chip. */
  compact?: boolean;
  /** Pair of assets to compare, shared with grid sorting and captions. */
  reference: CompareReference;
}) {
  // Use lossless masters; mask disagreement is excluded from the display.
  const SIZE = compact ? 256 : 512;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState<string | null>(null);
  const glassSrc = comparisonSource(reference !== "glass" ? rasterPath(bundle.slug) : assetPath(bundle.slug));
  // The vector wears the iOS shape here: it is the mask every Liquid Glass
  // rendition has, so the two silhouettes — and their canvas rims — register.
  const flatSrc = comparisonSource(reference === "glass-store" ? assetPath(bundle.slug) : flatPath(platform.id, "ios"));
  useEffect(() => {
    let cancelled = false;
    setError(null);
    canvasRef.current?.getContext("2d")?.clearRect(0, 0, SIZE, SIZE);
    const load = (src: string) =>
      new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        if (!src.startsWith("/")) img.crossOrigin = "anonymous";
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error(`could not load ${src}`));
        img.src = src;
      });
    Promise.all([load(glassSrc), load(flatSrc)])
      .then(([g, v]) => {
        if (cancelled) return;
        const draw = (img: HTMLImageElement) => {
          const c = document.createElement("canvas");
          c.width = SIZE;
          c.height = SIZE;
          const ctx = c.getContext("2d", { willReadFrequently: true })!;
          ctx.drawImage(img, 0, 0, SIZE, SIZE);
          return ctx.getImageData(0, 0, SIZE, SIZE).data;
        };
        const a = draw(g), b = draw(v);
        const out = new ImageData(SIZE, SIZE);
        const o = out.data;
        const shared = new Uint8Array(SIZE * SIZE);
        for (let p = 0; p < shared.length; p++) shared[p] = a[p * 4 + 3] >= 250 && b[p * 4 + 3] >= 250 ? 1 : 0;
        // A legacy store square has no canvas rim: leave out the band where
        // ours draws one, so the panel shows artwork, not the missing rim.
        const inside =
          reference !== "glass" && bundle.storeArt === "legacy" ? erode(shared, SIZE, Math.round(SIZE * RIM_BAND)) : shared;
        for (let i = 0; i < o.length; i += 4) {
          const both = inside[i / 4] === 1;
          o[i] = both ? Math.min(255, Math.abs(a[i] - b[i]) * 4) : 0;
          o[i + 1] = both ? Math.min(255, Math.abs(a[i + 1] - b[i + 1]) * 4) : 0;
          o[i + 2] = both ? Math.min(255, Math.abs(a[i + 2] - b[i + 2]) * 4) : 0;
          o[i + 3] = 255;
        }
        canvasRef.current?.getContext("2d")?.putImageData(out, 0, 0);
      })
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [glassSrc, flatSrc, SIZE, reference, bundle.storeArt]);
  const cap = "font-mono text-xs text-neutral-500 dark:text-neutral-400";
  return (
    <div className="w-full">
      <div className="relative aspect-square w-full overflow-hidden rounded-[22%] bg-black">
        <canvas
          ref={canvasRef}
          width={SIZE}
          height={SIZE}
          aria-label={`4× absolute difference, ${bundle.title}: ${comparisonLabels[reference]}`}
          className="h-full w-full select-none"
        />
        {error && (
          <p className={cn(cap, "absolute inset-0 flex items-center justify-center p-4 text-center")}>
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
