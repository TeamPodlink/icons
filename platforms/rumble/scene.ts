import { fitPaint, type Scene } from '../../pipeline/scene/types.ts'

const MARK =
  'M18.081 17.224c.734-.581.734-1.713 0-2.312a16.8 16.8 0 0 0-3.413-2.196c-.844-.404-1.786.159-1.921 1.119a18.6 18.6 0 0 0-.11 4.356c.092.973 1.022 1.554 1.878 1.181a15.6 15.6 0 0 0 3.566-2.141v-.006Zm5.488-4.276a4.63 4.63 0 0 1 .012 6.234 20.7 20.7 0 0 1-10.375 6.197 4.05 4.05 0 0 1-4.882-2.832c-1.205-4.117-1.028-8.772.135-12.908.612-2.172 2.655-3.536 4.759-3.034 3.897.93 7.555 3.322 10.351 6.344Z'

const MARK_TRANSFORM = {
  translate: [-0.275865, 0.4276091],
  scale: [1.0187034, 0.9735808],
} as const

export default {
  id: 'rumble',
  derivedPathInputs: ['mark'],
  note: 'Rumble glyph fitted to 1024px App Store artwork with rim shadow and imported 4-band specular rim.',
  plate: '#fff',
  items: [
    {
      kind: 'layer',
      id: 'mark',
      transform: MARK_TRANSFORM,
      shapes: [
        {
          d: MARK,
          fill: { glass: fitPaint('glyph', 'rumble-glyph'), flat: '#74cc1d' },
        },
      ],
      effects: { translucentEdge: true, shadow: true },
    },
    {
      kind: 'group',
      id: 'rumble-specular-1',
      variant: 'glass',
      transform: MARK_TRANSFORM,
      shapes: [
        { derived: 'mark.rim.light1', fill: fitPaint('rimLight1', 'rumble-specular-1-light-1') },
        { derived: 'mark.rim.shade2', fill: fitPaint('rimShade2', 'rumble-specular-1-shade-2') },
        { derived: 'mark.rim.shade3', fill: fitPaint('rimShade3', 'rumble-specular-1-shade-3') },
        { derived: 'mark.rim.light4', fill: fitPaint('rimLight4', 'rumble-specular-1-light-4') },
      ],
    },
  ],
} satisfies Scene
