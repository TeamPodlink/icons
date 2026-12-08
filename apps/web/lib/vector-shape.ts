/** Smoothest first. The "squircle" key is the superellipse (kept for URLs). */
export const VECTOR_SHAPES = ["squircle", "ios", "square"] as const;
export type VectorShape = (typeof VECTOR_SHAPES)[number];

export const VECTOR_SHAPE_LABELS: Record<VectorShape, string> = {
  square: "Square",
  squircle: "Superellipse",
  ios: "iOS",
};

export function parseVectorShape(value: string | null): VectorShape {
  return VECTOR_SHAPES.find((shape) => shape === value) ?? "squircle";
}
