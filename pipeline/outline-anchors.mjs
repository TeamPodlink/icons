// Compute on-curve anchor point counts matching apps/web/lib/outline-mode.ts
// (toOutlineSvgTemplate + extractOutlineAnchors) in Node via @xmldom/xmldom.
// Used by pipeline/build-data.mjs to emit dev-only apps/web/lib/anchors.gen.json.

import { DOMParser } from "@xmldom/xmldom";

const SHAPE_TAGS = new Set(["path", "circle", "ellipse", "rect", "polygon", "polyline", "line"]);
const IDENTITY = [1, 0, 0, 1, 0, 0];

function elementChildren(node) {
  const out = [];
  for (let c = node.firstChild; c; c = c.nextSibling) {
    if (c.nodeType === 1) out.push(c);
  }
  return out;
}

function walkElements(root, fn) {
  for (const child of elementChildren(root)) {
    fn(child);
    walkElements(child, fn);
  }
}

function getHref(el) {
  return el.getAttribute("href") || el.getAttribute("xlink:href") || null;
}

function isFadeRect(el) {
  if (el.localName !== "rect") return false;
  return (el.getAttribute("fill") || "").trim().startsWith("url(#");
}

function ancestorScale(el) {
  let scale = 1;
  for (let cur = el; cur && cur.nodeType === 1 && cur.localName !== "svg"; cur = cur.parentNode) {
    const tf = cur.getAttribute("transform");
    if (!tf) continue;
    const m = /^\s*scale\(\s*([+-]?(?:\d+\.?\d*|\.\d+))\s*\)\s*$/.exec(tf);
    if (!m) return NaN;
    scale *= Number(m[1]);
  }
  return scale;
}

function isFullCanvasSquare(el, vw, vh) {
  if (el.getAttribute("id")) return false;
  const s = ancestorScale(el);
  if (!Number.isFinite(s) || s <= 0) return false;
  const approx = (a, b) => Math.abs(a - b) <= 0.05;

  if (el.localName === "rect") {
    const x = Number(el.getAttribute("x") || "0");
    const y = Number(el.getAttribute("y") || "0");
    const w = Number(el.getAttribute("width") || "0");
    const h = Number(el.getAttribute("height") || "0");
    const rx = Number(el.getAttribute("rx") || "0");
    const ry = Number(el.getAttribute("ry") || "0");
    return rx === 0 && ry === 0 && approx(x, 0) && approx(y, 0) && approx(w * s, vw) && approx(h * s, vh);
  }

  if (el.localName === "path") {
    const d = (el.getAttribute("d") || "").trim();
    const m =
      /^[Mm]\s*0[\s,]+0\s*[Hh]\s*([\d.]+)\s*[Vv]\s*([\d.]+)\s*(?:[Hh]\s*(?:0|-[\d.]+))(?:\s*[Vv]\s*(?:0|-[\d.]+))?\s*[Zz]?$/.exec(
        d
      );
    if (!m) return false;
    return approx(Number(m[1]) * s, vw) && approx(Number(m[2]) * s, vh);
  }

  return false;
}

function mulMat(a, b) {
  return [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
  ];
}

function applyMat(m, x, y) {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

function parseSvgTransform(raw) {
  if (!raw) return IDENTITY;
  let m = IDENTITY;
  const fnRe = /(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/g;
  for (const match of raw.matchAll(fnRe)) {
    const kind = match[1];
    const args = (match[2].match(/[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g) ?? []).map(Number);
    if (args.some((n) => !Number.isFinite(n))) continue;
    let t = IDENTITY;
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

function parsePathAnchors(d) {
  const pts = [];
  const len = d.length;
  let i = 0;

  const skipWs = () => {
    while (i < len && (d[i] === " " || d[i] === "\t" || d[i] === "\n" || d[i] === "\r" || d[i] === ",")) i++;
  };
  const readNum = () => {
    skipWs();
    if (i >= len) return null;
    const m = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(d.slice(i));
    if (!m) return null;
    i += m[0].length;
    const v = Number(m[0]);
    return Number.isFinite(v) ? v : null;
  };
  const readFlag = () => {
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
      if (rx === null || ry === null || rot === null || la === null || sw === null || x === null || y === null) break;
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

function shapeLocalAnchors(el) {
  const tag = el.localName;
  if (tag === "path") return parsePathAnchors(el.getAttribute("d") || "");
  if (tag === "rect") {
    const x = Number(el.getAttribute("x") || "0");
    const y = Number(el.getAttribute("y") || "0");
    const w = Number(el.getAttribute("width") || "0");
    const h = Number(el.getAttribute("height") || "0");
    if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return [];
    const rxAttr = el.hasAttribute("rx") ? el.getAttribute("rx") : null;
    const ryAttr = el.hasAttribute("ry") ? el.getAttribute("ry") : null;
    let rx = rxAttr !== null ? Number(rxAttr) : ryAttr !== null ? Number(ryAttr) : 0;
    let ry = ryAttr !== null ? Number(ryAttr) : rxAttr !== null ? Number(rxAttr) : 0;
    rx = Math.min(Math.max(0, Number.isFinite(rx) ? rx : 0), w / 2);
    ry = Math.min(Math.max(0, Number.isFinite(ry) ? ry : 0), h / 2);
    if (rx === 0 && ry === 0) {
      return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
    }
    return [
      [x + rx, y], [x + w - rx, y], [x + w, y + ry], [x + w, y + h - ry],
      [x + w - rx, y + h], [x + rx, y + h], [x, y + h - ry], [x, y + ry],
    ];
  }
  if (tag === "circle") {
    const cx = Number(el.getAttribute("cx") || "0");
    const cy = Number(el.getAttribute("cy") || "0");
    const r = Number(el.getAttribute("r") || "0");
    if (!Number.isFinite(r) || r <= 0) return [];
    return [[cx, cy - r], [cx + r, cy], [cx, cy + r], [cx - r, cy]];
  }
  if (tag === "ellipse") {
    const cx = Number(el.getAttribute("cx") || "0");
    const cy = Number(el.getAttribute("cy") || "0");
    const rx = Number(el.getAttribute("rx") || "0");
    const ry = Number(el.getAttribute("ry") || "0");
    if (!Number.isFinite(rx) || !Number.isFinite(ry) || rx <= 0 || ry <= 0) return [];
    return [[cx, cy - ry], [cx + rx, cy], [cx, cy + ry], [cx - rx, cy]];
  }
  if (tag === "line") {
    return [
      [Number(el.getAttribute("x1") || "0"), Number(el.getAttribute("y1") || "0")],
      [Number(el.getAttribute("x2") || "0"), Number(el.getAttribute("y2") || "0")],
    ];
  }
  if (tag === "polygon" || tag === "polyline") {
    const nums = ((el.getAttribute("points") || "").match(/[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g) ?? []).map(Number);
    const out = [];
    for (let j = 0; j + 1 < nums.length; j += 2) out.push([nums[j], nums[j + 1]]);
    return out;
  }
  return [];
}

/** Count unique on-curve anchor vertices in an exported icon SVG, matching Outline Mode. */
export function countOutlineAnchors(rawSvg) {
  const doc = new DOMParser().parseFromString(rawSvg, "image/svg+xml");
  const svg = doc.documentElement;
  if (!svg || svg.localName !== "svg") return null;

  const promoted = [];
  const promotedIds = new Set();
  const refShapesById = new Map();

  const containers = [];
  walkElements(svg, (el) => {
    if (el.localName === "mask" || el.localName === "clipPath") containers.push(el);
  });
  for (const container of containers) {
    const isMask = container.localName === "mask";
    const shapes = [];
    walkElements(container, (el) => {
      if (!SHAPE_TAGS.has(el.localName)) return;
      if (isMask && isFadeRect(el)) return;
      const id = el.getAttribute("id");
      if (id) promotedIds.add(id);
      const clone = el.cloneNode(true);
      clone.removeAttribute("id");
      shapes.push(clone);
    });
    const cid = container.getAttribute("id");
    if (cid && shapes.length > 0) refShapesById.set(cid, shapes);
    else if (shapes.length > 0) promoted.push(...shapes);
    container.parentNode?.removeChild(container);
  }

  for (const attrName of ["clip-path", "mask"]) {
    const targets = [];
    walkElements(svg, (el) => {
      if (el.getAttribute(attrName)) targets.push(el);
    });
    for (const target of targets) {
      const m = /url\(\s*['"]?#([^)'"\s]+)['"]?\s*\)/.exec(target.getAttribute(attrName) || "");
      const shapes = m ? refShapesById.get(m[1]) : undefined;
      if (!shapes) continue;
      const g = doc.createElementNS("http://www.w3.org/2000/svg", "g");
      for (const shape of shapes) g.appendChild(shape.cloneNode(true));
      target.appendChild(g);
    }
  }

  // Drop pure filter-only shadow <use> clones and promoted-mask <use> clones.
  const droppedGroupIds = new Set();
  const uses = [];
  walkElements(svg, (el) => {
    if (el.localName === "use") uses.push(el);
  });
  for (const use of uses) {
    const href = getHref(use);
    const refId = href?.startsWith("#") ? href.slice(1) : null;
    const isShadowClone = Boolean(use.getAttribute("filter")) && !use.getAttribute("transform");
    const isPromotedMaskUse = refId !== null && promotedIds.has(refId);
    if (isShadowClone || isPromotedMaskUse) {
      const parent = use.parentNode;
      parent?.removeChild(use);
      if (parent && parent.nodeType === 1 && parent.localName === "g" && elementChildren(parent).length === 0) {
        const pid = parent.getAttribute("id");
        if (pid) droppedGroupIds.add(pid);
        parent.parentNode?.removeChild(parent);
      }
    }
  }
  if (droppedGroupIds.size > 0) {
    const moreUses = [];
    walkElements(svg, (el) => {
      if (el.localName === "use") moreUses.push(el);
    });
    for (const use of moreUses) {
      const href = getHref(use);
      if (href?.startsWith("#") && droppedGroupIds.has(href.slice(1))) {
        use.parentNode?.removeChild(use);
      }
    }
  }

  const vbParts = (svg.getAttribute("viewBox") || "0 0 32 32").trim().split(/[\s,]+/).map(Number);
  const viewBox =
    vbParts.length === 4 && vbParts.every(Number.isFinite) && vbParts[2] > 0 && vbParts[3] > 0
      ? vbParts
      : [0, 0, 32, 32];

  const toDrop = [];
  walkElements(svg, (el) => {
    if (isFullCanvasSquare(el, viewBox[2], viewBox[3])) toDrop.push(el);
  });
  for (const el of toDrop) el.parentNode?.removeChild(el);

  if (promoted.length > 0) {
    const g = doc.createElementNS("http://www.w3.org/2000/svg", "g");
    for (const clone of promoted) g.appendChild(clone);
    svg.appendChild(g);
  }

  const byId = new Map();
  walkElements(svg, (el) => {
    const id = el.getAttribute("id");
    if (id) byId.set(id, el);
  });

  const rawPoints = [];
  const visit = (el, parentMat, activeUseIds) => {
    const tag = el.localName;
    if (tag === "defs") return;
    const mat = mulMat(parentMat, parseSvgTransform(el.getAttribute("transform")));

    if (tag === "use") {
      const href = getHref(el);
      if (!href?.startsWith("#")) return;
      const refId = href.slice(1);
      if (activeUseIds.has(refId)) return;
      const target = byId.get(refId);
      if (!target) return;
      const ux = Number(el.getAttribute("x") || "0");
      const uy = Number(el.getAttribute("y") || "0");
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
        if (Number.isFinite(gx) && Number.isFinite(gy)) rawPoints.push([gx, gy]);
      }
      return;
    }

    for (const child of elementChildren(el)) visit(child, mat, activeUseIds);
  };

  for (const child of elementChildren(svg)) visit(child, IDENTITY, new Set());

  const step = Math.max(viewBox[2], viewBox[3]) / 16000;
  const seen = new Set();
  for (const pt of rawPoints) {
    seen.add(`${Math.round(pt[0] / step)},${Math.round(pt[1] / step)}`);
  }
  return seen.size;
}
