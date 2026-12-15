const PAINT = new Set(["path", "rect", "circle", "ellipse", "line", "polygon", "polyline", "use"]);

function layerName(shape: Element, parents: Element[]) {
  const nodes = [shape, ...parents.slice().reverse()];
  const attr = (key: string) => nodes.find((node) => node.hasAttribute(key))?.getAttribute(key);
  if (shape.localName === "use") {
    if (shape.hasAttribute("filter")) return "Shadow";
    const ref = shape.getAttribute("href") ?? shape.getAttribute("xlink:href");
    return ref?.endsWith("_r") ? "Rim" : "Use";
  }
  if (attr("fill") === "none" && attr("stroke")) return "Stroke";
  if (attr("fill")?.startsWith("url(")) return "Gradient";
  return shape.localName[0].toUpperCase() + shape.localName.slice(1);
}

// Clips constrain geometry, even on separate planes. These effects instead
// operate on the composited color or alpha of a group.
const effects = ["filter", "mask", "opacity"] as const;

function sharedEffects(group: Element, frame?: Element) {
  return effects.filter((key) => {
    const value = group.getAttribute(key);
    if (!value || value === "none") return false;
    if (key === "mask" && group === frame) return false;
    return key !== "opacity" || Number(value) < 1;
  });
}

type Plane = { element: Element; label: string; first: number; last: number };

function copyNode(node: Element) {
  const copy = node.cloneNode(false) as Element;
  copy.removeAttribute("id");
  return copy;
}

/**
 * Number paints in source order. A shared effect consumes the combined child
 * image once. Splitting that group shows the inputs before the shared effect.
 * Keep IDs and definitions on the original tree for references in either view.
 */
export function splitSvgLayers(svg: Element, grouped = true): Plane[] {
  // The outer mask wraps the entire download. Keep it on every plane.
  const roots = Array.from(svg.children).filter((el) => el.localName === "g" || PAINT.has(el.localName));
  const frame = roots.length === 1 ? roots[0] : undefined;
  let paintCount = 0;
  const parents: Element[] = [];
  function visit(container: Element, insideEffect = false): Plane[] {
    const planes: Plane[] = [];
    for (const node of Array.from(container.children)) {
      if (node.getAttribute("display") === "none" || Number(node.getAttribute("opacity") ?? 1) === 0)
        continue;
      if (PAINT.has(node.localName)) {
        paintCount++;
        planes.push({
          element: copyNode(node),
          label: layerName(node, parents),
          first: paintCount,
          last: paintCount,
        });
        continue;
      }
      if (node.localName !== "g") continue;
      const first = paintCount + 1;
      const shared = sharedEffects(node, frame);
      // Keep the complete subtree inside a composite, including shared clips.
      const together = insideEffect || (grouped && shared.length > 0);
      parents.push(node);
      const children = visit(node, together);
      parents.pop();
      if (!children.length) continue;
      if (together) {
        const element = copyNode(node);
        for (const child of children) element.appendChild(child.element);
        const effect = shared[0];
        const label = effect && first !== paintCount
          ? effect[0].toUpperCase() + effect.slice(1)
          : children[0].label;
        planes.push({ element, label, first, last: paintCount });
      } else {
        for (const child of children) {
          const element = copyNode(node);
          if (first !== paintCount) {
            for (const key of shared) element.removeAttribute(key);
          }
          element.appendChild(child.element);
          planes.push({ ...child, element });
        }
      }
    }
    return planes;
  }

  return visit(svg).map((plane) => {
    const element = svg.ownerDocument.createElementNS(svg.namespaceURI, "g");
    element.appendChild(plane.element);
    return { ...plane, element };
  });
}
