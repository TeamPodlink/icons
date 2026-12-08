import { Route, Routes } from "react-router";
import { Toaster } from "sonner";
import { Header } from "@/components/header";
import { Sidebar } from "@/components/sidebar";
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

export function App() {
  return (
    <>
      <Toaster position="bottom-right" />
      <Header />
      <Sidebar />
      <main className="overflow-hidden px-2 md:mr-4 md:ml-56 md:px-0">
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
    </>
  );
}
