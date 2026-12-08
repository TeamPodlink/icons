// The artwork heroes: the flat vector (public detail), and the Liquid
// Glass rendition and difference panel (/dev only).

import { useEffect, useRef, useState } from "react";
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
import { useParallax } from "@/lib/use-parallax";
import { cn } from "@/lib/cn";
import { iconTransitionName } from "@/lib/view-transition";
import { assetRevisions } from "@/lib/dev-data";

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
        {/* Specular highlight tracking the pointer; radius matches the
            icon squircle so the shine stays on the artwork. */}
        <div
          ref={parallax.shineRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[22.5%] opacity-0 transition-opacity duration-300"
        />
      </div>
    </div>
  );
}

/** The superellipse SVG in the chosen variant, scaled up to fill its
 *  container's width as a square, with the pointer parallax. Named
 *  `icon-<platform id>` for the card ↔ hero morph. */
export function FlatArtwork({
  platform,
  variant = "glass",
}: {
  platform: Platform;
  variant?: IconVariant;
}) {
  const parallax = useParallax<HTMLDivElement>();
  return (
    <div className="w-full py-2">
      <div
        ref={parallax.ref}
        style={{ viewTransitionName: iconTransitionName(platform.id) }}
        className="relative aspect-square w-full"
      >
        <img
          src={flatPath(platform.id, "superellipse", variant)}
          alt={`${platform.name} icon`}
          decoding="async"
          width={512}
          height={512}
          className="h-full w-full select-none"
        />
        <div
          ref={parallax.shineRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[22.5%] opacity-0 transition-opacity duration-300"
        />
      </div>
    </div>
  );
}

/** Version local comparison inputs by content, leaving immutable CDN URLs alone. */
function comparisonSource(src: string): string {
  const revision = assetRevisions[src];
  return revision ? `${src}?v=${revision}` : src;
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
        for (let i = 0; i < o.length; i += 4) {
          const both = a[i + 3] >= 250 && b[i + 3] >= 250;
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
  }, [glassSrc, flatSrc, SIZE]);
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
