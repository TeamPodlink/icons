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
  for (const id of readdirSync(join(root, '../../platforms')).filter(id =>
    existsSync(join(root, '../../platforms', id, 'icon.svg'))
  )) {
    for (const shape of ICON_SHAPES) for (const variant of ICON_VARIANTS) {
      it(`${id} ${shape} ${variant} uses the same artwork and silhouette as its download`, () => {
        const suffix = (variant === 'flat' ? '-flat' : '') + (shape === 'superellipse' ? '' : `-${shape}`)
        const file = readFileSync(join(root, `static/icons/${id}${suffix}.svg`), 'utf8')
        // The canvas rim is drawn last inside the silhouette. Take it off
        // before the HTML parse below: an HTML parser lets artwork with a
        // <foreignObject> swallow whatever follows it. Flat has none.
        const staticRim =
          variant === 'glass' ? shapes[shape].specularRim?.(32, `${id}${suffix}-rim-`) : undefined
        const rimGroup = staticRim ? `<g>${staticRim}</g>` : ''
        expect(file.endsWith(`</svg>${rimGroup}</g></svg>`)).toBe(true)
        const source = file.slice(0, file.length - `${rimGroup}</g></svg>`.length) + '</g></svg>'
        const doc = new DOMParser().parseFromString(source, 'image/svg+xml')
        expect(doc.querySelector('parsererror')).toBeNull()
        // Use the same HTML serialization as React after checking the file's XML.
        const staticContainer = document.createElement('div')
        staticContainer.innerHTML = source
        const staticArt = staticContainer.querySelector('g > svg')!
        const { container, unmount } = render(
          <PlatformIcon platform={id} shape={shape} variant={variant} />,
        )
        const reactArt = container.querySelector('g > svg')!
        const normalize = (s: string) => minifySvg(s)
          .replace(new RegExp(`${id}(?:-flat)?(?:-${shape})?_`, 'g'), 'art_')
          .replace(/\s+/g, ' ')
          .replace(/>\s+</g, '><')
          .trim()
        expect(normalize(reactArt.innerHTML)).toBe(normalize(staticArt.innerHTML))
        expect(reactArt.getAttribute('viewBox')).toBe(staticArt.getAttribute('viewBox'))
        expect(reactArt.getAttribute('fill')).toBe(staticArt.getAttribute('fill'))
        expect(doc.querySelector('mask > path')?.getAttribute('d')).toBe(shapes[shape].svgPath(32))
        if (shape !== 'square') {
          expect(container.querySelector('clipPath > path')?.getAttribute('d')).toBe(shapes[shape].svgPath(32))
        }
        // React draws the same rim, under its own ids.
        const expectedRim = document.createElement('div')
        const rimMarkup = variant === 'glass' ? shapes[shape].specularRim?.(32, 'rim-') : undefined
        expectedRim.innerHTML = `<svg><g>${rimMarkup ?? ''}</g></svg>`
        const reactRim = (reactArt.nextElementSibling?.innerHTML ?? '').replace(
          /(id="|url\(#|href="#)[^")]*-rim-/g,
          '$1rim-',
        )
        expect(reactRim).toBe(expectedRim.querySelector('g')!.innerHTML)
        expect(reactRim !== '').toBe(variant === 'glass' && shape !== 'square')
        unmount()
      })
    }
  }
})
