/** Smoothest first. The "squircle" key is the superellipse (kept for URLs). */
export const VECTOR_SHAPES = ["squircle", "ios", "square"] as const;
export type VectorShape = (typeof VECTOR_SHAPES)[number];

export const VECTOR_SHAPE_LABELS: Record<VectorShape, string> = {
  square: "Square",
  squircle: "Superellipse",
  ios: "iOS",
};

/** The grids that take a ?shape= picker. Both read the same parameter,
 *  each with its own shapes and default. Liquid Glass renders come out of
 *  Icon Composer already cut to Apple's iOS mask (transparent corners),
 *  so the glass grid has no Square: iOS is the render as-is (its
 *  default), and Superellipse clips it (SUPERELLIPSE_MASK). */
export type ShapeGrid = "flat" | "glass";

export const GRID_SHAPES: Record<ShapeGrid, readonly VectorShape[]> = {
  flat: VECTOR_SHAPES,
  glass: ["squircle", "ios"],
};

const GRID_DEFAULT_SHAPE: Record<ShapeGrid, VectorShape> = {
  flat: "squircle",
  glass: "ios",
};

export function parseGridShape(grid: ShapeGrid, value: string | null): VectorShape {
  return GRID_SHAPES[grid].find((shape) => shape === value) ?? GRID_DEFAULT_SHAPE[grid];
}

export function parseVectorShape(value: string | null): VectorShape {
  return parseGridShape("flat", value);
}

/** Sets ?shape= for `grid`: absent for that grid's default, and for a
 *  value the grid doesn't offer (Square on the glass grid). */
export function setShapeParam(params: URLSearchParams, grid: ShapeGrid, value: string | null) {
  const shape = parseGridShape(grid, value);
  if (shape === GRID_DEFAULT_SHAPE[grid]) params.delete("shape");
  else params.set("shape", shape);
}

/** shapes.superellipse at 32 (packages/icons/src/core/shapes.ts) as a CSS
 *  mask image: it stretches to the masked box and is drawn at the
 *  display's resolution, so the edge stays crisp at any card size. */
export const SUPERELLIPSE_MASK = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">' +
    '<path d="M16 0C30.545 0 32 1.455 32 16S30.545 32 16 32S0 30.545 0 16S1.455 0 16 0Z"/></svg>'
)}")`;
