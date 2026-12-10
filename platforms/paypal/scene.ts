import { fitPaint, type Scene } from '../../pipeline/scene/types.ts'

// Placement fitted to the 1024px PayPal App Store artwork (283646709) on 2026-12-08.
const PLACEMENT = { translate: [5.0021735, 4.4713088], scale: [0.4461011, 0.4557813] } as const
// The brand file's artboard clip; its edges touch the artwork, so it shapes the antialiasing.
const CLIP = { id: 'paypal-artboard', shape: { d: 'M7.056 3h37.35v45H7.056z' } } as const
// The upper-left P (light blue) and the lower-right P (white).
const UPPER_P =
  'M38.914 13.35c0 5.574-5.144 12.15-12.927 12.15H18.49l-.368 2.322L16.373 39H7.056l5.605-36h15.095c5.083 0 9.082 2.833 10.555 6.77a9.687 9.687 0 0 1 .603 3.58z'
const LOWER_P =
  'M44.284 23.7A12.894 12.894 0 0 1 31.53 34.5h-5.206L24.157 48H14.89l1.483-9 1.75-11.178.367-2.322L20.608 12h12.64C35.365 12 37.31 12.511 38.914 13.35c3.825 1.974 6.055 5.963 5.37 10.35z'
// The flat keeps its original stack: the lower P drawn over the upper one, in two
// paints (outside the upper P, and the overlap).
const LOWER_P_OUTSIDE =
  'M44.284 23.7A12.894 12.894 0 0 1 31.53 34.5h-5.206L24.157 48H14.89l1.483-9 1.75-11.178.367-2.322h7.497c7.773 0 12.927-6.576 12.927-12.15 3.825 1.974 6.055 5.963 5.37 10.35z'
const OVERLAP =
  'M38.914 13.35C37.31 12.511 35.365 12 33.248 12h-12.64L18.49 25.5h7.497c7.773 0 12.927-6.576 12.927-12.15z'

export default {
  id: 'paypal',
  note: 'Two glass P layers, the upper-left P on top; its translucency lets the lower P read through it. The flat keeps the brand stack (lower P on top).',
  plate: '#002991',
  items: [
    // Flat only: the upper P, beneath the lower P as in the brand mark.
    { kind: 'group', variant: 'flat', transform: PLACEMENT, clip: CLIP, shapes: [{ d: UPPER_P, fill: '#b5c3e8' }] },
    {
      kind: 'layer',
      id: 'lower',
      transform: PLACEMENT,
      clip: CLIP,
      shapes: [
        { id: 'lowerP', d: LOWER_P, variant: 'glass', fill: fitPaint('lower', 'paypal-lower') },
        { d: LOWER_P_OUTSIDE, variant: 'flat', fill: '#fefefe' },
        { d: OVERLAP, variant: 'flat', fill: '#e8ecf8' },
      ],
      effects: { shadow: true, rim: true },
    },
    {
      kind: 'layer',
      id: 'upper',
      transform: PLACEMENT,
      clip: CLIP,
      shapes: [{ d: UPPER_P, variant: 'glass', fill: '#b5c3e8' }],
      effects: { translucentEdge: true, shadow: true, fade: true, rim: { backdropRegions: ['lowerP'] } },
    },
  ],
} satisfies Scene
