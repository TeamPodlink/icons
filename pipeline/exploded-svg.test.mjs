import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DOMParser } from '@xmldom/xmldom'
import { splitSvgLayers } from '../apps/web/lib/exploded-svg.ts'

const parse = (body) => new DOMParser().parseFromString(
  `<svg xmlns="http://www.w3.org/2000/svg">${body}</svg>`, 'image/svg+xml'
).documentElement

test('exploded layers preserve paint order, inherited paint, transforms and effect references', () => {
  const svg = parse(`
    <mask id="mask"><rect width="32" height="32"/></mask>
    <g mask="url(#mask)">
      <defs><path id="arc" d="M1 2h8"/><filter id="blur"><feGaussianBlur/></filter></defs>
      <g opacity="0"><path d="M0 2h9"/></g>
      <rect display="none"/>
      <use href="#art" filter="url(#blur)"/>
      <g id="art" transform="scale(2)" fill="none" stroke="red">
        <path id="line" d="M1 2h3"/>
        <use href="#arc"/>
      </g>
    </g>
  `)
  const original = svg.toString()
  const layers = splitSvgLayers(svg)
  assert.deepEqual(layers.map((l) => l.label), ['Shadow', 'Stroke', 'Use'])
  assert.equal(svg.toString(), original)
  assert.match(layers[0].element.toString(), /href="#art" filter="url\(#blur\)"/)
  assert.match(layers[1].element.toString(), /mask="url\(#mask\)"/)
  assert.match(layers[1].element.toString(), /transform="scale\(2\)" fill="none" stroke="red"/)
  assert.match(layers[2].element.toString(), /href="#arc"/)
  for (const { element } of layers) assert.doesNotMatch(element.toString(), / id=|<defs|<mask/)
})

test('flat YouTube keeps the masked background, button and triangle in paint order', () => {
  const svg = parse(`
    <mask id="outer"><path d="M16 0Q32 0 32 16Z"/></mask>
    <g mask="url(#outer)">
      <path fill="#fff" d="M0 0h32v32H0z"/>
      <g id="mark">
        <path fill="#FF0033" d="M4 8h24v16H4z"/>
        <g><path fill="#fff" d="M14 20v-8l6 4z"/></g>
      </g>
    </g>
  `)
  const layers = splitSvgLayers(svg)
  assert.deepEqual(layers.map((l) => l.label), ['Path', 'Path', 'Path'])
  assert.deepEqual(layers.map(({ element }) => element.getElementsByTagName('path')[0].getAttribute('d')),
    ['M0 0h32v32H0z', 'M4 8h24v16H4z', 'M14 20v-8l6 4z'])
  for (const { element } of layers) {
    assert.equal(element.firstChild.getAttribute('mask'), 'url(#outer)')
    assert.equal(element.getElementsByTagName('path').length, 1)
  }
})

test('dense groups keep every painted shape and skip clip definitions', () => {
  const svg = parse(`
    <clipPath id="fan"><circle r="10"/></clipPath>
    <g clip-path="url(#fan)">${'<path fill="#fff"/>'.repeat(34)}</g>
    <use href="#icon_r"/>
  `)
  const layers = splitSvgLayers(svg)
  assert.equal(layers.length, 35)
  assert.equal(layers.at(-1).label, 'Rim')
  assert.match(layers[33].element.toString(), /clip-path="url\(#fan\)"/)
})

test('shared effects wrap combined paint once and can be split into their inputs', () => {
  const svg = parse(`
    <mask id="plate"><path d="M0 0h32v32z"/></mask>
    <g mask="url(#plate)">
      <rect fill="blue"/>
      <g id="art" filter="url(#shadow)" transform="scale(2)">
        <g clip-path="url(#outline)">
          <path id="one" fill="red"/>
          <path fill="green" opacity=".4"/>
        </g>
        <g opacity="0"><circle/></g>
      </g>
      <use href="#art"/>
    </g>
  `)
  const original = svg.toString()
  const planes = splitSvgLayers(svg)
  assert.deepEqual(planes.map(({ first, last, label }) => [first, last, label]), [
    [1, 1, 'Rect'], [2, 3, 'Filter'], [4, 4, 'Use'],
  ])
  const combined = planes[1].element.toString()
  assert.equal(combined.match(/filter=/g).length, 1)
  assert.match(combined, /<g clip-path="url\(#outline\)"><path fill="red"\/><path fill="green" opacity=".4"\/><\/g>/)
  assert.doesNotMatch(combined, / id=|<circle/)
  const split = splitSvgLayers(svg, false)
  assert.deepEqual(split.map(({ first, last }) => [first, last]), [[1, 1], [2, 2], [3, 3], [4, 4]])
  for (const { element } of split.slice(1, 3)) {
    assert.match(element.toString(), /mask="url\(#plate\)"/)
    assert.match(element.toString(), /transform="scale\(2\)"/)
    assert.match(element.toString(), /clip-path="url\(#outline\)"/)
    assert.doesNotMatch(element.toString(), /filter=/)
  }
  assert.match(split[2].element.toString(), /opacity=".4"/)
  assert.equal(svg.toString(), original)
})

test('nested masks and opacity apply to siblings together and single paints retain their effects', () => {
  const svg = parse(`
    <g mask="url(#fade)">
      <g opacity=".9"><path/><path/></g>
      <path/>
    </g>
    <g filter="url(#blur)"><circle/></g>
    <g opacity=".5"><rect/><rect/></g>
  `)
  const grouped = splitSvgLayers(svg)
  assert.deepEqual(grouped.map((l) => l.label), ['Mask', 'Circle', 'Opacity'])
  assert.match(grouped[0].element.toString(), /mask="url\(#fade\)"><g opacity=".9">/)
  const split = splitSvgLayers(svg, false)
  assert.equal(split.length, 6)
  for (const { element } of split) assert.doesNotMatch(element.toString(), /opacity=|mask=/)
  assert.match(split[3].element.toString(), /filter="url\(#blur\)"/)
})
