export { platforms, getPlatform, getPlatformsByCategory, resolvePlatformId } from './platforms.js'
export { PLATFORM_CATEGORIES } from '../generated/platform-categories.js'
export { shapes } from './shapes.js'
export { extractSvgContent, extractViewBox, prefixIds, minifySvg } from './svg.js'

export type {
  Platform,
  PlatformCategory,
  PlatformDeprecation,
  IconArtwork,
  IconData,
  IconShape,
  IconVariant,
  ShapeDefinition,
} from './types.js'
export type { PlatformId } from '../generated/platform-ids.js'

// Re-export icon data access
import { iconDataMap, flatIconDataMap } from '../generated/icons.js'
import type { IconData, IconVariant } from './types.js'
import { resolvePlatformId } from './platforms.js'

const warnedIds = new Set<string>()

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const __DEV__ = (globalThis as any).process?.env?.NODE_ENV !== 'production'

/**
 * Icon artwork for a platform id or alias. `variant` defaults to `glass`;
 * `flat` returns the artwork without Liquid Glass effects. Both variants
 * share an entry when their serialized artwork is identical.
 */
export function getIconData(
  platformId: string,
  variant: IconVariant = 'glass',
): IconData | undefined {
  const resolvedPlatformId = resolvePlatformId(platformId)
  const data = resolvedPlatformId
    ? ((variant === 'flat' ? flatIconDataMap[resolvedPlatformId] : undefined) ??
      iconDataMap[resolvedPlatformId])
    : undefined
  if (!data && __DEV__ && !warnedIds.has(platformId)) {
    warnedIds.add(platformId)
    console.warn(
      `[@podlink/icons] Unknown platform "${platformId}". Check the platform ID is correct.`,
    )
  }
  return data
}

export function hasPlatformIcon(input: string): boolean {
  const platformId = resolvePlatformId(input)
  return platformId ? Boolean(iconDataMap[platformId]) : false
}
