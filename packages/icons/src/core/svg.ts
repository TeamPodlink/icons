/**
 * Extract inner content from an SVG string (everything between <svg> tags)
 */
export function extractSvgContent(svg: string): string {
  svg = svg.replace(/<\?xml[^>]*\?>/g, '')
  const m = svg.match(/<svg[^>]*>([\s\S]*)<\/svg>/i)
  if (!m) throw new Error('Invalid SVG: no <svg> element found')
  return m[1].trim()
}

/**
 * Extract viewBox attribute from an SVG string.
 * Returns '0 0 32 32' with a warning if no viewBox is found.
 */
export function extractViewBox(svg: string): string {
  const m = svg.match(/viewBox=["']([^"']+)["']/)
  if (!m) {
    console.warn('[@podlink/icons] SVG is missing a viewBox attribute, defaulting to "0 0 32 32".')
    return '0 0 32 32'
  }
  return m[1]
}

/**
 * Prefix all IDs in SVG content to avoid collisions when embedding multiple icons
 */
export function prefixIds(content: string, prefix: string): string {
  const ids = new Set<string>()
  for (const m of content.matchAll(/id="([^"]+)"/g)) ids.add(m[1])

  let result = content
  for (const id of ids) {
    const pid = `${prefix}_${id}`
    result = result.split(`id="${id}"`).join(`id="${pid}"`)
    result = result.split(`url(#${id})`).join(`url(#${pid})`)
    result = result.split(`href="#${id}"`).join(`href="#${pid}"`)
    result = result.split(`xlink:href="#${id}"`).join(`xlink:href="#${pid}"`)
  }
  return result
}

const ID_ATTRIBUTE = /(\sid\s*=\s*)(["'])([^"']+)\2/g

/** Rewrite IDs and local references in serialized icon artwork. */
export function rewriteSvgIds(content: string, rename: (id: string) => string): string {
  return content
    .replace(ID_ATTRIBUTE, (_, attr, quote, id) => `${attr}${quote}${rename(id)}${quote}`)
    .replace(
      /(\s(?:xlink:)?href\s*=\s*)(["'])#([^"']+)\2/g,
      (_, attr, quote, id) => `${attr}${quote}#${rename(id)}${quote}`,
    )
    .replace(
      /(url\(\s*(?:["']|&quot;|&apos;)?#)([^)'"\s&]+)(?=(?:["']|&quot;|&apos;)?\s*\))/g,
      (_, start, id) => start + rename(id),
    )
}

/** Assign short, deterministic local IDs within the caller's namespace. */
export function compactSvgIds(content: string, prefix: string): string {
  const ids = new Map<string, string>()
  for (const [, , , id] of content.matchAll(ID_ATTRIBUTE)) {
    if (!ids.has(id)) ids.set(id, `${prefix}${ids.size + 1}`)
  }
  return rewriteSvgIds(content, (id) => ids.get(id) ?? id)
}

/**
 * Extract the root fill attribute from an SVG string
 */
export function extractRootFill(svg: string): string | null {
  const m = svg.match(/<svg[^>]*\sfill=["']([^"']+)["']/)
  return m ? m[1] : null
}

/**
 * Minify SVG string by removing unnecessary whitespace
 */
export function minifySvg(svg: string): string {
  return svg
    .replace(/\n\s*/g, '')
    .replace(/>\s+</g, '><')
    .replace(/\s{2,}/g, ' ')
    .trim()
}
