#!/usr/bin/env node
/**
 * Compile platform scene sources (scene.ts + fit.json + derived.json) into icon.svg.
 *
 * Usage:
 *   node pipeline/scene/compile.ts [--only <id>] [--check]
 *
 * Pure string assembly: never imports CanvasKit or @open-pencil/core.
 */

import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { compile } from './compiler.ts'
import { computeDerivedKey, computeDerivedPathKey, DERIVER_VERSION } from './key.ts'
import type { DerivedData, DerivedPath, FitData, Scene } from './types.ts'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const PLATFORMS_DIR = join(ROOT, 'platforms')
const KEY_STAMP_RE = /; key ([0-9a-f]{12,64})\)$/i

function collectDerivedPaths(derived: DerivedData): Array<{ label: string; entry: DerivedPath }> {
  const out: Array<{ label: string; entry: DerivedPath }> = []
  if (derived.paths) {
    for (const [name, entry] of Object.entries(derived.paths)) {
      out.push({ label: `paths.${name}`, entry })
    }
  }
  if (derived.rims) {
    for (const [layerId, rim] of Object.entries(derived.rims)) {
      if (rim.shade) out.push({ label: `rims.${layerId}.shade`, entry: rim.shade })
      if (rim.shadeRegions) {
        for (const [regionId, entry] of Object.entries(rim.shadeRegions)) {
          out.push({ label: `rims.${layerId}.shadeRegions.${regionId}`, entry })
        }
      }
      if (rim.light) {
        if (Array.isArray(rim.light)) {
          rim.light.forEach((entry, i) => out.push({ label: `rims.${layerId}.light[${i}]`, entry }))
        } else {
          out.push({ label: `rims.${layerId}.light`, entry: rim.light as DerivedPath })
        }
      }
    }
  }
  return out
}

function findInvalidStamps(scene: Scene, derived: DerivedData, rimKey: string): string[] {
  const pathKey = derived.paths ? computeDerivedPathKey(scene, derived, rimKey) : rimKey
  const invalid: string[] = []
  for (const { label, entry } of collectDerivedPaths(derived)) {
    const match = entry.source.match(KEY_STAMP_RE)
    if (!match) {
      if (/\(imported\b/.test(entry.source)) {
        invalid.push(`${scene.id}: derived ${label} is missing its imported geometry key stamp`)
      }
      continue
    }
    const expectedKey = label.startsWith('paths.') ? pathKey : rimKey
    const stamp = match[1].toLowerCase()
    if (!expectedKey.startsWith(stamp)) {
      invalid.push(
        `${scene.id}: derived ${label} key stamp is stale (got ${match[1]}, expected ${expectedKey.slice(0, stamp.length)})`,
      )
    }
  }
  return invalid
}

function parseArgs(argv: string[]) {
  let only: string | null = null
  let check = false
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--check') check = true
    else if (a === '--only') {
      only = argv[++i] ?? null
      if (!only) throw new Error('--only requires a platform id')
    } else {
      throw new Error(`unknown argument: ${a}`)
    }
  }
  return { only, check }
}

function discoverScenePlatforms(only: string | null): string[] {
  if (only) {
    const scenePath = join(PLATFORMS_DIR, only, 'scene.ts')
    if (!existsSync(scenePath)) {
      throw new Error(`platforms/${only}/scene.ts not found`)
    }
    return [only]
  }
  return readdirSync(PLATFORMS_DIR)
    .filter((name) => {
      if (name.startsWith('.') || name.startsWith('_')) return false
      const dir = join(PLATFORMS_DIR, name)
      return statSync(dir).isDirectory() && existsSync(join(dir, 'scene.ts'))
    })
    .sort()
}

export async function loadSceneInputs(id: string): Promise<{
  dir: string
  scene: Scene
  fit: FitData
  derived: DerivedData
  hasDerived: boolean
  assets: Record<string, string>
}> {
  const dir = join(PLATFORMS_DIR, id)
  const mod = (await import(pathToFileURL(join(dir, 'scene.ts')).href)) as { default: Scene }
  const scene = mod.default
  if (!scene || scene.id !== id) {
    throw new Error(`platforms/${id}/scene.ts: default export must have id="${id}"`)
  }
  const fitPath = join(dir, 'fit.json')
  const fit: FitData = existsSync(fitPath)
    ? (JSON.parse(readFileSync(fitPath, 'utf8')) as FitData)
    : {}
  const derivedPath = join(dir, 'derived.json')
  const hasDerived = existsSync(derivedPath)
  const derived: DerivedData = hasDerived
    ? (JSON.parse(readFileSync(derivedPath, 'utf8')) as DerivedData)
    : { key: '', deriverVersion: '' }
  const assets: Record<string, string> = {}
  for (const item of scene.items) {
    if (item.kind === 'artwork') assets[item.file] = readFileSync(join(dir, item.file), 'utf8')
  }
  return { dir, scene, fit, derived, hasDerived, assets }
}

async function main() {
  const { only, check } = parseArgs(process.argv.slice(2))
  const ids = discoverScenePlatforms(only)
  if (!ids.length) {
    console.log('No platforms with scene.ts found.')
    return
  }

  const errors: string[] = []

  for (const id of ids) {
    const { dir, scene, fit, derived, hasDerived, assets } = await loadSceneInputs(id)
    const expectedKey = computeDerivedKey(scene, fit, DERIVER_VERSION, derived)
    const keyStale = hasDerived && (derived.key !== expectedKey || derived.deriverVersion !== DERIVER_VERSION)
    const invalidStamps = hasDerived ? findInvalidStamps(scene, derived, expectedKey) : []
    const svg = compile(scene, fit, derived, assets)
    const outPath = join(dir, 'icon.svg')

    if (check) {
      if (keyStale) {
        errors.push(
          `${id}: derived.json key is stale (got ${derived.key.slice(0, 12) || '<empty>'}, expected ${expectedKey.slice(0, 12)}) — run \`node pipeline/scene/derive.ts --only ${id}\``,
        )
      }
      errors.push(...invalidStamps)
      if (!existsSync(outPath)) {
        errors.push(`${id}: icon.svg is missing — run \`node pipeline/scene/compile.ts --only ${id}\``)
      } else {
        const current = readFileSync(outPath, 'utf8')
        if (current !== svg) {
          errors.push(
            `${id}: icon.svg differs from compiled output (${current.length} B vs ${svg.length} B) — run \`node pipeline/scene/compile.ts --only ${id}\``,
          )
        }
      }
    } else {
      if (keyStale) {
        console.warn(
          `warn: ${id}/derived.json key is stale (got ${derived.key.slice(0, 12)}, expected ${expectedKey.slice(0, 12)})`,
        )
      }
      for (const s of invalidStamps) console.warn(`warn: ${s}`)
      writeFileSync(outPath, svg)
      console.log(`compiled ${id} → platforms/${id}/icon.svg (${Buffer.byteLength(svg)} B)`)
    }
  }

  if (check) {
    if (errors.length) {
      console.error(`✗ ${errors.length} scene check failure(s):`)
      for (const e of errors) console.error('  - ' + e)
      process.exit(1)
    }
    console.log(`✓ ${ids.length} scene source(s) up to date (${ids.join(', ')})`)
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err)
    process.exit(1)
  })
}
