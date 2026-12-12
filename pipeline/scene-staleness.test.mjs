import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { sourceVariant } from '../packages/icons/scripts/variants.ts'
import { compile } from './scene/compiler.ts'

test('reviewed strokes keep the artwork paint and fail on changed or duplicate source paths', () => {
  const path = '<path style="fill:url(#ink);" d="M1 2h4v2H1Z"/>'
  const key = createHash('sha256').update(path).digest('hex').slice(0, 16)
  const item = {
    kind: 'artwork', file: 'art.svg', idPrefix: 'art',
    roundStrokes: { [key]: { d: 'M2 3h2', width: 2 } },
  }
  const render = (body) => compile(
    { id: 'fixture', plate: '#fff', items: [item] }, {}, { key: '', deriverVersion: '' },
    { 'art.svg': `<svg><defs><linearGradient id="ink"/></defs><g opacity=".5">${body}</g></svg>` },
  )
  const untouched = '<path fill="#000" d="M3 4h6v1Z"/>'
  const svg = render(path + untouched)
  assert.ok(svg.includes('<g opacity=".5"><path fill="none" stroke="url(#art-ink)" stroke-width="2" stroke-linecap="round" d="M2 3h2"/>' + untouched))
  assert.throws(() => render(path.replace('h4', 'h5')), /stale stroke/)
  assert.throws(() => render(path + path), /ambiguous stroke/)
})

test('a stroked backdrop shades the ring and leaves its center open', (t) => {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'podlink-backdrop-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const dir = join(root, 'platforms', 'fixture')
  mkdirSync(dir, { recursive: true })
  cpSync(new URL('./scene', import.meta.url), join(root, 'pipeline', 'scene'), { recursive: true })
  symlinkSync(new URL('./specular-flat', import.meta.url), join(root, 'pipeline', 'specular-flat'), 'dir')
  symlinkSync(new URL('../node_modules', import.meta.url), join(root, 'node_modules'), 'dir')
  const disc = (id, r) => ({
    kind: 'layer', id, shapes: [{ circle: [16, 16, r], fill: '#fff' }],
    effects: { rim: { backdropRegions: ['ring'] } },
  })
  const ring = {
    kind: 'layer', id: 'back', transform: { scale: 2 },
    shapes: [{ id: 'ring', circle: [8, 8, 4], fill: 'none', stroke: { paint: '#f00', width: 1 } }],
  }
  const scene = { id: 'fixture', items: [ring, disc('hole', 3), disc('edge', 8.6)] }
  writeFileSync(join(dir, 'scene.ts'), 'export default ' + JSON.stringify(scene))
  const result = spawnSync(process.execPath, [join(root, 'pipeline/scene/derive.ts'), '--only', 'fixture'], { encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
  const { hole, edge } = JSON.parse(readFileSync(join(dir, 'derived.json'), 'utf8')).rims
  assert.ok(hole.shade.d)
  assert.equal(hole.shadeRegions, undefined)
  assert.ok(edge.shadeRegions.ring.d)
  assert.equal(edge.shade, undefined)
})

test('scene check detects stale imported rear-orbit paths with a current SVG and rim key', (t) => {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'podlink-scene-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const id = 'xiaoyuzhou'
  const platform = join(root, 'platforms', id)
  mkdirSync(platform, { recursive: true })
  cpSync(new URL('./scene', import.meta.url), join(root, 'pipeline', 'scene'), { recursive: true })
  for (const file of ['scene.ts', 'fit.json', 'derived.json', 'icon.svg']) {
    cpSync(new URL(`../platforms/${id}/${file}`, import.meta.url), join(platform, file))
  }
  const compile = (...args) => spawnSync(
    process.execPath, [join(root, 'pipeline', 'scene', 'compile.ts'), '--only', id, ...args],
    { encoding: 'utf8' },
  )
  const baseline = compile('--check')
  assert.equal(baseline.status, 0, baseline.stderr)
  assert.match(baseline.stdout, /1 scene source\(s\) up to date/)

  const scenePath = join(platform, 'scene.ts')
  const scene = readFileSync(scenePath, 'utf8')
  const edited = scene.replace('M674.6 271.16', 'M675.6 271.16')
  assert.notEqual(edited, scene)
  writeFileSync(scenePath, edited)
  const compiled = compile()
  assert.equal(compiled.status, 0, compiled.stderr)

  const checked = compile('--check')
  assert.equal(checked.status, 1)
  assert.match(checked.stderr, /derived paths\.rearOrbit\.refraction1 key stamp is stale/)
  assert.doesNotMatch(checked.stderr, /derived\.json key is stale|icon\.svg differs/)
})

test('a translucent edge reuses unfaded artwork and is removed from the flat SVG', () => {
  const layer = {
    kind: 'layer',
    id: 'glyph',
    shapes: [{ circle: [16, 16, 10], fill: '#fff' }],
    effects: { fade: true },
  }
  const scene = { id: 'fixture', plate: '#000', items: [layer] }
  const glyph = {
    fade: { y1: 6, y2: 26, stops: [[0, 1], [1, 0.6]] },
    translucentEdge: { sigma: 0.75, dy: 0.25, paint: '#ddd' },
  }
  const fit = { layers: { glyph } }
  const derived = { key: '', deriverVersion: '' }
  const baseline = compile(scene, fit, derived)
  layer.effects.translucentEdge = true
  const shaded = compile(scene, fit, derived)
  const glass = sourceVariant(shaded, 'glass')

  assert.match(glass, /<mask id="fixture-glyph-edge-mask"[^>]*>.*?<use href="#fixture-material-1-layer"/s)
  assert.match(glass, /<feComposite in="SourceAlpha" in2="shift" operator="out"\/>/)
  assert.equal(sourceVariant(shaded, 'flat'), sourceVariant(baseline, 'flat'))
})
