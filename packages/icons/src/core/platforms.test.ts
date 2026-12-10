import { describe, expect, it } from 'vitest'
import {
  getIconData,
  getPlatform,
  getPlatformsByCategory,
  hasPlatformIcon,
  PLATFORM_CATEGORIES,
  resolvePlatformId,
  type PlatformCategory,
} from './index.js'

describe('platform resolution', () => {
  it('returns canonical IDs unchanged', () => {
    expect(resolvePlatformId('amazonmusic')).toBe('amazonmusic')
  })

  it('resolves metadata aliases to canonical IDs', () => {
    expect(resolvePlatformId('amazon')).toBe('amazonmusic')
    expect(getPlatform('amazon')?.id).toBe('amazonmusic')
  })

  it('normalizes common slug and vanity slug input', () => {
    expect(resolvePlatformId('Amazon Music')).toBe('amazonmusic')
    expect(resolvePlatformId('amazon-music')).toBe('amazonmusic')
  })

  it('returns undefined for unknown IDs', () => {
    expect(resolvePlatformId('not-a-platform')).toBeUndefined()
    expect(getPlatform('not-a-platform')).toBeUndefined()
  })

  it('resolves aliases written in other scripts', () => {
    expect(resolvePlatformId('أنغامي')).toBe('anghami')
    expect(resolvePlatformId('小宇宙')).toBe('xiaoyuzhou')
    expect(resolvePlatformId('Звук')).toBe('zvuk')
    expect(resolvePlatformId('СберЗвук')).toBe('zvuk')
  })

  it('folds accents', () => {
    expect(resolvePlatformId('Claro Música')).toBe('claromusica')
  })

  it('resolves nothing for input with no letters or digits', () => {
    for (const input of ['', '   ', '!!!', '—']) {
      expect(resolvePlatformId(input)).toBeUndefined()
      expect(getIconData(input)).toBeUndefined()
    }
    expect(resolvePlatformId('Неизвестно')).toBeUndefined()
  })
})

describe('icon lookup resolution', () => {
  it('accepts aliases in getIconData', () => {
    expect(getIconData('amazon')).toBe(getIconData('amazonmusic'))
  })

  it('reports whether aliases and canonical IDs have icon data', () => {
    expect(hasPlatformIcon('amazon')).toBe(true)
    expect(hasPlatformIcon('amazonmusic')).toBe(true)
    expect(hasPlatformIcon('greatpods')).toBe(true)
    expect(hasPlatformIcon('not-a-platform')).toBe(false)
  })
})

describe('platform categories', () => {
  it('exports category IDs and labels in display order', () => {
    expect(PLATFORM_CATEGORIES).toEqual([
      { id: 'podcasts', label: 'Podcasts' },
      { id: 'music', label: 'Music' },
      { id: 'membership', label: 'Membership' },
      { id: 'support', label: 'Support' },
      { id: 'social', label: 'Social' },
      { id: 'video', label: 'Video' },
      { id: 'resources', label: 'Resources' },
    ])
  })

  it('preserves category order on platforms', () => {
    expect(getPlatform('spotify')?.categories).toEqual(['podcasts', 'music'])
    expect(getPlatform('amazon')?.categories).toEqual(['music', 'podcasts'])
    expect(getPlatform('substack')?.categories).toEqual(['membership', 'podcasts'])
  })

  it('matches primary and secondary categories', () => {
    const category: PlatformCategory = 'podcasts'
    const matches = getPlatformsByCategory(category)
    const ids = matches.map(({ id }) => id)

    expect(ids).toEqual(expect.arrayContaining(['apple', 'amazonmusic', 'substack']))
    expect(ids).not.toContain('patreon')
    expect(matches.every(({ categories }) => categories.includes(category))).toBe(true)
  })
})
