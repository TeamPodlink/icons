#!/usr/bin/env tsx

/**
 * Generate every flat icon shape in both variants in static/icons/:
 *
 *   <id>.svg  <id>-ios.svg  <id>-square.svg                 glass (default)
 *   <id>-flat.svg  <id>-flat-ios.svg  <id>-flat-square.svg  flat
 *
 * The variant comes before the shape: unsuffixed stays the default, and the
 * flat set shares one `<id>-flat` prefix. Flat drops the glass effects
 * marked in the source (scripts/variants.ts) and the canvas rim.
 */

import {
  readFileSync,
  writeFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  statSync,
  unlinkSync,
} from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { shapes } from '../src/core/shapes.js'
import { ICON_SHAPES, ICON_VARIANTS, type IconShape, type IconVariant } from '../src/core/types.js'
import { serializeArtwork } from './serialize-svg.js'
import { minifySvg } from '../src/core/svg.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = join(__dirname, '..')

const SOURCE_DIR = join(ROOT, '../../platforms')
const ICONS_DIR = join(ROOT, 'static/icons')

function generateIcon(
  source: string,
  platform: string,
  name: string,
  shape: IconShape,
  variant: IconVariant,
): string {
  const prefix = `${name}_`
  const { content, viewBox, rootFill } = serializeArtwork(source, prefix, variant, platform)
  const fill = rootFill ? ` fill="${rootFill}"` : ''
  // The root 32×32 viewport already clips a square icon, and squares carry no rim.
  if (shape === 'square') {
    const body =
      viewBox === '0 0 32 32'
        ? content
        : `<svg viewBox="${viewBox}" width="32" height="32"${fill}>${content}</svg>`
    const svgFill = viewBox === '0 0 32 32' ? fill : ''
    return minifySvg(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"${svgFill}>${body}</svg>`,
    )
  }
  // Numeric local IDs belong to the artwork. The mask and rim use letters.
  // Share the mask's silhouette path with the canvas rim so the outline isn't emitted twice.
  const outlineId = `${prefix}o`
  const rimMarkup =
    variant === 'glass' ? shapes[shape].specularRim?.(32, prefix, outlineId) : undefined
  const rim = rimMarkup ? `<g>${rimMarkup}</g>` : ''
  const maskPathId = rimMarkup ? ` id="${outlineId}"` : ''
  // The default mask region already extends past the whole viewport.
  // Keep the original bounds in the glass downloads.
  const maskBounds = variant === 'glass' ? ' width="32" height="32" x="0" y="0"' : ''
  // The masked group can carry the source fill when it contains only the
  // artwork. A glass rim must stay outside the source fill's scope.
  const direct = variant === 'flat' && viewBox === '0 0 32 32'
  const artwork =
    viewBox !== '0 0 32 32'
      ? `<svg viewBox="${viewBox}" width="32" height="32"${fill}>${content}</svg>`
      : direct
        ? content
        : `<g${fill}>${content}</g>`

  return minifySvg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
    <mask id="${prefix}m"${maskBounds} maskUnits="userSpaceOnUse" style="mask-type:alpha">
      <path${maskPathId} d="${shapes[shape].svgPath(32)}"/>
    </mask>
    <g mask="url(#${prefix}m)"${direct ? fill : ''}>${artwork}${rim}</g>
  </svg>`)
}

function main() {
  console.log('Generating static SVG assets...\n')

  mkdirSync(ICONS_DIR, { recursive: true })

  // Sweep obsolete generated SVGs so the public flat directory mirrors
  // the current platform catalog.
  const writtenIcons = new Set<string>()

  if (!existsSync(SOURCE_DIR)) {
    console.error(`Source directory not found: ${SOURCE_DIR}`)
    process.exit(1)
  }

  const platformDirs = readdirSync(SOURCE_DIR)
    .filter((name) => {
      if (name.startsWith('_')) return false
      const dirPath = join(SOURCE_DIR, name)
      return statSync(dirPath).isDirectory() && existsSync(join(dirPath, 'icon.svg'))
    })
    .sort()

  let icons = 0

  for (const name of platformDirs) {
    const dir = join(SOURCE_DIR, name)

    try {
      const iconSvg = readFileSync(join(dir, 'icon.svg'), 'utf-8')
      for (const shape of ICON_SHAPES) {
        const variant = join(dir, `icon-${shape}.svg`)
        const source = existsSync(variant) ? readFileSync(variant, 'utf-8') : iconSvg
        for (const variant of ICON_VARIANTS) {
          const stem = [name, variant === 'flat' && 'flat', shape !== 'superellipse' && shape]
            .filter(Boolean)
            .join('-')
          const filename = `${stem}.svg`
          writeFileSync(join(ICONS_DIR, filename), generateIcon(source, name, stem, shape, variant))
          writtenIcons.add(filename)
        }
      }
      icons++

      console.log(`  ${name}`)
    } catch (e: unknown) {
      console.error(`  ${name}: ${e instanceof Error ? e.message : e}`)
    }
  }

  let swept = 0
  for (const file of readdirSync(ICONS_DIR)) {
    if (writtenIcons.has(file)) continue
    unlinkSync(join(ICONS_DIR, file))
    swept++
    console.log(`  swept stale icon ${file}`)
  }

  console.log(`\n${icons} icons${swept ? `, ${swept} stale file(s) swept` : ''}`)
}

main()
