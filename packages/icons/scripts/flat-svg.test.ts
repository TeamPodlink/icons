import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { flatProfiles } from './flat-profiles.js'
import { flatSourceHash } from './flat-svg.js'
import { serializeArtwork } from './serialize-svg.js'
import { sourceVariant } from './variants.js'

const source = (id: string) =>
  readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), '../../../platforms', id, 'icon.svg'),
    'utf8',
  )
const flat = (body: string, id = 'test') =>
  serializeArtwork(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${body}</svg>`,
    'sample_',
    'flat',
    id,
  ).content

describe('flat SVG export', () => {
  it('ties each precision and subpath decision to its reviewed drawing', () => {
    for (const [id, profile] of Object.entries(flatProfiles)) {
      const hash = flatSourceHash(sourceVariant(source(id), 'flat'))
      expect(hash, `${id} changed. Recheck the renders or remove its flat profile.`).toBe(
        profile.hash,
      )
    }
  })

  it('does not round or join new artwork using an old review', () => {
    const paths = '<path d="M1.123456 2H13.123456"/><path d="M14.234567 5V21.234567"/>'
    expect(flat(paths, 'rssradio')).toBe(paths)
  })

  it('keeps clip geometry, referenced groups, and separate opacity operations', () => {
    const out = flat(
      '<defs><g id="mark"><path d="M2 2h8v8z"/></g>' +
        '<clipPath id="clip"><path clip-rule="evenodd" d="M0 0h2v2z"/></clipPath></defs>' +
        '<g id="unused"><g><use href="#mark" clip-path="url(#clip)"/></g></g>' +
        '<g opacity=".5"><circle r="1"/></g><g opacity=".5"><circle r="2"/></g>',
    )
    expect(out).toContain('<g id="sample_1"><path')
    expect(out).toContain('clip-rule="evenodd"')
    expect(out).toContain('</defs><use href="#sample_1" clip-path="url(#sample_2)"/>')
    expect(out.match(/<g opacity=/g)).toHaveLength(2)
  })

  it('preserves explicit overrides on gradient templates', () => {
    const out = flat(
      '<defs><linearGradient id="a" x1="5" y1="0" gradientUnits="userSpaceOnUse"><stop/><stop offset="1" stop-color="#fff"/></linearGradient>' +
        '<linearGradient id="b" href="#a" x1="0" gradientUnits="userSpaceOnUse"/></defs><path fill="url(#b)"/>',
    )
    expect(out).toContain('<linearGradient id="sample_1" x1="5" gradientUnits="userSpaceOnUse">')
    expect(out).toContain('<linearGradient id="sample_2" href="#sample_1" x1="0"/>')
  })

  it('preserves independent starts when combining paths with relative movetos', () => {
    const { content } = serializeArtwork(source('npr'), 'sample_', 'flat', 'npr')
    expect(content).toContain('zM2666.7 225.2')
  })
})
