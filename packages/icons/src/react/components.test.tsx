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
