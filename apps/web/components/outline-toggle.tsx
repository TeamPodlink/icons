import { useEffect } from "react";
import { EyeDashed } from "lucide-react";
import { cn } from "@/lib/cn";
import { useOutlineMode } from "@/lib/outline-mode";

/** Toggle for Adobe Illustrator / Figma–style Outline Mode (Ctrl+Y). */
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
      <EyeDashed size={18} strokeWidth={1.8} />
    </button>
  );
}
