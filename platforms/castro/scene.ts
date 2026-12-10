import { verticalGradient, type Scene } from '../../pipeline/scene/types.ts'

// The bundle's glyph (Castro iOS AppIcon stack): the arc, and the dot as a circle.
const ARC =
  "M7.517 24.912a11.87 11.87 0 0 1-2.944-4.778 11.782 11.782 0 0 1 .03-7.349 11.896 11.896 0 0 1 4.383-5.928 12.077 12.077 0 0 1 7.064-2.242c2.535.011 5.001.816 7.045 2.301a11.893 11.893 0 0 1 4.334 5.964c.773 2.392.76 4.964-.034 7.349a11.872 11.872 0 0 1-2.984 4.753c-.572.558-.859.836-1.279.8-.42-.036-.68-.393-1.2-1.109l-1.122-1.545c-.327-.451-.49-.677-.474-.9.016-.225.24-.454.686-.912a6.91 6.91 0 0 0 1.613-2.643 6.86 6.86 0 0 0 .02-4.28 6.925 6.925 0 0 0-2.524-3.472 7.031 7.031 0 0 0-4.102-1.34 7.032 7.032 0 0 0-4.113 1.306 6.926 6.926 0 0 0-2.553 3.451 6.86 6.86 0 0 0-.017 4.28 6.91 6.91 0 0 0 1.59 2.656c.444.461.665.692.68.917.014.224-.151.448-.482.896l-1.136 1.537c-.525.71-.788 1.066-1.209 1.099-.42.032-.704-.25-1.272-.811Z"

export default {
  id: 'castro',
  note: 'Castro Liquid Glass Default stack: brand plate gradient and white glyph; glass material imported from specular-flat / material-flat.',
  plate: verticalGradient(
    3.28125,
    28.71875,
    [
      [0, '#0EAE72'],
      [1, '#0D8D71'],
    ],
    'castro-plate',
  ),
  items: [
    {
      kind: 'layer',
      id: 'glyph',
      shapes: [
        { d: ARC, fill: '#fff' },
        { circle: [16.005, 16.305, 3.385], fill: '#fff' },
      ],
      effects: { translucentEdge: true, shadow: true, fade: true, rim: true },
    },
  ],
} satisfies Scene
