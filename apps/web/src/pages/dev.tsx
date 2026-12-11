// Maintainer tools, served under /dev on the dev server (and
// VITE_SHOW_LENSES=1 previews) only: src/app.tsx registers these routes
// behind lensesEnabled, so a released build has neither the routes nor
// this module.

import { useCallback } from "react";
import { Diff, Smartphone, Store, VectorSquare } from "lucide-react";
import { useParams, useSearchParams } from "react-router";
import { CompareArtwork, FlatArtwork, GlassArtwork } from "@/components/artwork";
import { Directory, type Score } from "@/components/directory";
import { menuItemsFor } from "@/lib/asset-menus";
import {
  cards,
  cardsForLens,
  comparisonLabels,
  comparisonScore,
  getLenses,
  parseCompareReference,
  rasterPath,
  rasterSource,
  type Card,
  type CompareReference,
} from "@/lib/platforms";
import { PUBLIC_SORTS, type Sort } from "@/lib/sort";
import { useTitle } from "@/lib/use-title";
import { cardTransitionStyle } from "@/lib/view-transition";
import { DetailShell } from "@/src/pages/icon-detail";
import { Segmented } from "@/components/segmented";
import { MaterialsIcon } from "@/components/materials-icon";
import { NotFound } from "@/src/pages/not-found";

const REFERENCES = Object.keys(comparisonLabels) as CompareReference[];

/** Icon per comparison pair; the full label is the tooltip. */
const REFERENCE_ICONS = { glass: MaterialsIcon, store: Store, "glass-store": Smartphone } as const;
const referenceOption = (r: CompareReference) => ({
  value: r,
  label: comparisonLabels[r],
  title: comparisonLabels[r],
  icon: REFERENCE_ICONS[r],
});
const ARTWORK = "artwork";

/** /dev and /dev/<lens>: every active platform (or a lens's worklist),
 *  opening on the Visual difference sort. ?ref= swaps the artwork for a
 *  comparison pair's 4× difference panels, keeps only the cards the audit
 *  scored for that pair, and ranks the drift sort by it. */
export function DevGridPage() {
  const { lens } = useParams();
  const [params, setParams] = useSearchParams();
  const comparison = parseCompareReference(params.get("ref"));
  const lensName = lens ? getLenses().find((l) => l.slug === lens)?.name : undefined;
  useTitle(`${lensName ?? "Dev"} · Podcast Icon Studio`);

  const metric = useCallback(
    (card: Card, sort: Sort): Score | null => {
      const b = card.bundle;
      if (!b || (sort !== "drift" && sort !== "artwork")) return null;
      const [value, label] = comparison
        ? [comparisonScore(b, comparison), comparisonLabels[comparison]]
        : sort === "artwork" && b.driftMaterialOff !== null
          ? [b.driftMaterialOff, "Vector vs Liquid Glass with materials off"]
          : [b.drift, "Vector vs Liquid Glass"];
      return value === null ? null : { value, label, unit: "rmse" };
    },
    [comparison]
  );

  if (lens && !lensName) return <NotFound />;
  const list = (lens ? cardsForLens(lens) : cards).filter(
    (c) => comparison === null || (c.bundle !== null && comparisonScore(c.bundle, comparison) !== null)
  );
  const setComparison = (value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set("ref", value);
    else next.delete("ref");
    setParams(next, { replace: true, preventScrollReset: true });
  };

  return (
    <Directory
      key={lens ?? ""}
      cards={list}
      defaultSort="drift"
      sorts={comparison ? [...PUBLIC_SORTS, "drift"] : [...PUBLIC_SORTS, "drift", "artwork"]}
      metric={metric}
      linkBase="/dev/icon"
      comparison={comparison}
      toolbar={
        <Segmented<CompareReference | typeof ARTWORK>
          label="Comparison"
          value={comparison ?? ARTWORK}
          options={[
            { value: ARTWORK, label: "Vector artwork", title: "Vector artwork", icon: VectorSquare },
            ...REFERENCES.map(referenceOption),
          ]}
          onChange={(v) => setComparison(v === ARTWORK ? "" : v)}
        />
      }
    />
  );
}

type DevView = "vector" | "glass" | "compare" | "store";

/** /dev/icon/:id: the glass-variant vector, the Liquid Glass rendition,
 *  the comparison panel (?view=compare&ref=) and the store's own artwork,
 *  for whichever of them the platform has. */
export function DevIconDetailPage() {
  const [params] = useSearchParams();
  return (
    <DetailShell home="/dev">
      {(p, setParam) => {
        const b = p.bundles[0] ?? null;
        const views = (
          [
            p.hasFlat && { value: "vector", label: "Vector", icon: VectorSquare },
            b && { value: "glass", label: "Liquid Glass", icon: MaterialsIcon },
            b && p.hasFlat && { value: "compare", label: "Compare", icon: Diff },
            b && rasterSource(b) && { value: "store", label: "Store", icon: Store },
          ] as const
        )
          .filter((v) => !!v)
          .map((v) => ({ ...v, value: v.value as DevView, title: v.label }));
        const view = views.find((v) => v.value === params.get("view"))?.value ?? views[0]?.value;
        const refs = b ? REFERENCES.filter((r) => comparisonScore(b, r) !== null || r === "glass") : [];
        const wanted = parseCompareReference(params.get("ref")) ?? "glass";
        const ref = refs.includes(wanted) ? wanted : "glass";
        return {
          center:
            views.length > 1 && view ? (
              <Segmented
                label="View"
                value={view}
                options={views}
                onChange={(v) => setParam("view", v === views[0].value ? null : v)}
              />
            ) : undefined,
          actions:
            view === "compare" && refs.length > 1 ? (
              <Segmented
                label="Comparison"
                value={ref}
                options={refs.map(referenceOption)}
                onChange={(r) => setParam("ref", r === "glass" ? null : r)}
              />
            ) : undefined,
          menu: menuItemsFor(p, ["glass", "flat"]),
          hero:
            view === "vector" ? (
              <div style={cardTransitionStyle(p.id)}>
                <FlatArtwork platform={p} />
              </div>
            ) : view === "glass" && b ? (
              <div style={cardTransitionStyle(p.id)}>
                <GlassArtwork bundle={b} transitionKey={p.id} />
              </div>
            ) : view === "compare" && b ? (
              <CompareArtwork platform={p} bundle={b} reference={ref} />
            ) : view === "store" && b ? (
              <img
                src={rasterPath(b.slug)}
                alt={`${b.title} store icon`}
                decoding="async"
                className="aspect-square w-full select-none rounded-[22.5%]"
              />
            ) : null,
        };
      }}
    </DetailShell>
  );
}
