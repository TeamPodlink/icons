import { describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { serializeArtwork } from '../../scripts/serialize-svg.js'
import { sourceVariant } from '../../scripts/variants.js'
import { getIconData } from './index.js'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')
const staticDir = join(root, 'static/icons')
const staticIcon = (name: string) => readFileSync(join(staticDir, `${name}.svg`), 'utf8')
const source = (id: string) => readFileSync(join(root, '../../platforms', id, 'icon.svg'), 'utf8')

describe('sourceVariant', () => {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><defs>' +
    '<linearGradient id="plate"><stop stop-color="#fff"/></linearGradient>' +
    '<linearGradient id="plate-flat" data-variant="flat"><stop stop-color="#eee"/></linearGradient>' +
    '<linearGradient id="fade"><stop/></linearGradient>' +
    '<mask id="m"><rect fill="url(#fade)"/></mask>' +
    '<filter id="s"><feGaussianBlur/></filter>' +
    '<linearGradient id="spare"/>' +
    '</defs>' +
    '<path fill="url(#plate)" data-flat-fill="url(#plate-flat)" d="M0 0h32v32H0z"/>' +
    '<use href="#art" filter="url(#s)" data-variant="glass"/>' +
    '<g mask="url(#m)" data-flat-mask=""><g id="art"><path d="M8 8h16v16H8z"/></g></g>' +
    '<g id="rim" data-variant="glass"><path d="M8 8h16v1H8z"/></g>' +
    '</svg>'

  it('glass drops flat-only elements, markers, and defs they orphaned', () => {
    const withUnmarkedFlatDef =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><defs>' +
      '<linearGradient id="flat-only"><stop stop-color="#111"/></linearGradient>' +
      '<linearGradient id="spare"/>' +
      '</defs>' +
      '<path fill="url(#flat-only)" data-variant="flat" d="M0 0h32v32H0z"/>' +
      '<path fill="#fff" d="M8 8h16v16H8z"/>' +
      '</svg>'
    expect(sourceVariant(svg, 'glass')).toBe(
      svg
        .replace(/<linearGradient id="plate-flat".*?<\/linearGradient>/, '')
        .replace(/\sdata-(?:variant|flat-[a-z-]+)="[^"]*"/g, ''),
    )
    expect(sourceVariant(withUnmarkedFlatDef, 'glass')).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><defs>' +
        '<linearGradient id="spare"/>' +
        '</defs>' +
        '<path fill="#fff" d="M8 8h16v16H8z"/>' +
        '</svg>',
    )
  })

  it('flat drops glass elements, applies overrides, and prunes what they orphaned', () => {
    expect(sourceVariant(svg, 'flat')).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><defs>' +
        '<linearGradient id="plate-flat"><stop stop-color="#eee"/></linearGradient>' +
        // never referenced in the source: left as it was
        '<linearGradient id="spare"/>' +
        '</defs>' +
        '<path fill="url(#plate-flat)" d="M0 0h32v32H0z"/>' +
        '<g><g id="art"><path d="M8 8h16v16H8z"/></g></g>' +
        '</svg>',
    )
  })

  it('returns an unmarked source unchanged for both variants', () => {
    const plain = source('spotify')
    expect(sourceVariant(plain, 'glass')).toBe(plain)
    expect(sourceVariant(plain, 'flat')).toBe(plain)
  })
})

it('preserves adjacent coordinates, packed arc flags, and references in flat artwork', () => {
  const input = `<svg xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 32 32">
    <!-- Strip this before assigning IDs. <path id="sample"/> -->
    <path id='sample' opacity="0.1234500" d="M0.000.2500L2.000-0.000z"/>
    <path d="M2 2A.50.50 0 012.5 2.5"/>
    <use xlink:href='#sample' style='fill:url("#sample")'/>
  </svg>`
  expect(serializeArtwork(input, 'test_', 'flat').content).toBe(
    `<path id='test_1' opacity=".12345" d="M0 .25 2 0z"/>` +
      `<path d="M2 2A.5.5 0 012.5 2.5"/>` +
      `<use xlink:href='#test_1' style='fill:url("#test_1")'/>`,
  )
})

it('deduplicates filters, gradient stops safely, white luminance masks, and repeated paths', () => {
  const longD =
    'M1 2C3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24 25 26 27 28 29 30 31 32 1 3 5 7 9 11Z'
  const input = `<svg viewBox="0 0 32 32"><defs>
    <filter id="f1" x="0" y="0" width="32" height="32"><feGaussianBlur stdDeviation="1"/></filter>
    <filter id="f2" x="0" y="0" width="32" height="32"><feGaussianBlur stdDeviation="1"/></filter>
    <radialGradient id="gWithFocal" cx="10" cy="10" r="5" fx="12" fy="8" gradientUnits="userSpaceOnUse">
      <stop offset="0" style="stop-color:#fff"/><stop offset="0.5" style="stop-color:#888"/><stop offset="1" style="stop-color:#000"/>
    </radialGradient>
    <radialGradient id="gNoFocal" cx="20" cy="20" r="5" gradientUnits="userSpaceOnUse">
      <stop offset="0" style="stop-color:#fff"/><stop offset="0.5" style="stop-color:#888"/><stop offset="1" style="stop-color:#000"/>
    </radialGradient>
    <linearGradient id="fade" x1="0" y1="0" x2="0" y2="32" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#fff" stop-opacity="1"/><stop offset="0.5" stop-color="#fff" stop-opacity="0.75"/><stop offset="1" stop-color="#fff" stop-opacity="0.5"/>
    </linearGradient>
    <mask id="m"><rect width="32" height="32" fill="url(#fade)"/></mask>
  </defs>
  <g mask="url(#m)" filter="url(#f1)"><path fill="url(#gWithFocal)" d="${longD}"/></g>
  <g filter="url(#f2)"><path fill="url(#gNoFocal)" d="${longD}"/></g></svg>`

  const out = serializeArtwork(input, 't_', 'flat').content
  // Identical filters collapse to one.
  expect(out.match(/<filter\b/g)).toHaveLength(1)
  // Gradient without fx/fy owns the stops; the one with fx/fy inherits via href.
  expect(out).toMatch(/<radialGradient id="t_\d+" cx="10"[^>]*fx="12"[^>]*href="#t_\d+"\/>/)
  expect(out).toMatch(/<radialGradient id="t_\d+" cx="20"[^>]*><stop/)
  // White luminance mask becomes alpha mask without repeated stop-color="#fff".
  expect(out).toContain('<mask style="mask-type:alpha"')
  expect(out.match(/<linearGradient\b[^>]*>[\s\S]*?<\/linearGradient>/)?.[0]).not.toContain(
    'stop-color="#fff"',
  )
  // Long repeated path lives once in <defs> and is referenced twice via <use>.
  expect(out.match(new RegExp(longD, 'g'))).toHaveLength(1)
  expect(out.match(/<use href="#t_\d+"/g)).toHaveLength(2)
})

describe('icon variants', () => {
  // Platforms with each kind of added effect: apple (rims, material shadows,
  // fades, drawn refraction, refitted fills), overcast and moonfm (fitted
  // plate gradients), youtube (a shadow in the cutout).
  for (const id of ['apple', 'overcast', 'moonfm', 'youtube']) {
    it(`${id}: flat drops every marked effect, glass keeps them`, () => {
      const glass = getIconData(id)!
      const flat = getIconData(id, 'flat')!
      expect(glass.content).toContain('<filter')
      expect(flat.content).not.toBe(glass.content)
      expect(flat.content).not.toMatch(/<filter|data-variant|data-flat-/)
      expect(glass.content).not.toMatch(/data-variant|data-flat-|-flat"/)
      expect(staticIcon(`${id}-flat`)).not.toContain('<filter')
    })
  }

  it('fitted fills fall back to the brand fill in flat', () => {
    expect(getIconData('moonfm', 'flat')!.content).toContain('stop-color="rgb(236,236,236)"')
    expect(getIconData('tunein', 'flat')!.content).toContain('fill="#1B203E"')
    expect(getIconData('netflix', 'flat')!.content).toContain('fill="#0B0B0B"')
    expect(getIconData('patreon', 'flat')!.content).toContain('fill="#fff"')
    expect(getIconData('youtube', 'flat')!.content).toContain('fill="#FF0033"')
    for (const id of ['tunein', 'netflix', 'patreon', 'youtube']) {
      const glass = getIconData(id)!.content
      const gradient = glass.match(/<linearGradient id="([^"]+)"/)?.[1]
      expect(gradient).toBeDefined()
      expect(glass).toContain(`fill="url(#${gradient})"`)
    }
  })

  it('a plain official icon is the same artwork in both variants', () => {
    expect(getIconData('spotify', 'flat')).toBe(getIconData('spotify'))
    expect(staticIcon('spotify-flat-square').replaceAll('spotify-flat-square', 'x')).toBe(
      staticIcon('spotify-square').replaceAll('spotify-square', 'x'),
    )
  })

  it('static flat files never draw the canvas rim', () => {
    for (const id of ['spotify', 'apple']) {
      expect(staticIcon(id)).toContain(`id="${id}_o"`)
      expect(staticIcon(`${id}-ios`)).toContain(`id="${id}-ios_o"`)
      for (const name of [`${id}-flat`, `${id}-flat-ios`, `${id}-flat-square`])
        expect(staticIcon(name)).not.toContain(`id="${name}_o"`)
    }
  })

  it('static SVG IDs are unique across files and every fragment reference resolves locally', () => {
    const files = readdirSync(staticDir).filter((file) => file.endsWith('.svg'))
    expect(files.length).toBeGreaterThan(0)
    const owners = new Map<string, string>()
    const parser = new DOMParser()
    for (const file of files) {
      const svg = readFileSync(join(staticDir, file), 'utf8')
      const doc = parser.parseFromString(svg, 'image/svg+xml')
      expect(doc.querySelector('parsererror'), file).toBeNull()
      const prefix = `${file.slice(0, -4)}_`
      const localIds = new Set<string>()
      for (const { id } of doc.querySelectorAll('[id]')) {
        expect(id.startsWith(prefix), `${file}: ${id}`).toBe(true)
        expect(owners.get(id), `${file}: duplicate ID ${id}`).toBeUndefined()
        owners.set(id, file)
        localIds.add(id)
      }
      for (const [, id] of svg.matchAll(/url\(\s*(?:["']|&quot;|&apos;)?#([^)"'&\s]+)/g)) {
        expect(localIds.has(id), `${file}: unresolved url(#${id})`).toBe(true)
      }
      for (const [, id] of svg.matchAll(/\s(?:xlink:)?href\s*=\s*["']#([^"']+)["']/g)) {
        expect(localIds.has(id), `${file}: unresolved href="#${id}"`).toBe(true)
      }
      // Every resource def in a static download must be referenced.
      const usedIds = new Set([
        ...Array.from(
          svg.matchAll(/url\(\s*(?:["']|&quot;|&apos;)?#([^)"'&\s]+)/g),
          ([, id]) => id,
        ),
        ...Array.from(svg.matchAll(/\s(?:xlink:)?href\s*=\s*["']#([^"']+)["']/g), ([, id]) => id),
      ])
      for (const el of doc.querySelectorAll(
        'linearGradient[id], radialGradient[id], filter[id], mask[id], clipPath[id], pattern[id], symbol[id]',
      )) {
        expect(usedIds.has(el.id), `${file}: unused def #${el.id}`).toBe(true)
      }
    }
  })

  // Update a download hash for an intended artwork, shape, or serialization change.
  it('glass downloads match their artwork baselines', () => {
    const sha = (name: string) =>
      createHash('sha256').update(staticIcon(name)).digest('hex').slice(0, 16)
    expect({
      apple: sha('apple'),
      overcast: sha('overcast'),
      moonfm: sha('moonfm'),
      youtube: sha('youtube'),
      spotify: sha('spotify'),
      'apple-ios': sha('apple-ios'),
      'youtube-square': sha('youtube-square'),
    }).toEqual({
      apple: '1de161173652a155',
      overcast: '79df2c0422ded37d',
      moonfm: '2ac335f2dfa01ca0',
      youtube: 'c036ebdcbe4aa463',
      spotify: '7071f23691786608',
      'apple-ios': '0956f997d9ac65b8',
      'youtube-square': '06bcec36f25d11c5',
    })
  })

  it('every source keeps its glass artwork byte for byte apart from the markers', () => {
    for (const id of ['apple', 'overcast', 'moonfm', 'youtube', 'tunein']) {
      const src = source(id)
      expect(sourceVariant(src, 'glass')).toBe(
        src
          .replace(/<linearGradient[^>]*data-variant="flat"[\s\S]*?<\/linearGradient>/g, '')
          .replace(/<mask[^>]*data-variant="flat"[\s\S]*?<\/mask>/g, '')
          .replace(/<g[^>]*data-variant="flat"><g[^>]*>[\s\S]*?<\/g><\/g>/g, '')
          .replace(/\sdata-(?:variant|flat-[a-z-]+)="[^"]*"/g, ''),
      )
    }
  })
})
