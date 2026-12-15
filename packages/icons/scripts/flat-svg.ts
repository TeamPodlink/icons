import { createHash } from 'node:crypto'
import { DOMParser, XMLSerializer, type Element } from '@xmldom/xmldom'
import svgpath from 'svgpath'
import { flatProfiles } from './flat-profiles.js'
import { references } from './variants.js'

export function flatSourceHash(svg: string): string {
  const source = svg
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/>\s+</g, '><')
    .trim()
  return createHash('sha256').update(source).digest('hex').slice(0, 16)
}

const inherited = new Set(['fill', 'fill-rule', 'stroke', 'stroke-width', 'stroke-linecap'])
const paint = new Set(['fill', 'stroke', 'stop-color', 'flood-color'])

function sameAttributes(a: Element, b: Element, except?: string) {
  return (
    a.attributes.length === b.attributes.length &&
    Array.from(a.attributes).every(
      ({ name, value }) => name === except || b.getAttribute(name) === value,
    )
  )
}

function simplifyGradient(el: Element) {
  const href = el.getAttribute('href') ?? el.getAttribute('xlink:href')
  if (href) {
    const owner = el.ownerDocument!.getElementById(href.slice(1))
    if (owner?.tagName !== el.tagName) return
    for (const key of ['gradientUnits', 'cx', 'cy', 'r', 'x1', 'x2', 'y1', 'y2']) {
      if (el.hasAttribute(key) && el.getAttribute(key) === owner.getAttribute(key))
        el.removeAttribute(key)
    }
  } else if (el.tagName === 'linearGradient') {
    for (const key of ['x1', 'y1', 'y2']) if (el.getAttribute(key) === '0') el.removeAttribute(key)
  } else if (el.getAttribute('gradientUnits') !== 'userSpaceOnUse') {
    for (const key of ['cx', 'cy', 'r']) if (el.getAttribute(key) === '.5') el.removeAttribute(key)
  }
}

function cleanMarkup(svg: string, root: Element) {
  const used = references(svg)
  const nodes = Array.from(root.getElementsByTagName('*'))
  for (const el of nodes) {
    if (el.hasAttribute('id') && !used.has(el.getAttribute('id')!)) el.removeAttribute('id')
    if (el.tagName === 'linearGradient' || el.tagName === 'radialGradient') simplifyGradient(el)
    for (const { name, value } of Array.from(el.attributes)) {
      if (paint.has(name) && /^#([\da-f])\1([\da-f])\2([\da-f])\3$/i.test(value)) {
        el.setAttribute(name, '#' + value[1] + value[3] + value[5])
      }
    }
    if (el.hasAttribute('clip-rule')) {
      let ancestor: Element | null = el
      while (ancestor && ancestor.tagName !== 'clipPath' && !ancestor.hasAttribute('id'))
        ancestor = ancestor.parentElement
      if (!ancestor) el.removeAttribute('clip-rule')
    }
  }
  // Remove empty wrappers inside out. Never merge groups with compositing
  // attributes such as opacity, filters, clips or masks.
  for (const el of nodes.reverse()) {
    if (el.tagName !== 'g') continue
    const parent = el.parentNode!
    if (
      !el.attributes.length ||
      (!el.firstChild && !el.hasAttribute('id') && !el.hasAttribute('filter'))
    ) {
      while (el.firstChild) parent.insertBefore(el.firstChild, el)
      parent.removeChild(el)
    }
  }
  for (const parent of [root, ...nodes]) {
    let prev: Element | undefined
    for (const child of Array.from(parent.children)) {
      if (
        child.tagName === 'g' &&
        prev?.tagName === 'g' &&
        sameAttributes(prev, child) &&
        Array.from(child.attributes).every((a) => inherited.has(a.name) || a.name === 'transform')
      ) {
        while (child.firstChild) prev.appendChild(child.firstChild)
        parent.removeChild(child)
      } else prev = child
    }
  }
}

function joinPaths(group: Element) {
  let previous: Element | undefined
  for (const el of Array.from(group.children)) {
    if (
      el.tagName !== 'path' ||
      el.hasAttribute('id') ||
      Array.from(el.attributes).some((a) => a.value.includes('url('))
    ) {
      previous = undefined
      continue
    }
    const d = el.getAttribute('d') ?? ''
    // A subsequent relative moveto would be relative to the previous path.
    // An implicit run of relative lineto pairs must stay relative as well.
    if (
      previous &&
      sameAttributes(previous, el, 'd') &&
      /^(?:M|m[-.\d]+[ ,]+[-.\d]+[a-zA-Z])/.test(d)
    ) {
      previous.setAttribute('d', previous.getAttribute('d') + 'M' + d.slice(1))
      group.removeChild(el)
    } else previous = el
  }
}

function shortenPath(d: string, decimals: number, pack: (d: string) => string) {
  if (d.length < 16) return d
  let best = d
  const path = svgpath(d)
  if ('err' in path && path.err) return d
  for (const candidate of [path, svgpath.from(path).rel(), svgpath.from(path).abs()]) {
    const alt = pack(candidate.round(decimals).toString())
    if (alt.length < best.length) best = alt
  }
  return best
}

function sharePaint(group: Element, nodes: Element[], keys: string[]) {
  for (const k of keys) {
    const value = nodes[0]?.getAttribute(k)
    if (!value || !nodes.every((e) => e.getAttribute(k) === value)) continue
    group.setAttribute(k, value)
    for (const e of nodes) e.removeAttribute(k)
  }
}

// Both earcups use the same placement on every component of that side.
function groupEarcups(root: Element) {
  const groups = new Map<string, Element>()
  for (const el of Array.from(root.getElementsByTagName('*'))) {
    const tr = el.getAttribute('transform')
    const prefix = tr?.match(/^translate\([^)]+\) scale\([^)]+\)/)?.[0]
    if (!prefix || !tr || el.getAttribute('fill') !== '#4d4d4d') continue
    let group = groups.get(prefix)
    if (!group) {
      group = root.ownerDocument!.createElementNS(root.namespaceURI, 'g')
      group.setAttribute('fill', '#4d4d4d')
      group.setAttribute('transform', prefix)
      el.parentNode!.insertBefore(group, el)
      groups.set(prefix, group)
    }
    group.appendChild(el)
    el.removeAttribute('fill')
    el.removeAttribute('transform')
    const tail = tr.slice(prefix.length).trim()
    if (tail && !(['rect', 'circle'].includes(el.tagName) && tail.startsWith('rotate(-180 ')))
      el.setAttribute('transform', tail)
  }
}

function compactBars(root: Element) {
  const group = root.getElementsByTagName('g')[0]
  sharePaint(group, Array.from(group.children), ['fill', 'stroke-width', 'stroke-linecap'])
  for (const el of Array.from(group.children)) {
    el.setAttribute('d', el.getAttribute('d')!.replace(/^M([\d.]+) ([\d.]+)L\1 /, 'M$1 $2V'))
  }
  for (const el of [group, ...Array.from(root.getElementsByTagName('linearGradient'))]) {
    for (const { name, value } of Array.from(el.attributes)) {
      if (/^(?:[xy][12]|transform)$/.test(name)) {
        el.setAttribute(
          name,
          value.replace(/-?\d*\.\d{6,}/g, (n) =>
            String(+Number(n).toFixed(name === 'transform' ? 6 : 3)).replace(/^(-?)0\./, '$1.'),
          ),
        )
      }
    }
  }
}

export function compactFlatArtwork(
  svg: string,
  source: string,
  platform: string,
  pack: (d: string) => string,
) {
  if (/<(?:style|animate\w*|set|script)\b|\s(?:class|aria-\S+)=/.test(svg)) return svg
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml')
  const root = doc.documentElement!
  cleanMarkup(svg, root)
  const profile = flatProfiles[platform]
  if (profile && profile.hash === flatSourceHash(source)) {
    if (platform === 'brink') compactBars(root)
    if (platform === 'wherever') groupEarcups(root)
    const walk = (el: Element) => {
      if (el.tagName === 'clipPath' || el.tagName === 'mask') return
      if (profile.join && (el === root || el.tagName === 'g')) joinPaths(el)
      if (el.tagName === 'path' && profile.decimals !== undefined && el.hasAttribute('d')) {
        el.setAttribute('d', shortenPath(el.getAttribute('d')!, profile.decimals, pack))
      }
      for (const child of Array.from(el.children)) walk(child)
    }
    walk(root)
  }
  return new XMLSerializer().serializeToString(root)
}
