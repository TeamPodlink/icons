export const VECTOR_SHAPES = ["square", "squircle", "ios"] as const;
export type VectorShape = (typeof VECTOR_SHAPES)[number];

export const VECTOR_SHAPE_LABELS: Record<VectorShape, string> = {
  square: "Square",
  squircle: "Squircle",
  ios: "iOS",
};

export function parseVectorShape(value: string | null): VectorShape {
  return VECTOR_SHAPES.find((shape) => shape === value) ?? "squircle";
}
