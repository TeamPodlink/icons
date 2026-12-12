/**
 * Production stand-in for ./dev-data.ts (see that file and
 * vite.config.ts): every lens field resolves to null and comparison
 * sources go unversioned.
 */
import type { LensFields } from "./platforms";

export type AnchorCounts = { glass: number | null; flat: number | null };

export const lensData: Record<string, LensFields> = {};
export const anchorCounts: Record<string, AnchorCounts> = {};
export const assetRevisions: Record<string, string> = {};
