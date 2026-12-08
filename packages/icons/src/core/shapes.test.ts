import { describe, it, expect } from 'vitest'
import { shapes } from './shapes.js'

describe('shapes', () => {
  describe('superellipse', () => {
    it('returns precomputed path for size 32', () => {
      const path = shapes.superellipse.svgPath(32)
      expect(path).toBe('M16 0C30.545 0 32 1.455 32 16S30.545 32 16 32S0 30.545 0 16S1.455 0 16 0Z')
    })

    it('returns precomputed path for size 24', () => {
      const path = shapes.superellipse.svgPath(24)
      expect(path).toBe('M12 0C22.909 0 24 1.091 24 12S22.909 24 12 24S0 22.909 0 12S1.091 0 12 0Z')
    })

    it('returns precomputed path for size 48', () => {
      const path = shapes.superellipse.svgPath(48)
      expect(path).toBe('M24 0C45.817 0 48 2.183 48 24S45.817 48 24 48S0 45.817 0 24S2.183 0 24 0Z')
    })

    it('returns precomputed path for size 64', () => {
      const path = shapes.superellipse.svgPath(64)
      expect(path).toBe('M32 0C61.09 0 64 2.91 64 32S61.09 64 32 64S0 61.09 0 32S2.91 0 32 0Z')
    })

    it('generates path for non-precomputed size', () => {
      const path = shapes.superellipse.svgPath(40)
      expect(path).toContain('M20 0')
      expect(path).toContain('C')
      expect(path).toContain('S')
    })

    it('generates clipPath XML', () => {
      const clip = shapes.superellipse.clipPath(32)
      expect(clip).toContain('<clipPath')
      expect(clip).toContain('</clipPath>')
    })
  })

  describe('square', () => {
    it('returns rect path for given size', () => {
      const path = shapes.square.svgPath(32)
      expect(path).toBe('M0 0h32v32H0z')
    })

    it('generates clipPath with rect element', () => {
      const clip = shapes.square.clipPath(32)
      expect(clip).toContain('<rect')
      expect(clip).toContain('width="32"')
    })
  })

  describe('ios', () => {
    it.each([24, 32, 48, 64, 37.5])('closes and spans the %s-unit canvas', (size) => {
      const path = shapes.ios.svgPath(size)
      const coordinates = path.match(/[\d.]+/g)!.map(Number)
      const ends = Array.from(path.matchAll(/[CS]([\d. ]+)/g), ([, values]) =>
        values.split(' ').slice(-2).map(Number),
      )
      const xs = ends.map(([x]) => x)
      const ys = ends.map(([, y]) => y)
      expect(path.endsWith('Z')).toBe(true)
      expect(coordinates.every((value) => value >= 0 && value <= size)).toBe(true)
      expect([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)])
        .toEqual([0, 0, size, size])
    })

    it('follows the measured ictool corner contour', () => {
      // 50%-alpha crossings from the Apple Podcasts master, in 1024px units.
      const contour = [
        [79.5, 76.241], [95.5, 61.612], [125.5, 39.971], [160.5, 22.903],
        [195.5, 12.053], [220.5, 7.230], [258.5, 3.141], [286.5, 1.864],
        [315.5, 0.592],
      ]
      const [, start, cubic, smooth] = shapes.ios.svgPath(32).match(/H([^C]+)C([^S]+)S([^S]+)/)!
      const [x1, y1, x2, y2, x3, y3] = cubic.split(' ').map(Number)
      const [x4, y4, x5, y5] = smooth.split(' ').map(Number)
      const curves = [
        [[Number(start), 0], [x1, y1], [x2, y2], [x3, y3]],
        [[x3, y3], [2 * x3 - x2, 2 * y3 - y2], [x4, y4], [x5, y5]],
      ]
      const samples = curves.flatMap((points) => Array.from({ length: 1025 }, (_, index) => {
        const t = index / 1024
        const u = 1 - t
        const weights = [u ** 3, 3 * u ** 2 * t, 3 * u * t ** 2, t ** 3]
        const x = points.reduce((sum, point, i) => sum + point[0] * weights[i], 0)
        const y = points.reduce((sum, point, i) => sum + point[1] * weights[i], 0)
        return [1024 - 32 * x, 32 * y]
      }))
      for (const [x, y] of contour) {
        const nearest = Math.min(...samples.map(([sx, sy]) => Math.hypot(x - sx, y - sy)))
        expect(nearest).toBeLessThan(0.4)
      }
    })
  })
})
