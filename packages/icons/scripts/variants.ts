/**
 * The two variants of one flat source (`platforms/<id>/icon.svg`):
 *
 * - `glass` (the default): the artwork with the effects we add to approximate
 *   Liquid Glass — specular rims, material shadows, translucency fades, drawn
 *   refraction, plate fills fitted to glass renders.
 * - `flat`: the artwork without them.
 *
 * The source marks every added effect with one of three attributes (see
 * pipeline/README.md, "Glass and flat variants: the markers"):
 *
 * - `data-variant="glass"` — the element (and its subtree) is a glass effect;
 *   the flat variant drops it.
 * - `data-variant="flat"` — the element exists only for the flat variant (a
 *   brand fill that a glass-fitted one replaced); the glass variant drops it.
 * - `data-flat-<attr>="<value>"` — the flat variant sets `<attr>` to
 *   `<value>` on this element, or removes `<attr>` when the value is empty
 *   (a translucency mask or a shadow filter on artwork).
 *
 * Both variants strip the markers. The glass variant is otherwise the source
 * byte for byte; the flat variant also drops the defs its removals left
 * unreferenced. Plain string surgery, no DOM: untouched markup keeps its
 * bytes, so an unmarked source gives two identical variants.
 *
 * No runtime imports and erasable TypeScript only: pipeline/validate.mjs and
 * pipeline/figma-svg.test.mjs import this file directly under Node's type
 * stripping.
 */

export type SourceVariant = 'glass' | 'flat'

type Node = string | Element
interface Element {
  name: string
  open: string
  close: string
  children: Node[]
}

const RESOURCE_ELEMENTS = new Set([
  'linearGradient',
  'radialGradient',
  'mask',
  'filter',
  'clipPath',
  'pattern',
  'marker',
  'symbol',
])

function parse(svg: string): Node[] {
  const root: Element = { name: '#root', open: '', close: '', children: [] }
  const stack: Element[] = [root]
  let i = 0
  const top = () => stack[stack.length - 1]
  while (i < svg.length) {
    const lt = svg.indexOf('<', i)
    if (lt < 0) {
      top().children.push(svg.slice(i))
      break
    }
    if (lt > i) top().children.push(svg.slice(i, lt))
    const skipTo = (end: string) => {
      const j = svg.indexOf(end, lt)
      if (j < 0) throw new Error(`unterminated markup at ${lt}`)
      top().children.push(svg.slice(lt, j + end.length))
      i = j + end.length
    }
    if (svg.startsWith('<!--', lt)) skipTo('-->')
    else if (svg.startsWith('<![CDATA[', lt)) skipTo(']]>')
    else if (svg.startsWith('<?', lt)) skipTo('?>')
    else if (svg.startsWith('<!', lt)) skipTo('>')
    else {
      // A tag: scan to its '>' outside quoted attribute values.
      let j = lt + 1
      let quote = ''
      for (; j < svg.length; j++) {
        const c = svg[j]
        if (quote) {
          if (c === quote) quote = ''
        } else if (c === '"' || c === "'") quote = c
        else if (c === '>') break
      }
      if (j >= svg.length) throw new Error(`unterminated tag at ${lt}`)
      const tag = svg.slice(lt, j + 1)
      i = j + 1
      if (tag.startsWith('</')) {
        const el = stack.pop()
        if (!el || el === root) throw new Error(`unbalanced ${tag} at ${lt}`)
        el.close = tag
        continue
      }
      const name = /^<([^\s/>]+)/.exec(tag)?.[1] ?? ''
      const el: Element = { name, open: tag, close: '', children: [] }
      top().children.push(el)
      if (!tag.endsWith('/>')) stack.push(el)
    }
  }
  if (stack.length !== 1) throw new Error(`unclosed <${top().name}>`)
  return root.children
}

function serialize(nodes: Node[]): string {
  let out = ''
  for (const n of nodes) out += typeof n === 'string' ? n : n.open + serialize(n.children) + n.close
  return out
}

const ATTR = /\s([^\s=/>]+)\s*=\s*("[^"]*"|'[^']*')/g

function attrs(open: string): Map<string, string> {
  const m = new Map<string, string>()
  for (const [, name, quoted] of open.matchAll(ATTR)) m.set(name, quoted.slice(1, -1))
  return m
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function removeAttr(open: string, name: string): string {
  return open.replace(new RegExp(`\\s+${escape(name)}\\s*=\\s*("[^"]*"|'[^']*')`), '')
}

function setAttr(open: string, name: string, value: string): string {
  const re = new RegExp(`(\\s${escape(name)}\\s*=\\s*)("[^"]*"|'[^']*')`)
  if (re.test(open)) return open.replace(re, (_, lead) => `${lead}"${value}"`)
  const end = open.endsWith('/>') ? open.length - 2 : open.length - 1
  return `${open.slice(0, end)} ${name}="${value}"${open.slice(end)}`
}

const MARKER = /^data-(?:variant|flat-.+)$/

function stripMarkers(open: string): string {
  for (const name of attrs(open).keys()) if (MARKER.test(name)) open = removeAttr(open, name)
  return open
}

/** Every id the markup references through url(#…) or href="#…". */
function references(svg: string): Set<string> {
  const ids = new Set<string>()
  for (const m of svg.matchAll(/url\(\s*['"]?#([^)'"\s]+)['"]?\s*\)/g)) ids.add(m[1])
  for (const m of svg.matchAll(/\shref\s*=\s*["']#([^"']+)["']/g)) ids.add(m[1])
  return ids
}

function transform(nodes: Node[], variant: SourceVariant): Node[] {
  const drop = variant === 'glass' ? 'flat' : 'glass'
  const out: Node[] = []
  for (const n of nodes) {
    if (typeof n === 'string') {
      out.push(n)
      continue
    }
    const a = attrs(n.open)
    if (a.get('data-variant') === drop) continue
    let open = n.open
    if (variant === 'flat')
      for (const [name, value] of a) {
        if (!name.startsWith('data-flat-')) continue
        const target = name.slice('data-flat-'.length)
        open = value === '' ? removeAttr(open, target) : setAttr(open, target, value)
      }
    out.push({ ...n, open: stripMarkers(open), children: transform(n.children, variant) })
  }
  return out
}

/**
 * Drop resources (gradients, masks, filters, … and anything inside <defs>)
 * that the source referenced but the transformed markup no longer does.
 * Resources the source already left unreferenced are kept as they were.
 */
function pruneOrphans(nodes: Node[], wasReferenced: Set<string>): Node[] {
  for (;;) {
    const live = references(serialize(nodes))
    let removed = false
    const walk = (list: Node[], inDefs: boolean): Node[] =>
      list.flatMap((n) => {
        if (typeof n === 'string') return [n]
        const id = attrs(n.open).get('id')
        if (
          id &&
          wasReferenced.has(id) &&
          !live.has(id) &&
          (inDefs || RESOURCE_ELEMENTS.has(n.name))
        ) {
          removed = true
          return []
        }
        const children = walk(n.children, inDefs || n.name === 'defs')
        // A <defs> emptied by the pruning goes too.
        if (
          n.name === 'defs' &&
          n.children.some((c) => typeof c !== 'string') &&
          !children.some((c) => typeof c !== 'string')
        ) {
          removed = true
          return []
        }
        return [{ ...n, children }]
      })
    nodes = walk(nodes, false)
    if (!removed) return nodes
  }
}

/** The source as the given variant. */
export function sourceVariant(svg: string, variant: SourceVariant): string {
  if (!/\sdata-(?:variant|flat-)/.test(svg)) return svg
  const nodes = transform(parse(svg), variant)
  if (variant === 'glass') return serialize(nodes)
  return serialize(pruneOrphans(nodes, references(svg)))
}

/** True when the source carries any variant marker. */
export function hasVariantMarkers(svg: string): boolean {
  return /\sdata-(?:variant|flat-)[^\s=]*\s*=/.test(svg)
}
