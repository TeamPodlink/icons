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
import { lensesEnabled, parseGridComparison } from "@/lib/platforms";
import { NotFound } from "@/src/pages/not-found";

function LegacyVectorRoute() {
  const { search, hash } = useLocation();
  return <Navigate to={{ pathname: "/vector", search, hash }} replace />;
}

/** The retired dev-only /compare and /raster grids: /compare?ref=glass-store
 *  opens the glass grid with the App Store comparison; any other pair (the
 *  grid has no Vector comparison) and /raster open the plain glass grid. */
function LegacyGridRoute({ compare }: { compare: boolean }) {
  const { search, hash } = useLocation();
  const next = new URLSearchParams(search);
  const ref = parseGridComparison(next.get("ref"));
  if (compare && ref) next.set("ref", ref);
  else next.delete("ref");
  const query = next.toString();
  return <Navigate to={{ pathname: "/", search: query ? `?${query}` : "", hash }} replace />;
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
          {/* Retired dev-only grids; a released build never had them. */}
          {lensesEnabled && (
            <Route path="/compare" element={<LegacyGridRoute compare />} />
          )}
          {lensesEnabled && (
            <Route path="/raster" element={<LegacyGridRoute compare={false} />} />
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
