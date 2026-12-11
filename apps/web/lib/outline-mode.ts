// Local-dev-only Illustrator-style Outline Mode state and SVG wireframe
// transformer. Gated on import.meta.env.DEV so production builds tree-shake it.

import { useCallback, useSyncExternalStore } from "react";
import { assetRevisions } from "@/lib/dev-data";

const STORAGE_KEY = "outline-mode";
const ID_TOKEN = "__OL__";
const SHAPE_TAGS = new Set([
  "path",
  "circle",
  "ellipse",
  "rect",
  "polygon",
  "polyline",
  "line",
]);
const STRIP_TAGS = new Set([
  "filter",
  "linearGradient",
  "radialGradient",
  "title",
  "desc",
]);
const STRIP_ATTRS = [
  "filter",
  "mask",
  "clip-path",
  "style",
  "opacity",
  "fill-opacity",
  "stroke-opacity",
  "stroke-dasharray",
  "stroke-dashoffset",
  "stroke-width",
  "mix-blend-mode",
];

let enabled = false;
if (import.meta.env.DEV && typeof window !== "undefined") {
  try {
    enabled = localStorage.getItem(STORAGE_KEY) === "1";
  } catch {}
}

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function setOutlineMode(next: boolean) {
  if (!import.meta.env.DEV || next === enabled) return;
  enabled = next;
  try {
    if (next) localStorage.setItem(STORAGE_KEY, "1");
    else localStorage.removeItem(STORAGE_KEY);
  } catch {}
  emit();
}

export function toggleOutlineMode() {
  setOutlineMode(!enabled);
}

export function useOutlineMode() {
  const outline = useSyncExternalStore(
    (cb) => {
      if (!import.meta.env.DEV) return () => {};
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => (import.meta.env.DEV ? enabled : false),
    () => false
  );
  const toggle = useCallback(() => toggleOutlineMode(), []);
  return { outline, setOutline: setOutlineMode, toggle } as const;
}

function getHref(el: Element): string | null {
  return el.getAttribute("href") ?? el.getAttribute("xlink:href");
}

function isFadeRect(el: Element): boolean {
  if (el.localName !== "rect") return false;
  const fill = el.getAttribute("fill") ?? "";
  return fill.trim().startsWith("url(#");
}

function ancestorScale(el: Element): number {
  let scale = 1;
  for (let cur: Element | null = el; cur && cur.localName !== "svg"; cur = cur.parentElement) {
    const tf = cur.getAttribute("transform");
    if (!tf) continue;
    const m = /^\s*scale\(\s*([+-]?(?:\d+\.?\d*|\.\d+))\s*\)\s*$/.exec(tf);
    if (!m) return NaN;
    scale *= Number(m[1]);
  }
  return scale;
}

/** Match full-canvas square bounds (e.g. `M0 0h32v32H0z`, `<rect width="32" height="32"/>`, or scaled `448×448` plates). */
function isFullCanvasSquare(el: Element, vw: number, vh: number): boolean {
  if (el.hasAttribute("id")) return false;
  const s = ancestorScale(el);
  if (!Number.isFinite(s) || s <= 0) return false;
  const approx = (a: number, b: number) => Math.abs(a - b) <= 0.05;

  if (el.localName === "rect") {
    const x = Number(el.getAttribute("x") ?? "0");
    const y = Number(el.getAttribute("y") ?? "0");
    const w = Number(el.getAttribute("width") ?? "0");
    const h = Number(el.getAttribute("height") ?? "0");
    const rx = Number(el.getAttribute("rx") ?? "0");
    const ry = Number(el.getAttribute("ry") ?? "0");
    return rx === 0 && ry === 0 && approx(x, 0) && approx(y, 0) && approx(w * s, vw) && approx(h * s, vh);
  }

  if (el.localName === "path") {
    const d = (el.getAttribute("d") ?? "").trim();
    const m =
      /^[Mm]\s*0[\s,]+0\s*[Hh]\s*([\d.]+)\s*[Vv]\s*([\d.]+)\s*(?:[Hh]\s*(?:0|-[\d.]+))(?:\s*[Vv]\s*(?:0|-[\d.]+))?\s*[Zz]?$/.exec(
        d
      );
    if (!m) return false;
    return approx(Number(m[1]) * s, vw) && approx(Number(m[2]) * s, vh);
  }

  return false;
}

/**
 * Transform an icon SVG into an Adobe Illustrator Outline Mode wireframe:
 * - Removes fills, gradients, filters, blurs, shadows, masks, and clip-paths.
 * - Drops filter-only shadow `<use>` clones and redundant stacked rim `<use>`s.
 * - Promotes `<mask>` and `<clipPath>` vector shapes into visible outlines.
 * - Renders every vector primitive with a uniform non-scaling hairline stroke.
 * - Prefixes remaining IDs with a placeholder token so each mounted instance
 *   can scope its IDs in O(1) without DOM collisions.
 */
export function toOutlineSvgTemplate(rawSvg: string): string {
  const doc = new DOMParser().parseFromString(rawSvg, "image/svg+xml");
  const svg = doc.documentElement;
  if (!svg || svg.localName !== "svg") return "";

  const promoted: Element[] = [];
  const promotedIds = new Set<string>();
  const refShapesById = new Map<string, { kind: "mask" | "clip"; shapes: Element[] }>();

  // 1. Collect vector contours from <mask> and <clipPath> (like Illustrator
  //    showing clipping masks as wireframe paths instead of clipping).
  //    Both live in the referencing element's user space, so keep them keyed
  //    by id and insert them right inside the referencing node.
  for (const container of Array.from(svg.querySelectorAll("mask, clipPath"))) {
    const isMask = container.localName === "mask";
    const shapes: Element[] = [];
    for (const el of Array.from(container.querySelectorAll("*"))) {
      if (!SHAPE_TAGS.has(el.localName)) continue;
      if (isMask && isFadeRect(el)) continue;
      const id = el.getAttribute("id");
      if (id) promotedIds.add(id);
      const clone = el.cloneNode(true) as Element;
      clone.removeAttribute("id");
      shapes.push(clone);
    }
    const cid = container.getAttribute("id");
    if (cid && shapes.length > 0) {
      refShapesById.set(cid, { kind: isMask ? "mask" : "clip", shapes });
    } else if (shapes.length > 0) {
      promoted.push(...shapes);
    }
    container.remove();
  }

  for (const attrName of ["clip-path", "mask"] as const) {
    for (const target of Array.from(svg.querySelectorAll(`[${attrName}]`))) {
      const m = /url\(\s*['"]?#([^)'"\s]+)['"]?\s*\)/.exec(target.getAttribute(attrName) ?? "");
      const entry = m ? refShapesById.get(m[1]) : undefined;
      if (!entry) continue;
      const g = doc.createElementNS("http://www.w3.org/2000/svg", "g");
      g.setAttribute(
        entry.kind === "mask" ? "data-outline-masks" : "data-outline-clips",
        "true"
      );
      for (const shape of entry.shapes) g.appendChild(shape.cloneNode(true));
      target.appendChild(g);
    }
  }

  // 2. Drop pure filter-only shadow <use> clones and <use>s pointing to mask
  //    shapes already promoted above (e.g. stacked canvas specular rim rings).
  const droppedGroupIds = new Set<string>();
  for (const use of Array.from(svg.querySelectorAll("use"))) {
    const href = getHref(use);
    const refId = href?.startsWith("#") ? href.slice(1) : null;
    const isShadowClone = use.hasAttribute("filter") && !use.hasAttribute("transform");
    const isPromotedMaskUse = refId !== null && promotedIds.has(refId);
    if (isShadowClone || isPromotedMaskUse) {
      const parent = use.parentElement;
      use.remove();
      if (parent && parent.localName === "g" && parent.children.length === 0) {
        const pid = parent.getAttribute("id");
        if (pid) droppedGroupIds.add(pid);
        parent.remove();
      }
    }
  }
  if (droppedGroupIds.size > 0) {
    for (const use of Array.from(svg.querySelectorAll("use"))) {
      const href = getHref(use);
      if (href?.startsWith("#") && droppedGroupIds.has(href.slice(1))) {
        use.remove();
      }
    }
  }

  // 3. Remove paint servers, filters, metadata, and outermost full-canvas square bounds.
  const vb = (svg.getAttribute("viewBox") ?? "0 0 32 32").trim().split(/[\s,]+/).map(Number);
  const vw = vb.length === 4 && Number.isFinite(vb[2]) ? vb[2] : 32;
  const vh = vb.length === 4 && Number.isFinite(vb[3]) ? vb[3] : 32;
  for (const el of Array.from(svg.querySelectorAll("*"))) {
    if (STRIP_TAGS.has(el.localName) || isFullCanvasSquare(el, vw, vh)) el.remove();
  }

  // 4. Append promoted mask/clip contours so they render alongside artwork.
  if (promoted.length > 0) {
    const g = doc.createElementNS("http://www.w3.org/2000/svg", "g");
    g.setAttribute("data-outline-masks", "true");
    for (const clone of promoted) g.appendChild(clone);
    svg.appendChild(g);
  }

  // 5. Prune empty <defs> and empty non-referenced <g> containers.
  for (let pass = 0; pass < 3; pass++) {
    for (const el of Array.from(svg.querySelectorAll("defs, g"))) {
      if (el.children.length === 0 && !el.hasAttribute("id")) el.remove();
    }
  }

  // 6. Normalize every element to wireframe styling and scope remaining IDs.
  const idMap = new Map<string, string>();
  for (const el of Array.from(svg.querySelectorAll("[id]"))) {
    const oldId = el.getAttribute("id");
    if (!oldId) continue;
    const newId = `${ID_TOKEN}${oldId}`;
    idMap.set(oldId, newId);
    el.setAttribute("id", newId);
  }

  for (const el of Array.from(svg.querySelectorAll("*"))) {
    for (const attr of STRIP_ATTRS) el.removeAttribute(attr);

    for (const hrefAttr of ["href", "xlink:href"]) {
      const val = el.getAttribute(hrefAttr);
      if (val?.startsWith("#")) {
        const mapped = idMap.get(val.slice(1));
        if (mapped) el.setAttribute(hrefAttr, `#${mapped}`);
      }
    }

    if (SHAPE_TAGS.has(el.localName)) {
      el.setAttribute("fill", "none");
      el.setAttribute("stroke", "currentColor");
      el.setAttribute("vector-effect", "non-scaling-stroke");
      el.setAttribute("stroke-linejoin", "round");
      el.setAttribute("stroke-linecap", "round");
    } else if (el.localName === "use" || el.localName === "g") {
      el.removeAttribute("fill");
      el.removeAttribute("stroke");
    }
  }

  svg.setAttribute("width", "100%");
  svg.setAttribute("height", "100%");
  svg.setAttribute("fill", "none");
  svg.setAttribute("aria-hidden", "true");

  return new XMLSerializer().serializeToString(svg);
}

const cache = new Map<string, Promise<string>>();

export function fetchOutlineSvgTemplate(src: string): Promise<string> {
  const rev = assetRevisions[src];
  const url = rev ? `${src}?v=${rev}` : src;
  let pending = cache.get(url);
  if (!pending) {
    pending = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.text();
      })
      .then((text) => toOutlineSvgTemplate(text))
      .catch((err) => {
        cache.delete(url);
        throw err;
      });
    cache.set(url, pending);
  }
  return pending;
}

export function instantiateOutlineSvg(template: string, instancePrefix: string): string {
  return template.replaceAll(ID_TOKEN, instancePrefix);
}
