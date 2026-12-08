import { useId } from "react";
import { createLucideIcon, SquareDashed, SquircleDashed } from "lucide-react";
import { useLocation, useSearchParams } from "react-router";
import {
  GRID_SHAPES,
  parseGridShape,
  setShapeParam,
  VECTOR_SHAPE_LABELS,
  type ShapeGrid,
} from "@/lib/vector-shape";

const IosDashed = createLucideIcon("ios-dashed", [
  ["path", {
    d: "M12 3h3.1c2.3 0 3.6.6 4.5 1.4S21 6.6 21 8.9v6.2c0 2.3-.6 3.6-1.4 4.5S17.4 21 15.1 21" +
      "H8.9c-2.3 0-3.6-.6-4.5-1.4S3 17.4 3 15.1V8.9c0-2.3.6-3.6 1.4-4.5S6.6 3 8.9 3Z",
    pathLength: "32",
    strokeDasharray: "2 2",
    strokeDashoffset: "1",
    key: "outline",
  }],
]);
const SHAPE_ICONS = { square: SquareDashed, squircle: SquircleDashed, ios: IosDashed };

/** The ?shape= picker. `grid` picks the shapes on offer and the default
 *  kept out of the URL (lib/vector-shape.ts GRID_SHAPES). */
export function VectorShapeControl({ grid = "flat" }: { grid?: ShapeGrid }) {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const shape = parseGridShape(grid, params.get("shape"));
  const name = useId();

  return (
    <div
      role="radiogroup"
      aria-label={grid === "glass" ? "Icon shape" : "Vector shape"}
      className="inline-flex rounded-md border border-neutral-200 bg-neutral-100/60 p-0.5 text-xs dark:border-neutral-800 dark:bg-neutral-950/40"
    >
      {GRID_SHAPES[grid].map((value) => {
        const Icon = SHAPE_ICONS[value];
        const label = VECTOR_SHAPE_LABELS[value];
        return (
          <label key={value} title={label} className="relative cursor-pointer">
            <input
              type="radio"
              name={name}
              value={value}
              aria-label={label}
              checked={shape === value}
              onChange={() => {
                const next = new URLSearchParams(params);
                setShapeParam(next, grid, value);
                setParams(next, { replace: true, preventScrollReset: true, state: location.state });
              }}
              className="peer sr-only"
            />
            <span className="flex h-8 w-9 items-center justify-center rounded text-neutral-500 transition-colors hover:text-black peer-checked:bg-white peer-checked:text-black peer-checked:shadow-xs peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-neutral-500 dark:text-neutral-400 dark:hover:text-white dark:peer-checked:bg-neutral-700 dark:peer-checked:text-white">
              <Icon size={16} strokeWidth={1.8} aria-hidden="true" />
            </span>
          </label>
        );
      })}
    </div>
  );
}
