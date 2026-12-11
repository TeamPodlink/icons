import { useEffect } from "react";
import { cn } from "@/lib/cn";
import { useOutlineMode } from "@/lib/outline-mode";

/** Lucide `vector-polygon` glyph (24×24, 2px stroke). */
function VectorPolygonIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m12.828 4.813 5.344 2.375" />
      <path d="m15.769 18.153 3.461-8.306" />
      <path d="m5.687 14.074 7.625 4.852" />
      <path d="M9.772 5.579 5.228 11.42" />
      <circle cx="11" cy="4" r="2" />
      <circle cx="15" cy="20" r="2" />
      <circle cx="20" cy="8" r="2" />
      <circle cx="4" cy="13" r="2" />
    </svg>
  );
}

/** Local-dev toggle for Adobe Illustrator–style Outline Mode (Ctrl+Y). */
export function OutlineToggle() {
  const { outline, toggle } = useOutlineMode();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      if (e.key.toLowerCase() !== "y") return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      e.preventDefault();
      toggle();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);

  return (
    <button
      type="button"
      aria-label="Toggle outline mode"
      aria-pressed={outline}
      title="Outline mode (Ctrl+Y)"
      onClick={toggle}
      className={cn(
        "relative flex h-8 w-8 cursor-pointer items-center justify-center rounded-md transition-colors",
        outline
          ? "bg-neutral-200 text-black dark:bg-neutral-800 dark:text-white"
          : "text-neutral-600 hover:bg-neutral-200 hover:text-black dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
      )}
    >
      <VectorPolygonIcon size={18} />
    </button>
  );
}
