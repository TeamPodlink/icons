import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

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
