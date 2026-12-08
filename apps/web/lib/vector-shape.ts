export const VECTOR_SHAPES = ["square", "squircle"] as const;
export type VectorShape = (typeof VECTOR_SHAPES)[number];

export function parseVectorShape(value: string | null): VectorShape {
  return value === "square" ? value : "squircle";
}
