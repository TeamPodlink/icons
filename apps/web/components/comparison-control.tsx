import { useId } from "react";
import { comparisonLabels, type CompareReference, type GridComparison } from "@/lib/platforms";

export function ComparisonControl({ value, onChange, hasStore = true, hasAppStore = true }: {
  value: CompareReference;
  onChange: (value: CompareReference) => void;
  hasStore?: boolean;
  hasAppStore?: boolean;
}) {
  return (
    <select
      aria-label="Comparison"
      value={value}
      onChange={(event) => onChange(event.target.value as CompareReference)}
      className="max-w-full rounded-md border border-neutral-200 bg-white px-2 py-1 text-sm dark:border-neutral-800 dark:bg-neutral-900"
    >
      <option value="glass">{comparisonLabels.glass}</option>
      {hasStore && <option value="store">{comparisonLabels.store}</option>}
      {hasAppStore && <option value="glass-store">{comparisonLabels["glass-store"]}</option>}
    </select>
  );
}

const GRID_OPTIONS: { value: GridComparison | null; label: string; title: string }[] = [
  { value: null, label: "None", title: "Liquid Glass" },
  { value: "glass", label: "Vector", title: comparisonLabels.glass },
  { value: "glass-store", label: "App Store", title: comparisonLabels["glass-store"] },
];

/** The glass grid's dev-only Comparison control: the Liquid Glass tiles,
 *  or one pair's compare panels. Styled as the Vector grid's shape
 *  control (components/vector-shape-control.tsx), with text segments. */
export function GridComparisonControl({ value, onChange }: {
  value: GridComparison | null;
  onChange: (value: GridComparison | null) => void;
}) {
  const name = useId();
  return (
    <div className="flex items-center gap-2">
      <span id={`${name}-label`} className="text-xs text-neutral-500 dark:text-neutral-400">Comparison</span>
      <div
        role="radiogroup"
        aria-labelledby={`${name}-label`}
        className="inline-flex rounded-md border border-neutral-200 bg-neutral-100/60 p-0.5 text-xs dark:border-neutral-800 dark:bg-neutral-950/40"
      >
        {GRID_OPTIONS.map(({ value: option, label, title }) => (
          <label key={label} title={title} className="relative cursor-pointer">
            <input
              type="radio"
              name={name}
              value={option ?? "none"}
              checked={value === option}
              onChange={() => onChange(option)}
              className="peer sr-only"
            />
            <span className="flex h-8 items-center justify-center rounded px-2.5 font-medium text-neutral-500 transition-colors hover:text-black peer-checked:bg-white peer-checked:text-black peer-checked:shadow-xs peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-neutral-500 dark:text-neutral-400 dark:hover:text-white dark:peer-checked:bg-neutral-700 dark:peer-checked:text-white">
              {label}
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}
