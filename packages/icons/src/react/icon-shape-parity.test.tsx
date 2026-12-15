import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PlatformIcon } from './PlatformIcon.js'
import { shapes } from '../core/shapes.js'
import { minifySvg } from '../core/svg.js'
import { ICON_SHAPES, ICON_VARIANTS } from '../core/types.js'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')

// Compare the public React API with the exact assets served by the gallery
// and downloads, including sources that rely on an inherited SVG fill.
describe('icon shape parity', () => {
  for (const id of readdirSync(join(root, '../../platforms')).filter((id) =>
    existsSync(join(root, '../../platforms', id, 'icon.svg')),
  )) {
    for (const shape of ICON_SHAPES)
      for (const variant of ICON_VARIANTS) {
        it(`${id} ${shape} ${variant} uses the same artwork and silhouette as its download`, () => {
          const suffix =
            (variant === 'flat' ? '-flat' : '') + (shape === 'superellipse' ? '' : `-${shape}`)
          const file = readFileSync(join(root, `static/icons/${id}${suffix}.svg`), 'utf8')
          const doc = new DOMParser().parseFromString(file, 'image/svg+xml')
          expect(doc.querySelector('parsererror')).toBeNull()
          // Use the same HTML serialization as React after checking the file's XML.
          const staticContainer = document.createElement('div')
          staticContainer.innerHTML = file
          const staticRoot = staticContainer.querySelector('svg')!
          const canvas =
            shape === 'square'
              ? staticRoot
              : [...staticRoot.children].find(
                  (el) => el.tagName === 'g' && el.hasAttribute('mask'),
                )!
          const staticArt =
            (shape !== 'square' && variant === 'glass') ||
            canvas.firstElementChild?.tagName === 'svg'
              ? canvas.firstElementChild!
              : canvas
          const { container, unmount } = render(
            <PlatformIcon platform={id} shape={shape} variant={variant} />,
          )
          const reactArt = container.querySelector('g > svg')!
          const normalize = (s: string) =>
            minifySvg(s)
              .replace(/(id="|url\(#|href="#)[^")]*?_a?(\d+)(?=[")])/g, '$1art_$2')
              .replace(/\s+/g, ' ')
              .replace(/>\s+</g, '><')
              .trim()
          expect(normalize(reactArt.innerHTML)).toBe(normalize(staticArt.innerHTML))
          expect(reactArt.getAttribute('viewBox')).toBe(
            staticArt.getAttribute('viewBox') ?? doc.documentElement.getAttribute('viewBox'),
          )
          expect(reactArt.getAttribute('fill')).toBe(staticArt.getAttribute('fill'))
          const rootMask = [...doc.documentElement.children].find((el) => el.tagName === 'mask')
          if (shape === 'square') {
            expect(rootMask).toBeUndefined()
          } else {
            expect(rootMask?.querySelector('path')?.getAttribute('d')).toBe(
              shapes[shape].svgPath(32),
            )
            expect(container.querySelector('clipPath > path')?.getAttribute('d')).toBe(
              shapes[shape].svgPath(32),
            )
          }
          // React draws the same rim, under its own ids.
          const expectedRim = document.createElement('div')
          const rimMarkup =
            variant === 'glass' ? shapes[shape].specularRim?.(32, 'rim-', 'rim-o') : undefined
          expectedRim.innerHTML = `<svg><g>${rimMarkup ?? ''}</g></svg>`
          const reactRim = (reactArt.nextElementSibling?.innerHTML ?? '').replace(
            /(id="|url\(#|href="#)[^")]*-rim-/g,
            '$1rim-',
          )
          const staticRim =
            shape === 'square' || variant === 'flat'
              ? ''
              : (staticArt.nextElementSibling?.innerHTML ?? '').replaceAll(
                  `${id}${suffix}_`,
                  'rim-',
                )
          expect(staticRim).toBe(reactRim)
          expect(reactRim).toBe(expectedRim.querySelector('g')!.innerHTML)
          expect(reactRim !== '').toBe(variant === 'glass' && shape !== 'square')
          unmount()
        })
      }
  }
})
