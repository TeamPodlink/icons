import { Link, useLocation } from "react-router";
import {
  BookOpen,
  Crown,
  FlaskConical,
  GitPullRequest,
  HandHeart,
  LayoutGrid,
  Library,
  Megaphone,
  Music,
  Package,
  Podcast,
  Scale,
  Users,
  Clapperboard,
  type LucideIcon,
} from "lucide-react";

import type { PlatformCategory } from "../../../packages/icons/src/core/types";
import { ScrollFade } from "@/components/scroll-fade";
import { cn } from "@/lib/cn";
import { cards, catalogCards, categories, getLenses, lensesEnabled } from "@/lib/platforms";

const itemBase =
  "flex h-8 w-full items-center justify-between space-x-2 rounded-md px-2 py-1.5 text-sm text-neutral-600 hover:text-black dark:text-neutral-400 dark:hover:text-white";
const itemActive =
  "rounded-lg border border-neutral-200 bg-white font-medium text-black shadow-sm dark:border-neutral-800 dark:bg-neutral-800 dark:text-white";

const CATEGORY_ICONS: Record<PlatformCategory, LucideIcon> = {
  podcasts: Podcast,
  music: Music,
  membership: Crown,
  support: HandHeart,
  social: Users,
  video: Clapperboard,
  resources: Library,
};

const GRIDS = [
  { href: "/", label: "All icons", icon: LayoutGrid, count: catalogCards.length },
  ...categories.map((c) => ({
    href: c.path,
    label: c.label,
    icon: CATEGORY_ICONS[c.id],
    count: c.cards.length,
  })),
];

const DOCS = [
  { href: "/docs/guide", label: "Guide", icon: BookOpen },
  { href: "/docs/packages", label: "Packages", icon: Package },
  { href: "/docs/legal", label: "Legal", icon: Scale },
  { href: "/docs/contributing", label: "Contributing", icon: GitPullRequest },
  { href: "/docs/showcase", label: "Showcase", icon: Megaphone },
];

function Count({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-lg border border-neutral-300 bg-white px-1.5 py-0.5 font-mono text-xs font-medium text-neutral-600 shadow-sm dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-400">
      {children}
    </span>
  );
}

const Divider = () => <div className="h-px w-full shrink-0 bg-neutral-200 dark:bg-neutral-800" />;

function NavItem({
  href,
  label,
  icon: Icon,
  count,
  onNavigate,
}: {
  href: string;
  label: string;
  icon?: LucideIcon;
  count?: number;
  onNavigate?: () => void;
}) {
  const { pathname } = useLocation();
  return (
    <Link
      to={href}
      onClick={onNavigate}
      aria-current={pathname === href ? "page" : undefined}
      className={cn(itemBase, pathname === href && itemActive)}
    >
      <span className="flex min-w-0 items-center space-x-2">
        {Icon && <Icon size={16} strokeWidth={1.8} className="shrink-0" />}
        <span className="truncate">{label}</span>
      </span>
      {count !== undefined && <Count>{count}</Count>}
    </Link>
  );
}

/**
 * The site navigation — the grids (all icons, then the six categories),
 * the docs and, on the dev server only, the /dev tools and their lenses.
 * Rendered by the desktop sidebar and the header's mobile menu.
 * `onNavigate` lets the mobile menu close on a pick.
 */
export function SiteNav({ onNavigate }: { onNavigate?: () => void }) {
  const lenses = getLenses();
  return (
    <>
      <nav aria-label="Icons" className="flex shrink-0 flex-col space-y-0.5">
        {GRIDS.map((item) => (
          <NavItem key={item.href} {...item} onNavigate={onNavigate} />
        ))}
      </nav>
      <Divider />
      <nav aria-label="Docs" className="flex shrink-0 flex-col space-y-0.5">
        {DOCS.map((item) => (
          <NavItem key={item.href} {...item} onNavigate={onNavigate} />
        ))}
      </nav>
      {/* Maintainer tools: absent from a released build — see
          lensesEnabled in lib/platforms. */}
      {lensesEnabled && (
        <>
          <Divider />
          <ScrollFade className="min-h-0 flex-1" viewportClassName="pb-6">
            <nav aria-label="Dev" className="flex flex-col space-y-0.5">
              <NavItem href="/dev" label="Dev" icon={FlaskConical} count={cards.length} onNavigate={onNavigate} />
              {lenses.map((l) => (
                <NavItem key={l.slug} href={`/dev/${l.slug}`} label={l.name} count={l.count} onNavigate={onNavigate} />
              ))}
            </nav>
          </ScrollFade>
        </>
      )}
    </>
  );
}

export function Sidebar({ open = true }: { open?: boolean }) {
  return (
    <aside
      id="desktop-sidebar"
      aria-hidden={!open}
      inert={!open || undefined}
      className={cn(
        "w-54 hidden h-[calc(100vh-4.5rem)] flex-col space-y-3 overflow-x-hidden bg-neutral-100 px-2 transition-[transform,opacity] duration-200 ease-out motion-reduce:transition-none md:fixed md:left-1 md:flex dark:bg-neutral-950",
        !open && "pointer-events-none -translate-x-[calc(100%+1rem)] opacity-0"
      )}
    >
      <SiteNav />
    </aside>
  );
}
