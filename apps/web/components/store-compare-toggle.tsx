import { FileDiff } from "lucide-react";
import { useLocation, useNavigate } from "react-router";
import { parseGridComparison } from "@/lib/platforms";
import { setShapeParam } from "@/lib/vector-shape";

const LABEL = "Compare with App Store";

/** Dev-only header toggle for the glass grid's App Store comparison
 *  (?ref=glass-store): Liquid Glass ↔ App Store difference tiles, sorted
 *  by that score under the Drift sort. On the glass grid it flips the
 *  parameter in place; anywhere else it opens the glass grid with the
 *  comparison on (from the Vector grid, keeping its search and sort, as
 *  the sidebar does). Pressed only while the glass grid shows it. */
export function StoreCompareToggle() {
  const location = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(location.search);
  const onGlassGrid = location.pathname === "/";
  const pressed = onGlassGrid && parseGridComparison(params.get("ref")) !== null;

  const toggle = () => {
    if (onGlassGrid) {
      if (pressed) params.delete("ref");
      else params.set("ref", "glass-store");
      const search = params.toString();
      navigate(
        { search: search ? `?${search}` : "", hash: location.hash },
        { replace: true, preventScrollReset: true, state: location.state }
      );
      return;
    }
    const next = location.pathname === "/vector" ? params : new URLSearchParams();
    setShapeParam(next, "glass", next.get("shape"));
    next.set("ref", "glass-store");
    navigate(`/?${next}`);
  };

  return (
    <button
      type="button"
      aria-label={LABEL}
      aria-pressed={pressed}
      title={LABEL}
      onClick={toggle}
      className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-neutral-600 hover:bg-neutral-200 hover:text-black aria-pressed:bg-white aria-pressed:text-black aria-pressed:shadow-xs dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white dark:aria-pressed:bg-neutral-700 dark:aria-pressed:text-white"
    >
      <FileDiff size={18} strokeWidth={1.8} />
    </button>
  );
}
