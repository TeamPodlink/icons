import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import { Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { OutlineToggle } from "@/components/outline-toggle";
import { SiteNav } from "@/components/sidebar";
import { ThemeToggle } from "@/components/theme-toggle";

const REPO_URL = "https://github.com/TeamPodlink/icons";

function GithubIcon({ size = 18, strokeWidth = 1.8 }: { size?: number; strokeWidth?: number }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" />
      <path d="M9 18c-4.51 2-5-2-7-2" />
    </svg>
  );
}

/** Below md the sidebar is hidden: a menu button opens the same nav in a
 *  sheet under the header. It closes on a pick, on Escape, and on any
 *  route change. */
function MobileMenu() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        aria-label={open ? "Close menu" : "Open menu"}
        aria-expanded={open}
        aria-controls="mobile-nav"
        onClick={() => setOpen((v) => !v)}
        className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-neutral-600 hover:bg-neutral-200 hover:text-black md:hidden dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
      >
        {open ? <X size={18} strokeWidth={1.8} /> : <Menu size={18} strokeWidth={1.8} />}
      </button>
      {open && (
        <div
          id="mobile-nav"
          className="fixed inset-x-0 top-14 bottom-0 z-50 flex flex-col space-y-3 overflow-y-auto bg-neutral-100 px-3 pb-6 pt-2 md:hidden dark:bg-neutral-950"
        >
          <SiteNav onNavigate={() => setOpen(false)} />
        </div>
      )}
    </>
  );
}

export function Header({
  sidebarOpen = true,
  onToggleSidebar,
  onCenterSlot,
  onDetailSlot,
}: {
  sidebarOpen?: boolean;
  onToggleSidebar?: () => void;
  onCenterSlot?: (el: HTMLDivElement | null) => void;
  onDetailSlot?: (el: HTMLDivElement | null) => void;
}) {
  return (
    <header className="sticky top-0 z-50 w-full bg-neutral-100 px-2 py-3 md:px-4 md:py-4 dark:bg-neutral-950">
      <nav className="flex w-full items-center justify-between lg:grid lg:grid-cols-[1fr_minmax(0,24rem)_1fr] lg:items-center lg:gap-4">
        <div className="flex h-7 min-w-0 items-center space-x-1.5">
          <MobileMenu />
          {onToggleSidebar && (
            <button
              type="button"
              aria-label={sidebarOpen ? "Hide sidebar" : "Show sidebar"}
              aria-expanded={sidebarOpen}
              aria-controls="desktop-sidebar"
              title={sidebarOpen ? "Hide sidebar" : "Show sidebar"}
              onClick={onToggleSidebar}
              className="hidden h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-neutral-600 hover:bg-neutral-200 hover:text-black md:flex dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
            >
              {sidebarOpen ? (
                <PanelLeftClose size={18} strokeWidth={1.8} />
              ) : (
                <PanelLeftOpen size={18} strokeWidth={1.8} />
              )}
            </button>
          )}
          <Link to="/" className="flex min-w-0 items-center">
            <h2 className="truncate text-lg font-medium tracking-tight">Podcast Icon Studio</h2>
          </Link>
        </div>
        <div
          ref={onCenterSlot}
          className="hidden h-7 w-full items-center justify-center lg:flex"
        />
        <div className="flex h-5 shrink-0 items-center justify-end gap-x-2.5 max-sm:has-[>div:not(:empty)]:gap-x-1">
          <div ref={onDetailSlot} className="empty:hidden" />
          <OutlineToggle />
          <ThemeToggle />
          <div className="h-5 w-px bg-neutral-300 dark:bg-neutral-800" />
          <a
            href={REPO_URL}
            target="_blank"
            rel="noreferrer"
            aria-label="GitHub"
            title="GitHub"
            className="flex h-8 w-8 items-center justify-center rounded-md text-sm text-neutral-600 hover:bg-neutral-200 hover:text-black md:w-auto md:space-x-1.5 md:px-2 md:py-1.5 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
          >
            <GithubIcon size={18} strokeWidth={1.8} />
            <span className="hidden font-mono text-sm tracking-tight md:inline">GitHub</span>
          </a>
        </div>
      </nav>
    </header>
  );
}
