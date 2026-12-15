import { useEffect } from "react";
import { EyeDashed, Layers2, type LucideIcon } from "lucide-react";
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
    <ViewToggle label="Outline mode" shortcut="Ctrl+Y" icon={EyeDashed} active={outline} onToggle={toggle} />
  );
}

type ToggleProps = { active: boolean; onToggle: () => void };

export function ExplodedToggle(props: ToggleProps) {
  return <ViewToggle label="Exploded view" icon={Layers2} {...props} />;
}

function ViewToggle({
  label,
  shortcut,
  icon: Icon,
  active,
  onToggle,
}: ToggleProps & { label: string; shortcut?: string; icon: LucideIcon }) {
  return (
    <button
      type="button"
      aria-label={`Toggle ${label.toLowerCase()}`}
      aria-pressed={active}
      title={shortcut ? `${label} (${shortcut})` : label}
      onClick={onToggle}
      className={cn(
        "relative flex h-8 w-8 cursor-pointer items-center justify-center rounded-md transition-colors",
        active
          ? "bg-neutral-200 text-black dark:bg-neutral-800 dark:text-white"
          : "text-neutral-600 hover:bg-neutral-200 hover:text-black dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
      )}
    >
      <Icon size={18} strokeWidth={1.8} />
    </button>
  );
}
