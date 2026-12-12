/**
 * Maintainer-only data: per-bundle lens fields (drift, diagnosis, store
 * ids — pipeline/build-data.mjs → lenses.gen.json), per-platform outline
 * anchor counts (pipeline/build-data.mjs → anchors.gen.json), and the
 * content revisions that cache-bust the Compare canvases
 * (pipeline/sync-web-assets.mjs → asset-revisions.gen.json).
 *
 * The dev server and VITE_SHOW_LENSES=1 builds import this module. A
 * production build aliases `@/lib/dev-data` to ./dev-data.stub.ts
 * (vite.config.ts), so these ~80 KB never reach visitors. Keep the two
 * files' exports identical.
 */
import lenses from "./lenses.gen.json";
import anchors from "./anchors.gen.json";
import revisions from "./asset-revisions.gen.json";
import type { LensFields } from "./platforms";

export type AnchorCounts = { glass: number | null; flat: number | null };

export const lensData = lenses as Record<string, LensFields>;
export const anchorCounts = anchors as Record<string, AnchorCounts>;
export const assetRevisions = revisions as Record<string, string>;
