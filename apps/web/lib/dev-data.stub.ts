/**
 * Production stand-in for ./dev-data.ts (see that file and
 * vite.config.ts): every lens field resolves to null and comparison
 * sources go unversioned.
 */
import type { LensFields } from "./platforms";

export const lensData: Record<string, LensFields> = {};
export const assetRevisions: Record<string, string> = {};
