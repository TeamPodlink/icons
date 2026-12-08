import { Navigate, Route, Routes, useLocation } from "react-router";
import { Toaster } from "sonner";
import { Header } from "@/components/header";
import { Sidebar } from "@/components/sidebar";
import { CategoryPage } from "@/src/pages/directory-category";
import { ContributingDocs } from "@/src/pages/docs-contributing";
import { GuideDocs } from "@/src/pages/docs-guide";
import { IconDetailPage } from "@/src/pages/icon-detail";
import { LegalDocs } from "@/src/pages/docs-legal";
import { PackagesDocs } from "@/src/pages/docs-packages";
import { ShowcaseDocs } from "@/src/pages/docs-showcase";
import { Home } from "@/src/pages/home";
import { lensesEnabled } from "@/lib/platforms";
import { NotFound } from "@/src/pages/not-found";

function LegacyVectorRoute() {
  const { search, hash } = useLocation();
  return <Navigate to={{ pathname: "/vector", search, hash }} replace />;
}

export function App() {
  return (
    <>
      <Toaster position="bottom-right" />
      <Header />
      <Sidebar />
      <main className="overflow-hidden px-2 md:mr-4 md:ml-56 md:px-0">
        <Routes>
          <Route path="/" element={<Home facet="glass" />} />
          <Route path="/vector" element={<Home facet="flat" />} />
          <Route path="/badges" element={<LegacyVectorRoute />} />
          {/* Dev-only compare grid (the drift audit's diff panels); a
              released build has no route here, like the lenses. */}
          {lensesEnabled && (
            <Route path="/compare" element={<Home facet="compare" />} />
          )}
          {lensesEnabled && (
            <Route path="/raster" element={<Home facet="raster" />} />
          )}
          <Route path="/icon/:id" element={<IconDetailPage />} />
          <Route path="/directory/:category" element={<CategoryPage />} />
          <Route path="/docs/guide" element={<GuideDocs />} />
          <Route path="/docs/packages" element={<PackagesDocs />} />
          <Route path="/docs/legal" element={<LegalDocs />} />
          <Route path="/docs/contributing" element={<ContributingDocs />} />
          <Route path="/docs/showcase" element={<ShowcaseDocs />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
    </>
  );
}
