import { describe, expect, it } from 'vitest'
import { serializeArtwork } from './serialize-svg.js'

const svg = (content: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 32 32">${content}</svg>`

const linear = (stops: string, attrs = '') => `<linearGradient${attrs}>${stops}</linearGradient>`
const glass = (content: string) => svg(`${content}<rect opacity="0" data-variant="glass"/>`)
const stopCount = (content: string) => content.match(/<stop\b/g)?.length ?? 0

describe('nearly solid gradients', () => {
  const stops = '<stop stop-color="#102030"/><stop offset="1" stop-color="#182837"/>'
  const ramp = linear(stops, ' id="ramp"')
  const rect = '<rect fill="url(#ramp)"/>'

  it.each(['flat', 'glass'] as const)(
    'replaces direct %s paints at the eight-level limit',
    (variant) => {
      const source = svg(`<defs>${ramp}</defs>${rect}<path stroke='url(#ramp)'/>`)
      const { content } = serializeArtwork(source, 't_', variant)
      expect(content).toBe(`<rect fill="#142434"/><path stroke='#142434'/>`)
    },
  )

  it('compacts midpoint hex and only removes the matching definition', () => {
    const nearWhite = linear(
      '<stop stop-color="white"/><stop offset="1" stop-color="#fefefe"/>',
      ' id="a"',
    )
    const source = svg(`<defs>${nearWhite}${ramp}</defs><rect fill="url(#a)"/>`)
    const { content } = serializeArtwork(source, 't_', 'glass')
    expect(content).toContain('<rect fill="#fff"/>')
    expect(stopCount(content)).toBe(2)
  })

  it.each([
    ramp.replace('#182837', '#192837'),
    ramp.replace('offset="1"', 'offset="1" stop-opacity=".9"'),
    ramp.replace('#102030', 'currentColor'),
    ramp.replace('#102030', 'color(display-p3 .1 .2 .3)'),
    ramp.replace('<stop ', '<stop id="start" '),
    ramp.replace('<stop ', '<stop stop-color="#fff"/><stop '),
    ramp.replace('id="ramp"', 'id="ramp" color-interpolation="linearRGB"'),
    ramp.replace(/linearGradient/g, 'radialGradient'),
  ])('retains unsupported stops or gradients in %s', (definition) => {
    const source = svg(`<defs>${definition}</defs>${rect}`)
    expect(serializeArtwork(source, 't_', 'flat').content).toContain('fill="url(#t_1)"')
  })

  it.each([
    '<mask id="m"><rect fill="url(#ramp)"/></mask>',
    '<linearGradient id="other" href="#ramp"/>',
    '<linearGradient id="other" xlink:href="#ramp"/>',
    '<path fill="url(#ramp) red"/>',
    '<path style="stroke:url(#ramp)"/>',
    `<path stroke="url('#ramp')"/>`,
    '<style>stop { stop-opacity: .5 }</style>',
    '<animate attributeName="fill" values="red;blue"/>',
  ])('keeps the definition when also used with %s', (extra) => {
    const source = svg(`<defs>${ramp}</defs>${rect}${extra}`)
    const { content } = serializeArtwork(source, 't_', 'flat')
    expect(stopCount(content)).toBe(2)
    expect(content).toContain('fill="url(#t_1)"')
  })
})

describe('gradient stop reduction', () => {
  const ramp =
    '<stop stop-opacity="0"/>' +
    '<stop offset=".25" stop-color="#23405A" stop-opacity=".25"/>' +
    '<stop offset="50%" stop-color="rgb(70,128,180)" stop-opacity=".5"/>' +
    '<stop offset=".75" stop-color="#7394be" stop-opacity=".75"/>' +
    '<stop offset="1" stop-color="#a0a8c8"/>'

  it.each(['linearGradient', 'radialGradient'])(
    'reduces a %s after a self-closing template',
    (tag) => {
      const source = glass(`<defs>
      <${tag} id="template" href="#ramp"/>
      <${tag} id="ramp">${ramp}</${tag}>
    </defs><rect fill="url(#template)"/>`)

      const { content } = serializeArtwork(source, 't_', 'glass')
      expect(content).toContain(`<${tag} id="t_1" href="#t_2"/>`)
      expect(content).toContain(
        `<${tag} id="t_2"><stop stop-opacity="0"/>` +
          '<stop offset="50%" stop-color="#4680b4" stop-opacity=".5"/>' +
          `<stop offset="1" stop-color="#a0a8c8"/></${tag}>`,
      )
      expect(stopCount(serializeArtwork(source, 't_', 'flat').content)).toBe(5)
    },
  )

  it('keeps stops at full precision in shared artwork', () => {
    expect(stopCount(serializeArtwork(svg(linear(ramp)), 't_', 'glass').content)).toBe(5)
  })

  it('uses clamped offsets and opacities and accepts mixed sRGB spellings', () => {
    const content = linear(
      '<stop offset="-10%" stop-color="BLACK" stop-opacity="-.5"/>' +
        '<stop offset="20%" stop-color="#333" stop-opacity="20%"/>' +
        '<stop offset="80%" stop-color="Rgb(204, 204, 204)" stop-opacity=".8"/>' +
        '<stop offset="1.25" stop-color="WHITE" stop-opacity="150%"/>',
    )
    expect(serializeArtwork(glass(content), 't_', 'glass').content).toContain(
      linear(
        '<stop offset="-10%" stop-color="BLACK" stop-opacity="-.5"/>' +
          '<stop offset="1.25" stop-color="WHITE" stop-opacity="150%"/>',
      ),
    )
  })

  it('allows an error of exactly 1/255', () => {
    const stops =
      '<stop></stop><stop offset=".01" stop-color="#010000"/><stop offset=".02"/><stop offset="1"/>'
    expect(stopCount(serializeArtwork(glass(linear(stops)), 't_', 'glass').content)).toBe(2)
  })

  it('keeps a small color deviation that affects a large part of the rasterized ramp', () => {
    const stops =
      '<stop/><stop offset=".25" stop-color="#010000"/><stop offset=".75"/><stop offset="1"/>'
    const { content } = serializeArtwork(glass(linear(stops)), 't_', 'glass')
    expect(content).toContain('<stop offset=".25" stop-color="#010000"/>')
  })

  it.each([
    ['red', 'stop-color="#080000"'],
    ['green', 'stop-color="#000800"'],
    ['blue', 'stop-color="#000008"'],
    ['alpha', 'stop-opacity=".96"'],
  ])('keeps every stop when removing one exceeds 1/255 in %s', (_, attribute) => {
    const stops = `<stop/><stop offset=".25" ${attribute}/><stop offset=".75"/><stop offset="1"/>`
    expect(stopCount(serializeArtwork(glass(linear(stops)), 't_', 'glass').content)).toBe(4)
  })

  it.each([
    ['wide-gamut colors', '<stop offset=".25" stop-color="color(display-p3 0 0 0)"/>'],
    ['other named colors', '<stop offset=".25" stop-color="navy"/>'],
    ['a style attribute', '<stop offset=".25" style="stop-color:black;stop-opacity:1"/>'],
    ['a single-property style', '<stop offset=".25" style = "stop-color: black"/>'],
    ['a non-finite offset', '<stop offset="1e999"/>'],
    ['a non-finite opacity', '<stop offset=".25" stop-opacity="NaN"/>'],
    ['decreasing offsets', '<stop offset=".9"/>'],
    ['non-stop content', '<stop offset=".25"/><animate attributeName="x1"/>'],
  ])('keeps gradients with %s', (_, inner) => {
    const content = linear(`<stop/>${inner}<stop offset=".75"/><stop offset="1"/>`)
    expect(stopCount(serializeArtwork(glass(content), 't_', 'glass').content)).toBe(4)
  })

  it.each(['href', 'xlink:href'])('keeps a gradient with %s and its own stops', (attr) => {
    const definition = '<linearGradient id="base"><stop/></linearGradient>'
    const content = definition + linear(ramp, ` ${attr} = "#base"`)
    const output = serializeArtwork(glass(content), 't_', 'glass').content
    expect(output).toContain(`${attr} = "#t_1"`)
    expect(stopCount(output)).toBe(6)
  })

  it('keeps gradients with fewer than four stops', () => {
    const content = linear('<stop/><stop offset=".5"/><stop offset="1"/>')
    expect(serializeArtwork(glass(content), 't_', 'glass').content).toContain(content)
  })
})

it('skips self-closing luminance gradients and converts a dedicated white gradient', () => {
  const whiteStops =
    '<stop stop-color="#fff"/><stop offset="1" stop-color="WHITE" stop-opacity="0"/>'
  const source = svg(`<defs>
    <linearGradient id="empty"/>
    ${linear(whiteStops, ' id="paint"')}
    ${linear(whiteStops, ' id="fade"')}
    <mask id="emptyMask"><rect fill="url(#empty)"/></mask>
    <mask id="fadeMask"><rect fill="url(#fade)"/></mask>
  </defs><rect fill="url(#paint)" mask="url(#emptyMask)"/><rect mask="url(#fadeMask)"/>`)

  const { content } = serializeArtwork(source, 't_', 'flat')
  expect(content).toContain('<linearGradient id="t_1"/>')
  expect(content).toContain(linear(whiteStops, ' id="t_2"'))
  expect(content).toContain(linear('<stop/><stop offset="1" stop-opacity="0"/>', ' id="t_3"'))
  expect(content).toContain('<mask id="t_4"><rect fill="url(#t_1)"/></mask>')
  expect(content).toContain(
    '<mask style="mask-type:alpha" id="t_5"><rect fill="url(#t_3)"/></mask>',
  )
})

it('keeps a white luminance gradient that also paints through a quoted URL', () => {
  const whiteStops = '<stop stop-color="#fff"/><stop offset="1" stop-color="#fff"/>'
  const source = svg(
    `<defs>${linear(whiteStops, ' id="white"')}<mask id="fade"><rect fill="url(#white)"/></mask></defs>` +
      '<rect fill="url(&quot;#white&quot;)" mask="url(#fade)"/>',
  )
  const { content } = serializeArtwork(source, 't_', 'flat')
  expect(content).toContain(linear(whiteStops, ' id="t_1"'))
  expect(content).toContain('<mask id="t_2"><rect fill="url(#t_1)"/></mask>')
})

describe('gradient aliases', () => {
  it('deletes exact duplicates and preserves template chains and quoted references', () => {
    const stops = '<stop stop-color="#fff"/><stop offset="1" stop-color="#000"/>'
    const source = svg(`<defs>
      <linearGradient id="link" href='#duplicate'/>
      ${linear(stops, ' id="owner" x1=".2" x2=".8"')}
      ${linear(stops, " x2 = '.8' id='duplicate' x1 = '.2'")}
      ${linear(stops, ' id="common"')}
      <linearGradient id="legacy" xlink:href = "#duplicate"/>
      <radialGradient id="radial">${stops}</radialGradient>
    </defs>
    <rect fill="url( '#duplicate' )" stroke='url( "#duplicate" )'/>
    <rect fill="url(#owner)" stroke="url(&quot;#duplicate&quot;)"/>
    <rect fill="url(#link)" stroke="url(#legacy)"/><rect fill="url(#radial)"/>`)

    const { content } = serializeArtwork(source, 't_', 'flat')
    expect(content).toContain(
      '<defs><linearGradient id="t_1" href=\'#t_2\'/>' +
        '<linearGradient id="t_2" x1=".2" x2=".8" href="#t_3"/>' +
        linear(stops, ' id="t_3"') +
        '<linearGradient id="t_4" xlink:href = "#t_2"/>' +
        `<radialGradient id="t_5">${stops}</radialGradient></defs>`,
    )
    expect(content).toContain(`<rect fill="url( '#t_2' )" stroke='url( "#t_2" )'/>`)
    expect(content).toContain('<rect fill="url(#t_2)" stroke="url(&quot;#t_2&quot;)"/>')
    expect(content).not.toContain('#duplicate')
  })

  it('aliases short definitions and keeps separate units and spread methods', () => {
    const stops = '<stop/>'
    const source = svg(`<defs>
      ${linear(stops, ' id="a"')}
      ${linear(stops, ' id="b"')}
      ${linear(stops, ' id="user" gradientUnits="userSpaceOnUse"')}
      ${linear(stops, ' id="repeat" spreadMethod="repeat"')}
    </defs><rect fill="url(#b)"/>`)
    expect(serializeArtwork(source, 't_', 'flat').content).toBe(
      '<defs>' +
        linear(stops, ' id="t_1"') +
        linear(stops, ' id="t_2" gradientUnits="userSpaceOnUse"') +
        linear(stops, ' id="t_3" spreadMethod="repeat"') +
        '</defs><rect fill="url(#t_1)"/>',
    )
  })

  it('keeps equivalent gradients with an href and an explicit stop body', () => {
    const stops = '<stop stop-color="#fff"/><stop offset="1" stop-color="#000"/>'
    const source = svg(`<defs>
      ${linear(stops, ' id="base"')}
      ${linear(stops, ' id="one" href="#base"')}
      ${linear(stops, ' id="two" href="#base"')}
    </defs><rect fill="url(#one)" stroke="url(#two)"/>`)
    const { content } = serializeArtwork(source, 't_', 'flat')
    expect(content).toContain(linear(stops, ' id="t_2" href="#t_1"'))
    expect(content).toContain(linear(stops, ' id="t_3" href="#t_1"'))
  })
})

it('compacts integer rgb colors to the shortest hex in all four color attributes', () => {
  const source = svg(`<defs>
    ${linear('<stop stop-color="rgb(255, 255, 255)"/><stop offset="1" stop-color="rgb(1,2,15)"/>')}
    <filter id="shadow"><feFlood flood-color="RGB(0, 17, 34)"/></filter>
  </defs>
  <rect fill='rgb(18, 171, 205)' stroke="rgb(170,187,204)" data-color="rgb(1,2,3)"/>
  <rect fill="rgba(1,2,3,1)" stroke="rgb(0%, 10%, 20%)"/>
  <rect fill="color(display-p3 0 1 0)" stroke="rgb(256,0,0)"/>
  <rect fill="rgb(-1,0,0)" stroke="rgb(1.5,2,3)"/>`).replace(
    ' viewBox=',
    ' fill="rgb(0,0,0)" viewBox=',
  )

  const { content, rootFill } = serializeArtwork(source, 't_', 'flat')
  expect(rootFill).toBe('#000')
  expect(content).toContain(
    linear('<stop stop-color="#fff"/><stop offset="1" stop-color="#01020f"/>'),
  )
  expect(content).toContain('<feFlood flood-color="#012"/>')
  expect(content).toContain(`<rect fill='#12abcd' stroke="#abc" data-color="rgb(1,2,3)"/>`)
  expect(content).toContain('<rect fill="rgba(1,2,3,1)" stroke="rgb(0%, 10%, 20%)"/>')
  expect(content).toContain('<rect fill="color(display-p3 0 1 0)" stroke="rgb(256,0,0)"/>')
  expect(content).toContain('<rect fill="rgb(-1,0,0)" stroke="rgb(1.5,2,3)"/>')
})
