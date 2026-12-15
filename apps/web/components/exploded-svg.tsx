import { useCallback, useEffect, useId, useRef, useState } from "react";
import { ChevronDown, ChevronUp, X } from "lucide-react";
import { shapes } from "../../../packages/icons/src/core/shapes";
import { rewriteSvgIds } from "../../../packages/icons/src/core/svg";
import { cn } from "@/lib/cn";
import { splitSvgLayers } from "@/lib/exploded-svg";
import { extractOutlineAnchors, fetchArtworkSvg, styleOutlineGeometry } from "@/lib/outline-mode";

const plate = shapes.superellipse.svgPath(32);

async function loadStack(src: string, prefix: string) {
  const source = await fetchArtworkSvg(src);
  const scoped = rewriteSvgIds(source, (id) => prefix + id);
  const svg = new DOMParser().parseFromString(scoped, "image/svg+xml").documentElement;
  if (svg.localName !== "svg") throw new Error("Invalid icon SVG");

  // Split the original paint operations once. The standalone outline template
  // promotes masks and drops effects, which would change the layer numbers.
  const layers = splitSvgLayers(svg);
  if (!layers.length) throw new Error("No layers in icon SVG");
  const split = layers.some((l) => l.first !== l.last) ? splitSvgLayers(svg, false) : [];
  const planes = [...layers, ...split];
  const defs = { __html: svg.innerHTML };
  const painted = planes.map(({ element }) => ({ __html: element.innerHTML }));

  // Keep <use> targets in the same document while styling each isolated layer.
  const resources = svg.ownerDocument.createElementNS(svg.namespaceURI, "defs");
  resources.append(...Array.from(svg.children));
  svg.append(resources, ...planes.map(({ element }) => element));
  styleOutlineGeometry(svg);
  const rendered = planes.map(({ label, element, first, last }, i) => ({
    label,
    first,
    last,
    painted: painted[i],
    outline: { __html: element.innerHTML },
    points: extractOutlineAnchors(svg, element).points,
  }));
  return {
    defs,
    outlineDefs: { __html: resources.innerHTML },
    fill: svg.getAttribute("fill") ?? undefined,
    layers: rendered.slice(0, layers.length),
    split: rendered.slice(layers.length),
  };
}

type Stack = Awaited<ReturnType<typeof loadStack>>;

function layerNumber({ first, last }: Stack["layers"][number], padded = false) {
  const format = (n: number) => String(n).padStart(padded ? 2 : 1, "0");
  return first === last ? format(first) : `${format(first)}–${format(last)}`;
}

const stepClass =
  "flex size-6 cursor-pointer items-center justify-center rounded-full hover:bg-neutral-200 dark:hover:bg-neutral-800 disabled:cursor-default disabled:opacity-30";

/** Orthographic projection of the exported 32-unit icon, back to front. */
export function ExplodedSvg({
  src,
  alt,
  outline,
  box,
  viewport,
  resetZoom,
}: {
  src: string;
  alt: string;
  outline: boolean;
  box: { w: number; h: number };
  viewport: { tx: number; ty: number; zoom: number };
  resetZoom: () => void;
}) {
  const id = `ex_${useId().replace(/\W/g, "")}_`;
  const [stack, setStack] = useState<Stack | null>();
  const [split, setSplit] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const close = useRef<HTMLButtonElement>(null);
  const labels = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    loadStack(src, id)
      .then((value) => {
        if (live) setStack(value);
      })
      .catch(() => {
        if (live) setStack(null);
      });
    return () => {
      live = false;
    };
  }, [src, id]);

  const layers = split ? stack?.split : stack?.layers;
  const count = layers?.length ?? 0;
  const select = useCallback(
    (index: number | null) => {
      setHover(null);
      setSelected(index);
      resetZoom();
    },
    [resetZoom]
  );

  const showAll = useCallback(() => {
    if (selected === null) return;
    select(null);
    requestAnimationFrame(() =>
      labels.current?.querySelectorAll("button")[selected]?.focus({ preventScroll: true })
    );
  }, [select, selected]);

  useEffect(() => {
    if (selected === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (!["Escape", "ArrowUp", "ArrowDown"].includes(e.key)) return;
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.isContentEditable || target?.matches("input, textarea, select")) return;
      if (document.querySelector('[role="menu"]')) return;
      if (e.key === "Escape") showAll();
      else if (e.key === "ArrowUp") select(Math.min(count - 1, selected + 1));
      else select(Math.max(0, selected - 1));
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, count, select, showAll]);

  if (stack === undefined)
    return (
      <span role="status" className="sr-only">
        Loading layers
      </span>
    );
  if (!stack || !layers)
    return (
      <span role="status" className="text-sm">
        Unable to load SVG layers.
      </span>
    );

  const { w, h } = box;
  const { tx, ty, zoom } = viewport;
  const single = selected !== null;
  const compact = w < 480;
  const hasGroups = stack.split.length > 0;
  const total = stack.split.length || count;
  const gutter = compact ? (hasGroups && !split ? 118 : 94) : 138;
  const available = Math.max(80, h - 92);
  // Reserve the rotated square in both modes. An unmasked background
  // reaches beyond the rounded guide in outline mode.
  const width = Math.max(
    32,
    Math.min(608, w - gutter - 32, available / (0.52 + Math.min(1.36, (count - 1) * 0.28)))
  );
  const gap = Math.min(width * 0.44, (available - width * 0.52) / Math.max(1, count - 1));
  const side = single ? Math.max(32, Math.min(512, w - 48, available)) : width / Math.SQRT2;
  const guideInset = ((width - side * 1.2) * zoom) / 2;
  const cx = (w - (single ? 0 : gutter - 24) * zoom) / 2 + tx;
  const cy = h / 2 - 14 * zoom + ty;
  const offset = (i: number) => ((count - 1) / 2 - i) * gap;
  const stride = Math.max(1, Math.ceil(24 / (gap * zoom)));
  const scale = side / 32;
  const half = 1.9 / (scale * zoom);

  return (
    <div
      className="absolute inset-0 select-none text-neutral-900 dark:text-neutral-100"
      role="group"
      aria-label={`${alt} exploded view`}
    >
      <svg aria-hidden="true" className="block h-full w-full" viewBox={`0 0 ${w} ${h}`}>
        {/* Only the site's own exported artwork is loaded here. All planes
            share one namespaced copy of its definitions and referenced groups. */}
        <defs dangerouslySetInnerHTML={outline ? stack.outlineDefs : stack.defs} />
        {single && !outline && (
          <pattern id={id + "grid"} patternUnits="userSpaceOnUse" width="1" height="1">
            <rect width="1" height="1" className="fill-slate-300 dark:fill-slate-600" />
            <path d="M0 0h.5v.5H0zM.5.5H1V1H.5z" className="fill-white/25 dark:fill-black/15" />
          </pattern>
        )}
        <g transform={`translate(${cx} ${cy}) scale(${zoom})`}>
          {layers.map(({ painted, outline: wireframe, points, first, last }, i) => {
            if (single && selected !== i) return null;
            const active = hover === i;

            return (
              <g
                key={`${first}-${last}`}
                data-svg-layer={first}
                data-svg-layer-end={last !== first ? last : undefined}
                transform={single ? undefined : `translate(0 ${offset(i)}) scale(1 .52) rotate(-45)`}
                className={cn("motion-safe:transition-opacity", !single && "exploded-plane")}
                opacity={hover !== null && !active ? 0.22 : 1}
              >
                <g transform={`scale(${scale}) translate(-16 -16)`}>
                  <path
                    d={plate}
                    vectorEffect="non-scaling-stroke"
                    fill={single && !outline ? `url(#${id}grid)` : undefined}
                    className={cn(
                      "pointer-events-none",
                      !single &&
                        !outline &&
                        (count <= 10
                          ? "fill-slate-500/20 dark:fill-slate-300/18"
                          : "fill-slate-500/8 dark:fill-slate-300/8"),
                      outline && "fill-slate-500/5 dark:fill-slate-300/5",
                      active ? "stroke-blue-500" : "stroke-slate-400/35"
                    )}
                  />
                  <g
                    fill={outline ? "none" : stack.fill}
                    dangerouslySetInnerHTML={outline ? wireframe : painted}
                    className={zoom === 1 ? "cursor-pointer" : "pointer-events-none"}
                    onClick={() => select(single ? null : i)}
                    onPointerEnter={(e) => {
                      if (!single && e.pointerType === "mouse") setHover(i);
                    }}
                    onPointerLeave={() => setHover(null)}
                  />
                  {outline && points.length > 0 && (
                    <path
                      d={points
                        .map(([x, y]) => `M${x - half} ${y - half}h${half * 2}v${half * 2}h${-half * 2}z`)
                        .join("")}
                      className="pointer-events-none fill-white stroke-blue-500 dark:fill-neutral-950 dark:stroke-blue-400"
                      vectorEffect="non-scaling-stroke"
                    />
                  )}
                </g>
              </g>
            );
          })}
        </g>
      </svg>

      {!single && (
        <div ref={labels} className="exploded-labels">
          {layers.map((layer, i) => {
            const active = hover === i;
            const show = active || (i % stride === 0 && (hover === null || Math.abs(hover - i) >= stride));
            return (
              <button
                key={i}
                type="button"
                aria-label={`Isolate ${layer.first === layer.last ? "layer" : "layers"} ${layerNumber(layer)}, ${layer.label}`}
                onClick={() => {
                  select(i);
                  requestAnimationFrame(() => close.current?.focus());
                }}
                onPointerDown={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
                onPointerEnter={(e) => {
                  if (e.pointerType === "mouse") setHover(i);
                }}
                onPointerLeave={() => setHover(null)}
                onFocus={(e) => {
                  if (e.currentTarget.matches(":focus-visible")) setHover(i);
                }}
                onBlur={() => setHover(null)}
                style={{
                  left: cx + (width * zoom) / 2,
                  top: cy + offset(i) * zoom,
                  height: Math.min(36, gap * zoom),
                  width: gutter - 8,
                }}
                className={cn(
                  "absolute flex -translate-y-1/2 cursor-pointer items-center gap-1.5 rounded-sm pl-2 font-mono text-[11px] tabular-nums",
                  active ? "text-blue-600 dark:text-blue-400" : "text-neutral-500 dark:text-neutral-400"
                )}
              >
                <span
                  className={cn("absolute right-full h-px bg-current", !active && "opacity-35")}
                  style={{ width: guideInset }}
                />
                {show && (
                  <>
                    <span>{layerNumber(layer, true)}</span>
                    {layer.label}
                  </>
                )}
              </button>
            );
          })}
        </div>
      )}

      <div
        className={cn(
          "absolute right-4 flex items-center gap-1 rounded-full border border-neutral-200/80 bg-white/85 px-1 py-0.5 font-mono text-[11px] tabular-nums text-neutral-600 backdrop-blur-sm dark:border-neutral-800 dark:bg-neutral-950/85 dark:text-neutral-300",
          w < 340 && single && zoom > 1 ? "bottom-14" : "bottom-4"
        )}
        onPointerDown={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
      >
        {hasGroups && !single && (
          <button
            type="button"
            className="h-6 cursor-pointer rounded-full px-2 hover:bg-neutral-200 dark:hover:bg-neutral-800"
            title={split ? "Reapply shared effects" : "Inspect individual layers before shared effects"}
            onClick={() => {
              select(null);
              setSplit(!split);
            }}
          >
            {split ? "Group effects" : "Split groups"}
          </button>
        )}
        <button
          type="button"
          className={stepClass}
          aria-label="Layer below"
          disabled={selected === 0}
          onClick={() => select(single ? selected - 1 : count - 1)}
        >
          <ChevronDown size={14} />
        </button>
        <span aria-live="polite">
          {single
            ? `${layers[selected].label} · ${layerNumber(layers[selected])}/${total}`
            : `${total} ${total === 1 ? "layer" : "layers"}`}
        </span>
        <button
          type="button"
          className={stepClass}
          aria-label="Layer above"
          disabled={selected === count - 1}
          onClick={() => select(single ? selected + 1 : 0)}
        >
          <ChevronUp size={14} />
        </button>
        {single && (
          <button
            ref={close}
            type="button"
            aria-label="Show all layers"
            title="Show all layers (Esc)"
            className={stepClass}
            onClick={showAll}
          >
            <X size={13} />
          </button>
        )}
      </div>
    </div>
  );
}
