import type { PLATFORM_CATEGORIES } from '../generated/platform-categories.js'

export const ICON_SHAPES = ['superellipse', 'ios', 'square'] as const
export type IconShape = (typeof ICON_SHAPES)[number]
export type PlatformCategory = (typeof PLATFORM_CATEGORIES)[number]['id']

/**
 * `glass` (the default) carries the effects added to approximate Liquid Glass
 * and draws the canvas rim on the rounded shapes; `flat` is the same artwork
 * without them, and without the rim.
 */
export const ICON_VARIANTS = ['glass', 'flat'] as const
export type IconVariant = (typeof ICON_VARIANTS)[number]

export interface Platform {
  id: string
  name: string
  active: boolean
  /** The first entry is the platform's primary category. */
  categories: PlatformCategory[]
  aliases?: string[]
  guidelinesUrl?: string
  /**
   * Set on platforms scheduled for removal in the next major release. Their
   * IDs, aliases and artwork keep resolving until then; stop offering them
   * for new links and migrate stored references.
   */
  deprecated?: PlatformDeprecation
}

export interface PlatformDeprecation {
  /** Package version that deprecated the platform. */
  since: string
  reason: string
}

export interface IconArtwork {
  viewBox: string
  content: string
  /** Root SVG fill. Preserve `none` so stroke-only paths stay unfilled. */
  rootFill?: string
}

export interface IconData extends IconArtwork {
  /** Reviewed artwork for a particular silhouette; otherwise use icon.svg. */
  shapeVariants?: Partial<Record<IconShape, IconArtwork>>
}

export interface ShapeDefinition {
  svgPath(size: number): string
  clipPath(size: number): string
  /**
   * The Liquid Glass canvas rim as SVG markup for a `size`-unit canvas: light
   * along the top and bottom edges, shade along the sides. Draw it last,
   * inside the shape's clip. Every id it defines starts with `idPrefix`.
   * Pass `outlineId` to reuse an existing silhouette `<path>` instead of
   * emitting another copy. Absent on shapes without a rim (`square`).
   */
  specularRim?(size: number, idPrefix: string, outlineId?: string): string
}
