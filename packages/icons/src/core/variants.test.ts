import { describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { sourceVariant } from '../../scripts/variants.js'
import { getIconData } from './index.js'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')
const staticIcon = (name: string) => readFileSync(join(root, 'static/icons', `${name}.svg`), 'utf8')
const source = (id: string) => readFileSync(join(root, '../../platforms', id, 'icon.svg'), 'utf8')

// Our glass-approximation effects, by the names the generators give them.
const EFFECT = /-specular-|-refraction|-material-\d+-shadow|-material-[\w-]*mask/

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

describe('icon variants', () => {
  // Platforms with each kind of added effect: apple (rims, material shadows,
  // fades, drawn refraction, refitted fills), overcast and moonfm (fitted
  // plate gradients), youtube (a shadow in the cutout).
  for (const id of ['apple', 'overcast', 'moonfm', 'youtube']) {
    it(`${id}: flat drops every marked effect, glass keeps them`, () => {
      const glass = getIconData(id)!
      const flat = getIconData(id, 'flat')!
      expect(glass.content).toMatch(/-specular-|-material-/)
      expect(flat.content).not.toBe(glass.content)
      // Apple's flat keeps the refraction's three fills, seen through the
      // person (pipeline/brand-effects.json); nothing else.
      const kept = id === 'apple' ? /apple-refraction-(outer|inner|plate)/g : null
      const strip = (svg: string) => (kept ? svg.replace(kept, '') : svg)
      expect(strip(flat.content)).not.toMatch(EFFECT)
      expect(flat.content).not.toMatch(/<filter|data-variant|data-flat-/)
      expect(glass.content).not.toMatch(/data-variant|data-flat-|-flat"/)
      expect(strip(staticIcon(`${id}-flat`))).not.toMatch(EFFECT)
    })
  }

  it('fitted fills fall back to the brand fill in flat', () => {
    expect(getIconData('moonfm', 'flat')!.content).toContain('stop-color="rgb(236,236,236)"')
    expect(getIconData('tunein', 'flat')!.content).toContain('fill="#1B203E"')
    expect(getIconData('tunein')!.content).toContain('fill="url(#tunein_tunein-plate)"')
    expect(getIconData('netflix', 'flat')!.content).toContain('fill="#0B0B0B"')
    expect(getIconData('netflix')!.content).toContain('fill="url(#netflix_netflix-plate)"')
    expect(getIconData('patreon', 'flat')!.content).toContain('fill="#fff"')
    expect(getIconData('patreon')!.content).toContain('fill="url(#patreon_patreon-glyph-glass)"')
    expect(getIconData('youtube', 'flat')!.content).toContain('fill="#FF0033"')
    expect(getIconData('youtube')!.content).toContain('fill="url(#youtube_youtube-plate-glass)"')
  })

  it('a plain official icon is the same artwork in both variants', () => {
    expect(getIconData('spotify', 'flat')).toBe(getIconData('spotify'))
    expect(staticIcon('spotify-flat-square').replaceAll('spotify-flat-square', 'x')).toBe(
      staticIcon('spotify-square').replaceAll('spotify-square', 'x'),
    )
  })

  it('static flat files never draw the canvas rim', () => {
    for (const id of ['spotify', 'apple']) {
      expect(staticIcon(id)).toContain(`${id}-rim-`)
      expect(staticIcon(`${id}-ios`)).toContain(`${id}-ios-rim-`)
      for (const name of [`${id}-flat`, `${id}-flat-ios`, `${id}-flat-square`])
        expect(staticIcon(name)).not.toContain('-rim-')
    }
  })

  // Update a glass download hash only for an intended artwork or shape change.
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
      apple: 'b523826d2d7532e8',
      overcast: 'e964fde245123c49',
<<<<<<< HEAD
      moonfm: 'e52c4bb308fcceab',
      youtube: 'e0a8677cae37fcf7',
=======
      moonfm: '9804468362862e48',
      youtube: '54eb9eaa7655de5b',
>>>>>>> f76cd74
      spotify: 'c3cec6fb80233adf',
      'apple-ios': '4d03edd427e3bf14',
      'youtube-square': 'b0c519dd44a3f4ec',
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
