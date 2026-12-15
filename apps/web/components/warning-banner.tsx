import { useState } from "react";
import { Check, TriangleAlert } from "lucide-react";

const STORAGE_KEY = "refraction_warning";

/** Acknowledge-once artwork notice (SVGL's pattern, MIT — pheralb/svgl
 *  warningMessage.svelte): shown until the visitor accepts; acceptance
 *  persists per-browser in localStorage. */
export function WarningBanner() {
  const [accepted, setAccepted] = useState(
    () => localStorage.getItem(STORAGE_KEY) === "true"
  );
  if (accepted) return null;

  const accept = () => {
    localStorage.setItem(STORAGE_KEY, "true");
    setAccepted(true);
  };

  return (
    <div className="flex flex-col items-end justify-between gap-2 border-b border-neutral-200 bg-white p-3 @xs:flex-row @xs:items-center @xs:py-2 @sm:text-sm @md:gap-3 @md:px-4 dark:border-neutral-800 dark:bg-neutral-900">
      <div className="flex min-w-0 items-start gap-2 @xs:items-center">
        <TriangleAlert
          size={18}
          strokeWidth={2}
          className="mt-0.5 shrink-0 animate-pulse text-yellow-600 @xs:mt-0 dark:text-yellow-500"
        />
        <p className="text-balance">
          Each icon links to its product. Get permission before using a logo.{" "}
          <a
            href="https://github.com/TeamPodlink/icons/issues/new"
            target="_blank"
            rel="noreferrer"
            className="underline decoration-neutral-500 underline-offset-4"
          >
            Request removal on GitHub
          </a>
          .
        </p>
      </div>
      <button
        type="button"
        onClick={accept}
        className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-neutral-700 @sm:text-xs pointer-coarse:min-h-12 dark:bg-white dark:text-black dark:hover:bg-neutral-300"
      >
        <Check size={14} strokeWidth={2} />
        <span>Accept</span>
      </button>
    </div>
  );
}
