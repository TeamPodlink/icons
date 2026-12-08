import { Navigate, useLocation, useSearchParams } from "react-router";
import { Directory } from "@/components/directory";
import { parseFacet, visibleCards, type Facet } from "@/lib/platforms";
import { useTitle } from "@/lib/use-title";

/** Route per facet — the sidebar's top-level navigation. */
export const FACET_ROUTES: Record<Facet, string> = {
  glass: "/",
  flat: "/vector",
};

const FACET_TITLES: Record<Facet, string> = {
  glass: "Podlink Icons",
  flat: "Vector · Podlink Icons",
};

const FACET_HEADINGS: Record<Facet, string> = {
  glass: "Home",
  flat: "Vector",
};

export function Home({ facet = "glass" }: { facet?: Facet }) {
  const { hash } = useLocation();
  const [params] = useSearchParams();
  useTitle(FACET_TITLES[facet]);

  // Legacy ?facet= links (the old toolbar switcher) redirect to the
  // facet's route, keeping ?search/?sort intact. The retired dev-only
  // compare/raster facets land on the glass grid (see LegacyGridRoute).
  const legacy = params.get("facet");
  if (legacy !== null) {
    const target = FACET_ROUTES[parseFacet(legacy) === "flat" ? "flat" : "glass"];
    const next = new URLSearchParams(params);
    next.delete("facet");
    const search = next.toString();
    return (
      <Navigate
        to={{ pathname: target, search: search ? `?${search}` : "", hash }}
        replace
      />
    );
  }

  return (
    // Keyed by facet: switching facet routes remounts the directory so
    // ?search/?sort state stays truthful to the (fresh) URL.
    <Directory
      key={facet}
      cards={visibleCards}
      heading={FACET_HEADINGS[facet]}
      facet={facet}
    />
  );
}
