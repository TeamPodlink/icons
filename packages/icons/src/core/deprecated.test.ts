import { describe, expect, it } from 'vitest'
import * as core from './index.js'

// Issue #14, step 1: deprecated in 0.7.0, removed in the next major release.
const legacy = [
  'apollo',
  'breaker',
  'breez',
  'bullhorn',
  'deepcast',
  'fathom',
  'google',
  'instacast',
  'itunes',
  'jam',
  'lnbeats',
  'luminary',
  'mixerbox',
  'podhero',
  'podknife',
  'podvine',
  'podyssey',
  'radiopublic',
  'resso',
  'samsungfree',
  'stenofm',
  'stitcher',
  'wondery',
]

describe('deprecated legacy platforms', () => {
  it.each(legacy)('%s is deprecated, inactive and still resolves', (id) => {
    const platform = core.getPlatform(id)
    expect(platform?.active).toBe(false)
    expect(platform?.deprecated).toEqual({ since: '0.7.0', reason: expect.any(String) })
    expect(core.getIconData(id)).toBeDefined()
  })

  it('deprecates exactly the legacy set', () => {
    const deprecated = core.platforms.filter((p) => p.deprecated).map((p) => p.id)
    expect(deprecated.sort()).toEqual([...legacy].sort())
  })
})
