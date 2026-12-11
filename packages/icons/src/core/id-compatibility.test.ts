import { describe, expect, it } from 'vitest'
import * as core from './index.js'
import * as react from '../react/index.js'
import released from './__fixtures__/released-0.3.0.json'
import removed from './__fixtures__/removed-issue-14.json'

// Podlink stores platform IDs in preferences. Keep all released IDs and
// aliases resolving, and preserve the released flat icon exports. The
// legacy platforms removed for issue #14 are the one exception.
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
  // Membership platforms
  'supercast',
  'memberful',
  'supportingcast',
  'podlink',
  'soundcarrot',
  'podcaststracker',
  'fediverse',
  'tripod',
  'wherever',
  'brink',
  'himalaya',
]

const kept = released.platforms.filter((p) => !removed.includes(p.metadata.id))

describe('released platform IDs', () => {
  const ids = [...kept.map((p) => p.metadata.id), ...added]

  it.each(ids)('%s still resolves to icon data and metadata', (id) => {
    expect(core.getIconData(id)).toBeDefined()
    expect(core.getPlatform(id)?.id).toBe(id)
  })

  it('keeps every released alias', () => {
    for (const { metadata } of kept) {
      for (const alias of (metadata as { aliases?: string[] }).aliases ?? []) {
        expect(core.resolvePlatformId(alias)).toBe(metadata.id)
      }
    }
  })

  it('keeps every released flat icon export', () => {
    expect(Object.keys(core)).toEqual(expect.arrayContaining(released.coreExports))
    expect(Object.keys(react)).toEqual(expect.arrayContaining(released.reactExports))
  })
})
