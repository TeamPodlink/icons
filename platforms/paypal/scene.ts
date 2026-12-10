import { fitPaint, type Scene } from '../../pipeline/scene/types.ts'

// Placement fitted to the 1024px PayPal App Store artwork (283646709) on 2026-12-08.
const PLACEMENT = { translate: [5.0021735, 4.4713088], scale: [0.4461011, 0.4557813] } as const
// The brand file's artboard clip; its edges touch the artwork, so it shapes the antialiasing.
const CLIP = { id: 'paypal-artboard', shape: { d: 'M7.056 3h37.35v45H7.056z' } } as const
const BACK_P =
  'M38.914 13.35c0 5.574-5.144 12.15-12.927 12.15H18.49l-.368 2.322L16.373 39H7.056l5.605-36h15.095c5.083 0 9.082 2.833 10.555 6.77a9.687 9.687 0 0 1 .603 3.58z'
const FRONT_P =
  'M44.284 23.7A12.894 12.894 0 0 1 31.53 34.5h-5.206L24.157 48H14.89l1.483-9 1.75-11.178.367-2.322L20.608 12h12.64C35.365 12 37.31 12.511 38.914 13.35c3.825 1.974 6.055 5.963 5.37 10.35z'
// The front P in two paints: outside the back P, and the overlap.
const FRONT_P_OUTSIDE =
  'M44.284 23.7A12.894 12.894 0 0 1 31.53 34.5h-5.206L24.157 48H14.89l1.483-9 1.75-11.178.367-2.322h7.497c7.773 0 12.927-6.576 12.927-12.15 3.825 1.974 6.055 5.963 5.37 10.35z'
const OVERLAP =
  'M38.914 13.35C37.31 12.511 35.365 12 33.248 12h-12.64L18.49 25.5h7.497c7.773 0 12.927-6.576 12.927-12.15z'

export default {
  id: 'paypal',
  note: 'Two glass P layers; the front P is translucent, so the overlap reads through it.',
  plate: '#002991',
  items: [
    {
      kind: 'layer',
      id: 'back',
      transform: PLACEMENT,
      clip: CLIP,
      shapes: [{ id: 'backP', d: BACK_P, fill: '#b5c3e8' }],
      effects: { shadow: true, rim: true },
    },
    {
      kind: 'layer',
      id: 'front',
      transform: PLACEMENT,
      clip: CLIP,
      shapes: [
        { d: FRONT_P, variant: 'glass', fill: fitPaint('front', 'paypal-front') },
        { d: FRONT_P_OUTSIDE, variant: 'flat', fill: '#fefefe' },
        // Over the back P the translucent glass stays near white; over the plate it darkens.
        { d: OVERLAP, fill: { glass: fitPaint('overlap', 'paypal-overlap'), flat: '#e8ecf8' } },
      ],
      effects: { shadow: true, rim: { backdropRegions: ['backP'] } },
    },
  ],
} satisfies Scene
