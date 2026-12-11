import { useId, type CSSProperties } from 'react'
import { getIconData } from '../core/index.js'
import { getPlatform } from '../core/platforms.js'
import { shapes } from '../core/shapes.js'
import { rewriteSvgIds } from '../core/svg.js'
import type { IconShape, IconVariant } from '../core/types.js'

export interface PlatformIconProps {
  platform: string
  shape?: IconShape
  size?: number
  /**
   * `glass` (default) draws the artwork with the effects that approximate
   * Liquid Glass, plus the canvas rim; `flat` draws the artwork without them
   * and never draws the rim.
   */
  variant?: IconVariant
  /**
   * The glass variant's canvas rim on the `superellipse` and `ios` shapes:
   * light along the top and bottom edges, shade along the sides. Defaults to
   * true; `square` never has one, and `variant="flat"` ignores it.
   */
  specular?: boolean
  className?: string
  style?: CSSProperties
  'aria-label'?: string
  decorative?: boolean
}

export function PlatformIcon({
  platform,
  shape: shapeProp,
  size: sizeProp,
  variant = 'glass',
  specular = true,
  className,
  style,
  'aria-label': ariaLabel,
  decorative = false,
}: PlatformIconProps) {
  const shape = shapeProp ?? 'superellipse'
  const size = sizeProp ?? 32

  const clipId = useId()

  const data = getIconData(platform, variant)
  if (!data) return null
  const artwork = data.shapeVariants?.[shape] ?? data
  const scopeArtworkId = (id: string) => `${clipId}_${id}`

  const platformInfo = getPlatform(platform)
  const label = ariaLabel ?? `${platformInfo?.name ?? platform} icon`
  const needsClip = shape !== 'square'
  const shapeDef = shapes[shape]
  const rimOutlineId = `${clipId}-rim-o`
  const rim =
    variant === 'glass' && specular
      ? shapeDef.specularRim?.(size, `${clipId}-rim-`, rimOutlineId)
      : undefined

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      role={decorative ? 'presentation' : 'img'}
      aria-label={decorative ? undefined : label}
      aria-hidden={decorative ? true : undefined}
      className={className}
      style={style}
    >
      {needsClip && (
        <defs>
          <clipPath id={clipId}>
            <path id={rim ? rimOutlineId : undefined} d={shapeDef.svgPath(size)} />
          </clipPath>
        </defs>
      )}
      <g clipPath={needsClip ? `url(#${clipId})` : undefined}>
        {/*
          `fill` carries the source file's root <svg fill> onto the element
          that now holds its content — see IconData.rootFill. Without it a
          stroke-only path inherits the SVG default and fills black.
        */}
        <svg
          viewBox={artwork.viewBox}
          width={size}
          height={size}
          fill={artwork.rootFill && rewriteSvgIds(artwork.rootFill, scopeArtworkId)}
          dangerouslySetInnerHTML={{ __html: rewriteSvgIds(artwork.content, scopeArtworkId) }}
        />
        {rim && <g dangerouslySetInnerHTML={{ __html: rim }} />}
      </g>
    </svg>
  )
}
