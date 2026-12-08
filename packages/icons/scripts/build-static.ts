#!/usr/bin/env tsx

/** Generate all flat icon shapes in static/icons/. */

import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, statSync, unlinkSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { shapes } from '../src/core/shapes.js'
import { ICON_SHAPES, type IconShape } from '../src/core/types.js'
import {
  extractSvgContent,
  extractViewBox,
  extractRootFill,
  prefixIds,
  minifySvg,
} from '../src/core/svg.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = join(__dirname, '..')

const SOURCE_DIR = join(ROOT, '../../platforms')
const ICONS_DIR = join(ROOT, 'static/icons')

// The squircle mask is `<prefix>_m`, and prefixIds turns a source id of "m"
// into exactly that — so a `clip-path="url(#m)"` in the artwork resolves to
// the generator's <mask> (not a clipPath) and the browser silently drops
// the clip. Measured 2026-09-14 on queue: its 36 conic wedges rendered as a
// full unclipped disc on the site while the raw file rendered fine.
function assertNoMaskIdCollision(content: string, maskId: string, source: string): void {
  if (content.includes(`id="${maskId}"`))
    throw new Error(
      `${source}: an id in the artwork prefixes to "${maskId}", which is the ` +
        `generator's own squircle mask id — rename the id (anything but "m")`,
    )
}

function generateIcon(sourceSvg: string, name: string, shape: IconShape): string {
  const content = prefixIds(extractSvgContent(sourceSvg), name)
  assertNoMaskIdCollision(content, `${name}_m`, `${name}/icon.svg`)
  const viewBox = extractViewBox(sourceSvg)
  const fill = extractRootFill(sourceSvg)
  const fillAttr = fill ? ` fill="${fill}"` : ''
  // prefixIds joins with "_", so no artwork id can start with "<name>-rim-".
  const rimMarkup = shapes[shape].specularRim?.(32, `${name}-rim-`)
  const rim = rimMarkup ? `<g>${rimMarkup}</g>` : ''

  return minifySvg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
    <mask id="${name}_m" width="32" height="32" x="0" y="0" maskUnits="userSpaceOnUse" style="mask-type:alpha">
      <path d="${shapes[shape].svgPath(32)}"/>
    </mask>
    <g mask="url(#${name}_m)">
      <svg viewBox="${viewBox}" width="32" height="32"${fillAttr}>${content}</svg>${rim}
    </g>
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
        const stem = shape === 'superellipse' ? name : `${name}-${shape}`
        const filename = `${stem}.svg`
        writeFileSync(join(ICONS_DIR, filename), generateIcon(source, stem, shape))
        writtenIcons.add(filename)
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
