// Illustrator/Figma-style Outline Mode state and SVG wireframe transformer.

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
if (typeof window !== "undefined") {
  try {
    enabled = localStorage.getItem(STORAGE_KEY) === "1";
  } catch {}
}

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function setOutlineMode(next: boolean) {
  if (next === enabled) return;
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
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => enabled,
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

function inheritedAttr(el: Element, name: string): string | null {
  for (let cur: Element | null = el; cur && cur.localName !== "svg"; cur = cur.parentElement) {
    const v = cur.getAttribute(name);
    if (v !== null) return v;
  }
  return null;
}

const SVG_LENGTH_RE = /^\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s*(px|pt|pc|mm|cm|in|em|ex|rem|%)?\s*$/i;

function parsePositiveSvgLength(raw: string | null): string | null {
  if (raw === null) return null;
  const m = SVG_LENGTH_RE.exec(raw);
  if (!m) return null;
  const n = Number(m[1]);
  if (!Number.isFinite(n) || n <= 0) return null;
  return raw.trim();
}

function effectiveStrokeInfo(el: Element): {
  width: string;
  linecap: string | null;
  linejoin: string | null;
  miterlimit: string | null;
} | null {
  if (el.closest("defs, mask, clipPath, [data-outline-masks], [data-outline-clips]")) {
    return null;
  }
  const getAttr = (name: string) => inheritedAttr(el, name);
  const stroke = getAttr("stroke")?.trim().toLowerCase();
  if (!stroke || stroke === "none" || stroke === "transparent") return null;

  let opacity = 1;
  for (let cur: Element | null = el; cur && cur.localName !== "svg"; cur = cur.parentElement) {
    const op = cur.getAttribute("opacity");
    if (op !== null) {
      const n = Number(op);
      if (Number.isFinite(n)) opacity *= n;
    }
  }
  const strokeOp = getAttr("stroke-opacity");
  if (strokeOp !== null) {
    const n = Number(strokeOp);
    if (Number.isFinite(n)) opacity *= n;
  }
  if (opacity <= 0) return null;

  const rawWidth = getAttr("stroke-width") ?? "1";
  const width = parsePositiveSvgLength(rawWidth);
  if (!width) return null;

  return {
    width,
    linecap: getAttr("stroke-linecap"),
    linejoin: getAttr("stroke-linejoin"),
    miterlimit: getAttr("stroke-miterlimit"),
  };
}

function styleGhostStroke(
  ghost: Element,
  info: { width: string; linecap: string | null; linejoin: string | null; miterlimit: string | null }
) {
  ghost.removeAttribute("id");
  for (const attr of STRIP_ATTRS) ghost.removeAttribute(attr);
  ghost.setAttribute("data-outline-stroke", "true");
  ghost.setAttribute("fill", "none");
  ghost.setAttribute("stroke", "currentColor");
  ghost.setAttribute("stroke-opacity", "0.14");
  ghost.setAttribute("stroke-width", info.width);
  if (info.linecap) ghost.setAttribute("stroke-linecap", info.linecap);
  else ghost.removeAttribute("stroke-linecap");
  if (info.linejoin) ghost.setAttribute("stroke-linejoin", info.linejoin);
  else ghost.removeAttribute("stroke-linejoin");
  if (info.miterlimit) ghost.setAttribute("stroke-miterlimit", info.miterlimit);
  else ghost.removeAttribute("stroke-miterlimit");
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

  styleOutlineGeometry(svg);

  // 6. Scope remaining IDs for use by multiple inline instances.
  const idMap = new Map<string, string>();
  for (const el of Array.from(svg.querySelectorAll("[id]"))) {
    const oldId = el.getAttribute("id");
    if (!oldId) continue;
    const newId = `${ID_TOKEN}${oldId}`;
    idMap.set(oldId, newId);
    el.setAttribute("id", newId);
  }

  for (const el of Array.from(svg.querySelectorAll("*"))) {
    for (const hrefAttr of ["href", "xlink:href"]) {
      const val = el.getAttribute(hrefAttr);
      if (val?.startsWith("#")) {
        const mapped = idMap.get(val.slice(1));
        if (mapped) el.setAttribute(hrefAttr, `#${mapped}`);
      }
    }
  }

  svg.setAttribute("width", "100%");
  svg.setAttribute("height", "100%");
  svg.setAttribute("fill", "none");
  svg.setAttribute("aria-hidden", "true");

  return new XMLSerializer().serializeToString(svg);
}

/** Apply wireframe styling without changing the layer order or IDs. */
export function styleOutlineGeometry(svg: Element) {
  // A <use> can stroke an entire group at a different width per instance.
  // Expand only stroked geometry, before the hairline pass overrides widths
  // in the shared definitions. The instance wrapper preserves inheritance.
  const defsById = new Map<string, Element>();
  for (const el of Array.from(svg.querySelectorAll("[id]"))) {
    const id = el.getAttribute("id");
    if (id) defsById.set(id, el);
  }
  for (const use of Array.from(svg.querySelectorAll("use"))) {
    if (use.closest("defs, mask, clipPath")) continue;
    const href = getHref(use);
    const target = href?.startsWith("#") ? defsById.get(href.slice(1)) : undefined;
    if (!target || (!inheritedAttr(use, "stroke") && !target.hasAttribute("stroke"))) continue;
    if (target.localName === "g") {
      // Leave references to composite resources (e.g. the canvas rim) intact.
      if (target.querySelector("use, defs, mask, clipPath")) continue;
    } else if (!SHAPE_TAGS.has(target.localName)) continue;

    const instance = svg.ownerDocument.createElementNS(svg.namespaceURI, "g");
    for (const { name, value } of Array.from(use.attributes)) {
      if (!["href", "xlink:href", "x", "y"].includes(name)) instance.setAttribute(name, value);
    }
    const x = Number(use.getAttribute("x") ?? 0);
    const y = Number(use.getAttribute("y") ?? 0);
    if (Number.isFinite(x) && Number.isFinite(y) && (x || y)) {
      const transform = use.getAttribute("transform") ?? "";
      instance.setAttribute("transform", `${transform} translate(${x} ${y})`.trim());
    }
    const geometry = target.cloneNode(true) as Element;
    geometry.removeAttribute("id");
    for (const child of Array.from(geometry.querySelectorAll("[id]"))) child.removeAttribute("id");
    instance.appendChild(geometry);
    use.replaceWith(instance);
  }

  for (const el of Array.from(svg.querySelectorAll("*"))) {
    if (!el.parentElement || !SHAPE_TAGS.has(el.localName)) continue;
    const info = effectiveStrokeInfo(el);
    if (!info) continue;
    const ghost = el.cloneNode(false) as Element;
    styleGhostStroke(ghost, info);
    el.parentElement.insertBefore(ghost, el);
  }

  for (const el of Array.from(svg.querySelectorAll("*"))) {
    if (el.hasAttribute("data-outline-stroke")) continue;
    for (const attr of STRIP_ATTRS) el.removeAttribute(attr);

    if (SHAPE_TAGS.has(el.localName)) {
      el.setAttribute("fill", "none");
      el.setAttribute("stroke", "currentColor");
      el.setAttribute("style", "stroke-width:var(--ol-sw,1px)");
      el.setAttribute("vector-effect", "non-scaling-stroke");
      el.setAttribute("stroke-linejoin", "round");
      el.setAttribute("stroke-linecap", "round");
    } else if (el.localName === "use" || el.localName === "g") {
      el.removeAttribute("fill");
      el.removeAttribute("stroke");
    }
  }
}

// Both inspection views use the exact SVG offered by Copy and Download.
const sources = new Map<string, Promise<string>>();
const outlines = new WeakMap<Promise<string>, Promise<string>>();

export function fetchArtworkSvg(src: string): Promise<string> {
  const rev = assetRevisions[src];
  const url = rev ? `${src}?v=${rev}` : src;
  let pending = sources.get(url);
  if (!pending) {
    pending = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.text();
      })
      .catch((err) => {
        sources.delete(url);
        throw err;
      });
    sources.set(url, pending);
  }
  return pending;
}

export function fetchOutlineSvgTemplate(src: string): Promise<string> {
  const source = fetchArtworkSvg(src);
  let template = outlines.get(source);
  if (!template) {
    template = source.then(toOutlineSvgTemplate);
    outlines.set(source, template);
  }
  return template;
}

export function instantiateOutlineSvg(template: string, instancePrefix: string): string {
  return template.replaceAll(ID_TOKEN, instancePrefix);
}

type Mat2D = readonly [number, number, number, number, number, number];
const IDENTITY: Mat2D = [1, 0, 0, 1, 0, 0];

function mulMat(a: Mat2D, b: Mat2D): Mat2D {
  return [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
  ];
}

function applyMat(m: Mat2D, x: number, y: number): [number, number] {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

export function parseSvgTransform(raw: string | null): Mat2D {
  if (!raw) return IDENTITY;
  let m: Mat2D = IDENTITY;
  const fnRe = /(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/g;
  for (const match of raw.matchAll(fnRe)) {
    const kind = match[1];
    const args = (match[2].match(/[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g) ?? []).map(Number);
    if (args.some((n) => !Number.isFinite(n))) continue;
    let t: Mat2D = IDENTITY;
    if (kind === "matrix" && args.length >= 6) {
      t = [args[0], args[1], args[2], args[3], args[4], args[5]];
    } else if (kind === "translate" && args.length >= 1) {
      t = [1, 0, 0, 1, args[0], args[1] ?? 0];
    } else if (kind === "scale" && args.length >= 1) {
      t = [args[0], 0, 0, args[1] ?? args[0], 0, 0];
    } else if (kind === "rotate" && args.length >= 1) {
      const rad = (args[0] * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const cx = args[1] ?? 0;
      const cy = args[2] ?? 0;
      t = [cos, sin, -sin, cos, cx - cos * cx + sin * cy, cy - sin * cx - cos * cy];
    } else if (kind === "skewX" && args.length >= 1) {
      t = [1, 0, Math.tan((args[0] * Math.PI) / 180), 1, 0, 0];
    } else if (kind === "skewY" && args.length >= 1) {
      t = [1, Math.tan((args[0] * Math.PI) / 180), 0, 1, 0, 0];
    }
    m = mulMat(m, t);
  }
  return m;
}

/** Extract on-curve anchor vertices from an SVG `<path d="...">` string. */
export function parsePathAnchors(d: string): [number, number][] {
  const pts: [number, number][] = [];
  const len = d.length;
  let i = 0;

  const skipWs = () => {
    while (i < len && (d[i] === " " || d[i] === "\t" || d[i] === "\n" || d[i] === "\r" || d[i] === ",")) {
      i++;
    }
  };

  const readNum = (): number | null => {
    skipWs();
    if (i >= len) return null;
    const m = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(d.slice(i));
    if (!m) return null;
    i += m[0].length;
    const v = Number(m[0]);
    return Number.isFinite(v) ? v : null;
  };

  const readFlag = (): number | null => {
    skipWs();
    if (i >= len || (d[i] !== "0" && d[i] !== "1")) return null;
    return Number(d[i++]);
  };

  let cmd = "";
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;

  while (i < len) {
    skipWs();
    if (i >= len) break;
    const ch = d[i];
    if (/[A-Za-z]/.test(ch)) {
      cmd = ch;
      i++;
    } else if (!cmd) {
      break;
    }

    const start = i;
    const rel = cmd === cmd.toLowerCase();
    const upper = cmd.toUpperCase();

    if (upper === "Z") {
      cx = sx;
      cy = sy;
      cmd = "";
      continue;
    }

    if (upper === "M") {
      const x = readNum();
      const y = readNum();
      if (x === null || y === null) break;
      cx = rel ? cx + x : x;
      cy = rel ? cy + y : y;
      sx = cx;
      sy = cy;
      pts.push([cx, cy]);
      cmd = rel ? "l" : "L";
    } else if (upper === "L" || upper === "T") {
      const x = readNum();
      const y = readNum();
      if (x === null || y === null) break;
      cx = rel ? cx + x : x;
      cy = rel ? cy + y : y;
      pts.push([cx, cy]);
    } else if (upper === "H") {
      const x = readNum();
      if (x === null) break;
      cx = rel ? cx + x : x;
      pts.push([cx, cy]);
    } else if (upper === "V") {
      const y = readNum();
      if (y === null) break;
      cy = rel ? cy + y : y;
      pts.push([cx, cy]);
    } else if (upper === "C") {
      const x1 = readNum();
      const y1 = readNum();
      const x2 = readNum();
      const y2 = readNum();
      const x = readNum();
      const y = readNum();
      if (x1 === null || y1 === null || x2 === null || y2 === null || x === null || y === null) break;
      cx = rel ? cx + x : x;
      cy = rel ? cy + y : y;
      pts.push([cx, cy]);
    } else if (upper === "S" || upper === "Q") {
      const x1 = readNum();
      const y1 = readNum();
      const x = readNum();
      const y = readNum();
      if (x1 === null || y1 === null || x === null || y === null) break;
      cx = rel ? cx + x : x;
      cy = rel ? cy + y : y;
      pts.push([cx, cy]);
    } else if (upper === "A") {
      const rx = readNum();
      const ry = readNum();
      const rot = readNum();
      const la = readFlag();
      const sw = readFlag();
      const x = readNum();
      const y = readNum();
      if (rx === null || ry === null || rot === null || la === null || sw === null || x === null || y === null) {
        break;
      }
      cx = rel ? cx + x : x;
      cy = rel ? cy + y : y;
      pts.push([cx, cy]);
    } else {
      break;
    }

    if (i === start) break;
  }

  return pts;
}

function shapeLocalAnchors(el: Element): [number, number][] {
  const tag = el.localName;
  if (tag === "path") {
    return parsePathAnchors(el.getAttribute("d") ?? "");
  }
  if (tag === "rect") {
    const x = Number(el.getAttribute("x") ?? "0");
    const y = Number(el.getAttribute("y") ?? "0");
    const w = Number(el.getAttribute("width") ?? "0");
    const h = Number(el.getAttribute("height") ?? "0");
    if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return [];
    const rxAttr = el.getAttribute("rx");
    const ryAttr = el.getAttribute("ry");
    let rx = rxAttr !== null ? Number(rxAttr) : ryAttr !== null ? Number(ryAttr) : 0;
    let ry = ryAttr !== null ? Number(ryAttr) : rxAttr !== null ? Number(rxAttr) : 0;
    rx = Math.min(Math.max(0, Number.isFinite(rx) ? rx : 0), w / 2);
    ry = Math.min(Math.max(0, Number.isFinite(ry) ? ry : 0), h / 2);
    if (rx === 0 && ry === 0) {
      return [
        [x, y],
        [x + w, y],
        [x + w, y + h],
        [x, y + h],
      ];
    }
    return [
      [x + rx, y],
      [x + w - rx, y],
      [x + w, y + ry],
      [x + w, y + h - ry],
      [x + w - rx, y + h],
      [x + rx, y + h],
      [x, y + h - ry],
      [x, y + ry],
    ];
  }
  if (tag === "circle") {
    const cx = Number(el.getAttribute("cx") ?? "0");
    const cy = Number(el.getAttribute("cy") ?? "0");
    const r = Number(el.getAttribute("r") ?? "0");
    if (!Number.isFinite(r) || r <= 0) return [];
    return [
      [cx, cy - r],
      [cx + r, cy],
      [cx, cy + r],
      [cx - r, cy],
    ];
  }
  if (tag === "ellipse") {
    const cx = Number(el.getAttribute("cx") ?? "0");
    const cy = Number(el.getAttribute("cy") ?? "0");
    const rx = Number(el.getAttribute("rx") ?? "0");
    const ry = Number(el.getAttribute("ry") ?? "0");
    if (!Number.isFinite(rx) || !Number.isFinite(ry) || rx <= 0 || ry <= 0) return [];
    return [
      [cx, cy - ry],
      [cx + rx, cy],
      [cx, cy + ry],
      [cx - rx, cy],
    ];
  }
  if (tag === "line") {
    const x1 = Number(el.getAttribute("x1") ?? "0");
    const y1 = Number(el.getAttribute("y1") ?? "0");
    const x2 = Number(el.getAttribute("x2") ?? "0");
    const y2 = Number(el.getAttribute("y2") ?? "0");
    return [
      [x1, y1],
      [x2, y2],
    ];
  }
  if (tag === "polygon" || tag === "polyline") {
    const nums = ((el.getAttribute("points") ?? "").match(/[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g) ?? []).map(
      Number
    );
    const out: [number, number][] = [];
    for (let j = 0; j + 1 < nums.length; j += 2) {
      out.push([nums[j], nums[j + 1]]);
    }
    return out;
  }
  return [];
}

export interface OutlineAnchorData {
  viewBox: readonly [number, number, number, number];
  points: readonly [number, number][];
}

/**
 * Extract all unique on-curve anchor vertices from an Outline Mode SVG template
 * in root viewBox coordinates, resolving nested transforms and `<use>` clones.
 */
export function extractOutlineAnchors(templateSvg: string | Element, layer?: Element): OutlineAnchorData {
  const svg = typeof templateSvg === "string"
    ? new DOMParser().parseFromString(templateSvg, "image/svg+xml").documentElement
    : templateSvg;
  if (!svg || svg.localName !== "svg") {
    return { viewBox: [0, 0, 32, 32], points: [] };
  }

  const vbParts = (svg.getAttribute("viewBox") ?? "0 0 32 32").trim().split(/[\s,]+/).map(Number);
  const viewBox: readonly [number, number, number, number] =
    vbParts.length === 4 && vbParts.every(Number.isFinite) && vbParts[2] > 0 && vbParts[3] > 0
      ? [vbParts[0], vbParts[1], vbParts[2], vbParts[3]]
      : [0, 0, 32, 32];

  const byId = new Map<string, Element>();
  for (const el of Array.from(svg.querySelectorAll("[id]"))) {
    const id = el.getAttribute("id");
    if (id) byId.set(id, el);
  }

  const rawPoints: [number, number][] = [];
  const visit = (el: Element, parentMat: Mat2D, activeUseIds: Set<string>) => {
    const tag = el.localName;
    if (tag === "defs" || el.hasAttribute("data-outline-stroke")) return;

    const mat = mulMat(parentMat, parseSvgTransform(el.getAttribute("transform")));

    if (tag === "use") {
      const href = getHref(el);
      if (!href?.startsWith("#")) return;
      const refId = href.slice(1);
      if (activeUseIds.has(refId)) return;
      const target = byId.get(refId);
      if (!target) return;
      const ux = Number(el.getAttribute("x") ?? "0");
      const uy = Number(el.getAttribute("y") ?? "0");
      const useMat =
        Number.isFinite(ux) && Number.isFinite(uy) && (ux !== 0 || uy !== 0)
          ? mulMat(mat, [1, 0, 0, 1, ux, uy])
          : mat;
      activeUseIds.add(refId);
      visit(target, useMat, activeUseIds);
      activeUseIds.delete(refId);
      return;
    }

    if (SHAPE_TAGS.has(tag)) {
      for (const [lx, ly] of shapeLocalAnchors(el)) {
        const [gx, gy] = applyMat(mat, lx, ly);
        if (Number.isFinite(gx) && Number.isFinite(gy)) {
          rawPoints.push([gx, gy]);
        }
      }
      return;
    }

    for (const child of Array.from(el.children)) {
      visit(child, mat, activeUseIds);
    }
  };

  for (const child of Array.from((layer ?? svg).children)) {
    visit(child, IDENTITY, new Set());
  }

  // Deduplicate coincident anchors (e.g. closing vertex meeting subpath start)
  // using a grid tolerance of ~0.002 of the viewBox width (~0.03 px at 512 px).
  const step = Math.max(viewBox[2], viewBox[3]) / 16000;
  const seen = new Set<string>();
  const points: [number, number][] = [];
  for (const pt of rawPoints) {
    const key = `${Math.round(pt[0] / step)},${Math.round(pt[1] / step)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    points.push(pt);
  }

  return { viewBox, points };
}
