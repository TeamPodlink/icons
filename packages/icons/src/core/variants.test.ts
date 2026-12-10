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

  it('glass drops flat-only elements and every marker, nothing else', () => {
    expect(sourceVariant(svg, 'glass')).toBe(
      svg
        .replace(/<linearGradient id="plate-flat".*?<\/linearGradient>/, '')
        .replace(/\sdata-(?:variant|flat-[a-z-]+)="[^"]*"/g, ''),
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
    `<path id='test_1' opacity=".12345" d="M0 .25L2 0z"/>` +
      `<path d="M2 2A.50.50 0 012.5 2.5"/>` +
      `<use xlink:href='#test_1' style='fill:url("#test_1")'/>`,
  )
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
      apple: '3b26595bf93f0f1b',
      overcast: 'eb2d4963686a1a01',
      moonfm: '9d814fe5889fcdc6',
      youtube: '41881ad9d1919e81',
      spotify: '59ca5c43a8fe5aa9',
      'apple-ios': '94ae04bbed89f873',
      'youtube-square': '1094340cf5213fd9',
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
