import { describe, expect, it } from 'vitest'
import * as core from './index.js'
import * as react from '../react/index.js'
import released from './__fixtures__/released-0.3.0.json'

// main's export-compatibility and social-compatibility suites pin artwork
// hashes and catalog order from the 0.2.0/0.3.0 releases. This branch
// redraws most flats and sorts the catalog, so those pins cannot hold here.
// What consumers (Podlink stores platform IDs in preferences) depend on is
// that every released ID keeps resolving and no public export disappears.
const added = [
  // 0.4.0
  'threads',
  'bluesky',
  'mastodon',
  'discord',
  'reddit',
  'whatsapp',
  'kofi',
  'paypal',
  'buymeacoffee',
  'venmo',
  'cashapp',
  // 0.5.0
  'nostr',
  'peertube',
  // 0.6.0
  'npr',
  'bbcsounds',
]

describe('released platform IDs', () => {
  const ids = [...released.platforms.map((p) => p.metadata.id), ...added]

  it.each(ids)('%s still resolves to icon data and metadata', (id) => {
    expect(core.getIconData(id)).toBeDefined()
    expect(core.getPlatform(id)?.id).toBe(id)
  })

  it('keeps every released alias', () => {
    for (const { metadata } of released.platforms) {
      for (const alias of (metadata as { aliases?: string[] }).aliases ?? []) {
        expect(core.resolvePlatformId(alias)).toBe(metadata.id)
      }
    }
  })

  it('keeps every released core and React export', () => {
    expect(Object.keys(core)).toEqual(expect.arrayContaining(released.coreExports))
    expect(Object.keys(react)).toEqual(expect.arrayContaining(released.reactExports))
  })
})
