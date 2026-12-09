import { describe, expect, it } from 'vitest'
import * as core from './index.js'
import removed from './__fixtures__/removed-issue-14.json'

// Issue #14: deprecated in 0.7.0, removed in the next major release.

describe('removed legacy platforms', () => {
  it.each(removed)('%s no longer resolves', (id) => {
    expect(core.getPlatform(id)).toBeUndefined()
    expect(core.getIconData(id)).toBeUndefined()
  })

  it('hungama no longer resolves', () => {
    expect(core.getPlatform('hungama')).toBeUndefined()
    expect(core.getIconData('hungama')).toBeUndefined()
  })

  it('leaves no deprecated or inactive platforms', () => {
    expect(core.platforms.filter((p) => p.deprecated || !p.active)).toEqual([])
  })
})
