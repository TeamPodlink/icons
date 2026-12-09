import { describe, it, expect } from 'vitest'
import { render } from '@testing-library/react'
import { PlatformIcon } from './PlatformIcon.js'

// These tests require codegen to have been run (pnpm codegen).
// The generated icons module is imported transitively via PlatformIcon.

describe('PlatformIcon', () => {
  it('renders null for unknown platform', () => {
    const { container } = render(<PlatformIcon platform="nonexistent" />)
    expect(container.innerHTML).toBe('')
  })

  it('renders an SVG for a known platform', () => {
    const { container } = render(<PlatformIcon platform="spotify" />)
    const svg = container.querySelector('svg')
    expect(svg).not.toBeNull()
    expect(svg?.getAttribute('width')).toBe('32')
    expect(svg?.getAttribute('height')).toBe('32')
  })

  it('applies custom size', () => {
    const { container } = render(<PlatformIcon platform="spotify" size={48} />)
    const svg = container.querySelector('svg')
    expect(svg?.getAttribute('width')).toBe('48')
  })

  it('does not add defs for square shape', () => {
    const { container } = render(<PlatformIcon platform="spotify" shape="square" />)
    const svg = container.querySelector('svg')
    // Not ':scope > defs' — jsdom returns null for that on SVG elements even
    // when the <defs> is a direct child, so the assertion would always pass.
    const defs = [...(svg?.children ?? [])].filter((c) => c.tagName === 'defs')
    expect(defs).toHaveLength(0)
  })

  it('adds defs for a non-square shape', () => {
    const { container } = render(<PlatformIcon platform="spotify" shape="superellipse" />)
    const svg = container.querySelector('svg')
    const defs = [...(svg?.children ?? [])].filter((c) => c.tagName === 'defs')
    expect(defs).toHaveLength(1)
  })

  it('adds defs with clipPath for superellipse shape', () => {
    const { container } = render(<PlatformIcon platform="spotify" shape="superellipse" />)
    const html = container.innerHTML
    expect(html).toContain('clipPath')
    expect(html).toContain('clip-path="url(#')
  })

  it('draws the specular rim on the rounded shapes by default', () => {
    for (const shape of ['superellipse', 'ios'] as const) {
      const { container } = render(<PlatformIcon platform="spotify" shape={shape} />)
      expect(
        container.querySelectorAll('radialGradient[id$="-rim-t"], radialGradient[id$="-rim-b"]'),
      ).toHaveLength(2)
      // Inside the clipped group, after the artwork.
      const clipped = container.querySelector('svg > g')!
      expect(clipped.lastElementChild?.querySelector('use')).not.toBeNull()
    }
  })

  it('omits the specular rim on request and on the square', () => {
    const plain = render(<PlatformIcon platform="spotify" specular={false} />)
    expect(plain.container.innerHTML).not.toContain('-rim-')
    const square = render(<PlatformIcon platform="spotify" shape="square" />)
    expect(square.container.innerHTML).not.toContain('-rim-')
  })

  it('draws the flat variant without glass effects or rim, whatever specular says', () => {
    for (const shape of ['superellipse', 'ios'] as const) {
      const flat = render(<PlatformIcon platform="youtube" shape={shape} variant="flat" specular />)
      expect(flat.container.innerHTML).not.toContain('-rim-')
      expect(flat.container.innerHTML).not.toMatch(/-specular-|<filter/)
      expect(flat.container.innerHTML).toContain('#FF0033')
    }
    const glass = render(<PlatformIcon platform="youtube" variant="glass" />)
    expect(glass.container.innerHTML).toContain('-rim-')
    expect(glass.container.querySelector('filter')).not.toBeNull()
  })

  it('keeps clip, rim, and artwork IDs local to each instance', () => {
    const { container } = render(
      <>
        <PlatformIcon platform="castro" />
        <PlatformIcon platform="castro" />
        <PlatformIcon platform="castro" shape="ios" />
        <PlatformIcon platform="castro" shape="square" variant="flat" />
      </>,
    )
    const ids = [...container.querySelectorAll('[id]')].map((element) => element.id)
    expect(ids.length).toBeGreaterThan(0)
    expect(new Set(ids).size).toBe(ids.length)
    for (const icon of container.children) {
      const localIds = new Set([...icon.querySelectorAll('[id]')].map((element) => element.id))
      for (const [, url, href] of icon.innerHTML.matchAll(/url\(#([^)]*)\)|href="#([^"]*)"/g)) {
        const ref = url ?? href
        expect(localIds.has(ref), ref).toBe(true)
      }
    }
  })

  it('sets aria-label by default', () => {
    const { container } = render(<PlatformIcon platform="spotify" />)
    const svg = container.querySelector('svg')
    expect(svg?.getAttribute('aria-label')).toBe('Spotify icon')
  })

  it('sets aria-hidden when decorative', () => {
    const { container } = render(<PlatformIcon platform="spotify" decorative />)
    const svg = container.querySelector('svg')
    expect(svg?.getAttribute('aria-hidden')).toBe('true')
  })
})
