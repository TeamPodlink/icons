import type { Platform, PlatformCategory } from './types.js'
import type { PlatformId } from '../generated/platform-ids.js'
import platformData from '../data/platforms.json'

const platformMap = new Map<string, Platform>()
const platformIdMap = new Map<string, PlatformId>()

// Lowercase letters and digits in any script, accents folded: `Claro Música`
// → `claromusica`, `Звук` → `звук`. Anything that normalizes to '' matches
// nothing.
function normalizePlatformInput(input: string): string {
  return input
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '')
}

function register(key: string, id: PlatformId) {
  if (key) platformIdMap.set(key, id)
}

// The catalog validator checks category IDs in the source metadata.
export const platforms = platformData.platforms as Platform[]

for (const p of platforms) {
  platformMap.set(p.id, p)
  register(normalizePlatformInput(p.id), p.id as PlatformId)

  for (const alias of p.aliases ?? []) {
    register(normalizePlatformInput(alias), p.id as PlatformId)
  }
}

export function resolvePlatformId(input: string): PlatformId | undefined {
  return platformIdMap.get(normalizePlatformInput(input))
}

export function getPlatform(id: string): Platform | undefined {
  const platformId = resolvePlatformId(id)
  return platformId ? platformMap.get(platformId) : undefined
}

export function getPlatformsByCategory(category: PlatformCategory): Platform[] {
  return platforms.filter((platform) => platform.categories.includes(category))
}
