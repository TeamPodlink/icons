import { describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as core from './index.js'
import * as react from '../react/index.js'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')
const hash = (value: string) => createHash('sha256').update(value).digest('hex')
const source = (id: string) =>
  new DOMParser().parseFromString(
    readFileSync(join(root, `../../platforms/${id}/icon.svg`), 'utf8'),
    'image/svg+xml',
  )

describe('NPR and BBC Sounds', () => {
  it('keeps the official NPR logo paths and colors on a white plate', () => {
    const document = source('npr')
    expect(document.querySelector('image, filter, parsererror')).toBeNull()
    expect(document.querySelector('svg > rect')?.getAttribute('fill')).toBe('#fff')
    const paths = [...document.querySelectorAll('g > path')]
    expect(paths.map((path) => path.getAttribute('fill'))).toEqual([
      '#d62021',
      '#237bbd',
      '#fff',
      '#fff',
      null,
      '#fff',
    ])
    // Computed from the d attributes of npr-logo-2025.svg (see docs/npr-bbcsounds-icons.md).
    expect(hash(paths.map((path) => `d="${path.getAttribute('d')}"`).join('\n'))).toBe(
      '1e90b8d6aa3dfa05572097121d07831d0bfb0a66a79541facc1c51a4e66355d1',
    )
  })

  it('sets the NPR logo at 75% of the icon width, as on NPR’s app icons', () => {
    const transform = source('npr').querySelector('svg > g')?.getAttribute('transform')
    expect(transform).toBe('translate(4 12) scale(0.008)')
    // 3000×1000 source units become 24×8: 75% of 32, centred, inside r=16.
    const [width, height] = [3000 * 0.008, 1000 * 0.008]
    expect(width / 32).toBe(0.75)
    expect([4 + width / 2, 12 + height / 2]).toEqual([16, 16])
    expect(Math.hypot(width / 2, height / 2)).toBeLessThan(16)
  })

  it('draws BBC Sounds as the app icon: the Android vector on the iOS gradient', () => {
    const document = source('bbcsounds')
    expect(document.querySelector('image, filter, parsererror')).toBeNull()
    const stops = [...document.querySelectorAll('linearGradient stop')]
    expect(stops.map((stop) => stop.getAttribute('stop-color'))).toEqual(['#393c3e', '#131517'])
    expect(document.querySelector('svg > path')?.getAttribute('d')).toBe('M0 0h32v32H0z')
    const glyph = document.querySelector('svg > g')!
    expect(glyph.getAttribute('transform')).toBe('translate(16 16) scale(.505) translate(-54 -54)')
    const paths = [...glyph.querySelectorAll('path')]
    expect(paths.map((path) => path.getAttribute('fill'))).toEqual([
      '#fa6400',
      '#d24712',
      '#a13104',
      '#ffffff',
      '#ffffff',
      '#ffffff',
    ])
    // ic_launcher_foreground.xml in com.bbc.sounds 2.66.0 (see BBCSounds.icon/Glyph.md).
    expect(hash(paths.map((path) => path.getAttribute('d')).join('\n'))).toBe(
      'c0030c060ddc069c1cf3abfbcf44aed729d97484a0d0652e4b9333854d4edd9c',
    )
    // Same group as the Liquid Glass bundle, so flat, badge and glass agree.
    const bundle = new DOMParser().parseFromString(
      readFileSync(join(root, '../../platforms/bbcsounds/BBCSounds.icon/Assets/icon.svg'), 'utf8'),
      'image/svg+xml',
    )
    expect(bundle.querySelector('svg > g')?.outerHTML).toBe(glyph.outerHTML)
  })

  for (const [name, id] of [
    ['NPR', 'npr'],
    ['BBC Sounds', 'bbcsounds'],
    ['bbc-sounds', 'bbcsounds'],
  ] as const) {
    it(`resolves ${JSON.stringify(name)} to ${id}`, () => {
      expect(core.resolvePlatformId(name)).toBe(id)
      expect(core.getIconData(name)).toBe(core.getIconData(id))
    })
  }

  for (const id of ['npr', 'bbcsounds'] as const) {
    it(`${id} uses the default Listen on label in React and both static badges`, () => {
      const platform = core.getPlatform(id)!
      expect(platform.badgeLabel).toBeUndefined()
      const markup = renderToStaticMarkup(createElement(react.PlatformBadge, { platform: id }))
      const badge = new DOMParser().parseFromString(markup, 'text/html').body.firstElementChild!
      expect(badge.getAttribute('aria-label')).toBe(`Listen on ${platform.name}`)
      for (const theme of ['light', 'dark']) {
        expect(readFileSync(join(root, `static/badges/${id}-${theme}.svg`), 'utf8')).toContain(
          '<svg',
        )
      }
    })
  }
})
