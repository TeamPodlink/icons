import { createHash } from 'node:crypto'
import type { FitData, Scene } from './types.ts'

/** Bump when derive.ts geometry generation changes. */
export const DERIVER_VERSION = 'scene-derive-v1'

/** Deterministic JSON serialization with sorted object keys. */
export function canonicalize(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return '[' + value.map((v) => (v === undefined ? 'null' : canonicalize(v))).join(',') + ']'
  const obj = value as Record<string, unknown>
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort()
  return '{' + keys.map((k) => `${JSON.stringify(k)}:${canonicalize(obj[k])}`).join(',') + '}'
}

/** Content-addressed lock key covering scene data, fit.json, and deriver version. */
export function computeDerivedKey(
  scene: Scene,
  fit: FitData,
  deriverVersion: string = DERIVER_VERSION,
): string {
  return createHash('sha256')
    .update(canonicalize({ deriverVersion, scene, fit }))
    .digest('hex')
}
