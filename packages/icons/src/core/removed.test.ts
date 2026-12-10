import { describe, expect, it } from 'vitest'
import * as core from './index.js'
import removed from './__fixtures__/removed-issue-14.json'

// Issue #14: removed in 1.0.0 (their services shut down or stopped
// distributing podcasts).

describe('removed legacy platforms', () => {
  it.each(removed)('%s no longer resolves', (id) => {
    expect(core.getPlatform(id)).toBeUndefined()
    expect(core.getIconData(id)).toBeUndefined()
  })

  it('hungama no longer resolves', () => {
    expect(core.getPlatform('hungama')).toBeUndefined()
    expect(core.getIconData('hungama')).toBeUndefined()
  })

  // 2026-12-10 retirement audit: deprecated in 1.0.0, resolving until the
  // next major release. No other platform is deprecated or inactive.
  it('deprecates only the 2026-12-10 retirements', () => {
    const flagged = core.platforms.filter((p) => p.deprecated || !p.active)
    expect(flagged.map((p) => p.id).sort()).toEqual(['podstation'])
    for (const p of flagged) {
      expect(p.active).toBe(false)
      expect(p.deprecated?.since).toBe('1.0.0')
      expect(core.getIconData(p.id)).toBeDefined()
    }
  })
})
