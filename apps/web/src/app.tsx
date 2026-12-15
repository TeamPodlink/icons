import { createContext, useCallback, useContext, useState } from "react";
import { Route, Routes } from "react-router";
import { Toaster } from "sonner";
import { Header } from "@/components/header";
import { Sidebar } from "@/components/sidebar";
import { cn } from "@/lib/cn";
import { ContributingDocs } from "@/src/pages/docs-contributing";
import { GuideDocs } from "@/src/pages/docs-guide";
import { IconDetailPage } from "@/src/pages/icon-detail";
import { LegalDocs } from "@/src/pages/docs-legal";
import { PackagesDocs } from "@/src/pages/docs-packages";
import { ShowcaseDocs } from "@/src/pages/docs-showcase";
import { AllIconsPage, CategoryPage } from "@/src/pages/grid";
import { DevGridPage, DevIconDetailPage } from "@/src/pages/dev";
import { categories, lensesEnabled } from "@/lib/platforms";
import { NotFound } from "@/src/pages/not-found";

const SIDEBAR_STORAGE_KEY = "sidebar-collapsed";

const HeaderSlots = createContext<{ center: HTMLDivElement | null; detail: HTMLDivElement | null }>({
  center: null,
  detail: null,
});
export function useHeaderCenterSlot() {
  return useContext(HeaderSlots).center;
}
export function useHeaderDetailSlot() {
  return useContext(HeaderSlots).detail;
}

export function App() {
  const [headerCenter, setHeaderCenter] = useState<HTMLDivElement | null>(null);
  const [headerDetail, setHeaderDetail] = useState<HTMLDivElement | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_STORAGE_KEY) !== "1";
    } catch {
      return true;
    }
  });

  const toggleSidebar = useCallback(() => {
    setSidebarOpen((prev) => {
      const next = !prev;
      try {
        if (next) localStorage.removeItem(SIDEBAR_STORAGE_KEY);
        else localStorage.setItem(SIDEBAR_STORAGE_KEY, "1");
      } catch {}
      return next;
    });
  }, []);

  return (
    <HeaderSlots.Provider value={{ center: headerCenter, detail: headerDetail }}>
      <Toaster position="bottom-right" />
      <Header
        sidebarOpen={sidebarOpen}
        onToggleSidebar={toggleSidebar}
        onCenterSlot={setHeaderCenter}
        onDetailSlot={setHeaderDetail}
      />
      <Sidebar open={sidebarOpen} />
      <main
        className={cn(
          "overflow-hidden px-2 transition-[margin] duration-200 ease-out motion-reduce:transition-none md:mr-4 md:px-0",
          sidebarOpen ? "md:ml-56" : "md:ml-4"
        )}
      >
        <Routes>
          <Route path="/" element={<AllIconsPage />} />
          {categories.map((c) => (
            // Keyed so switching categories remounts the grid.
            <Route key={c.id} path={c.path} element={<CategoryPage key={c.id} category={c} />} />
          ))}
          <Route path="/icon/:id" element={<IconDetailPage />} />
          <Route path="/docs/guide" element={<GuideDocs />} />
          <Route path="/docs/packages" element={<PackagesDocs />} />
          <Route path="/docs/legal" element={<LegalDocs />} />
          <Route path="/docs/contributing" element={<ContributingDocs />} />
          <Route path="/docs/showcase" element={<ShowcaseDocs />} />
          {/* Maintainer tools: lensesEnabled folds to false in a released
              build, so these routes and src/pages/dev are dropped. */}
          {lensesEnabled && <Route path="/dev" element={<DevGridPage />} />}
          {lensesEnabled && <Route path="/dev/:lens" element={<DevGridPage />} />}
          {lensesEnabled && <Route path="/dev/icon/:id" element={<DevIconDetailPage />} />}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
    </HeaderSlots.Provider>
  );
}
