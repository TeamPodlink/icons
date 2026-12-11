import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import { Github, Menu, X } from "lucide-react";
import { MaterialsIcon } from "@/components/materials-icon";
import { OutlineToggle } from "@/components/outline-toggle";
import { SiteNav } from "@/components/sidebar";
import { ThemeToggle } from "@/components/theme-toggle";

const REPO_URL = "https://github.com/TeamPodlink/icons";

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
        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-neutral-600 hover:bg-neutral-200 hover:text-black md:hidden dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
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

export function Header() {
  return (
    <header className="sticky top-0 z-50 w-full bg-neutral-100 px-2 py-3 md:px-4 md:py-4 dark:bg-neutral-950">
      <nav className="flex w-full items-center justify-between">
        <Link to="/" className="flex items-center space-x-2">
          <MaterialsIcon size={28} />
          <h2 className="text-xl font-medium tracking-tight">Podlink Icons</h2>
        </Link>
        <div className="flex h-5 items-center space-x-2.5">
          {import.meta.env.DEV && <OutlineToggle />}
          <ThemeToggle />
          <MobileMenu />
          <div className="hidden h-5 w-px bg-neutral-300 md:block dark:bg-neutral-800" />
          <a
            href={REPO_URL}
            target="_blank"
            rel="noreferrer"
            className="hidden items-center space-x-1.5 rounded-md px-2 py-1.5 text-sm text-neutral-600 hover:bg-neutral-200 hover:text-black md:flex dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
          >
            <Github size={18} strokeWidth={1.8} />
            <span className="font-mono text-sm tracking-tight">GitHub</span>
          </a>
        </div>
      </nav>
    </header>
  );
}
