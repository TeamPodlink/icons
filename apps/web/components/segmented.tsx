import type { ComponentType } from "react";
import { VectorSquare } from "lucide-react";
import { MaterialsIcon } from "@/components/materials-icon";
import { ICON_VARIANTS, type IconVariant } from "@/lib/icon-variant";
import { cn } from "@/lib/cn";

type SegmentIcon = ComponentType<{ size?: number; strokeWidth?: number }>;

/** A segmented control. Options with an `icon` render icon-only, with
 *  `title` as the tooltip and accessible name. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string; title?: string; icon?: SegmentIcon }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex items-center rounded-md border border-neutral-200 p-0.5 text-sm dark:border-neutral-800"
    >
      {options.map(({ value: v, label: text, title, icon: Icon }) => (
        <button
          key={v}
          type="button"
          aria-pressed={value === v}
          aria-label={Icon ? (title ?? text) : undefined}
          title={title}
          onClick={() => onChange(v)}
          className={cn(
            "flex cursor-pointer items-center justify-center rounded",
            Icon ? "h-7 w-8" : "px-2.5 py-0.5",
            value === v
              ? "bg-neutral-200 font-medium text-black dark:bg-neutral-800 dark:text-white"
              : "text-neutral-500 hover:text-black dark:text-neutral-400 dark:hover:text-white"
          )}
        >
          {Icon ? <Icon size={16} strokeWidth={1.8} /> : text}
        </button>
      ))}
    </div>
  );
}

const VARIANT_OPTIONS: Record<IconVariant, { title: string; icon: SegmentIcon }> = {
  glass: { title: "Liquid Glass", icon: MaterialsIcon },
  flat: { title: "Vector", icon: VectorSquare },
};

/** The Liquid Glass / Vector switch shared by the grid and the detail. */
export function VariantToggle({
  value,
  onChange,
}: {
  value: IconVariant;
  onChange: (value: IconVariant) => void;
}) {
  return (
    <Segmented
      label="Style"
      value={value}
      onChange={onChange}
      options={ICON_VARIANTS.map((v) => ({ value: v, label: VARIANT_OPTIONS[v].title, ...VARIANT_OPTIONS[v] }))}
    />
  );
}
