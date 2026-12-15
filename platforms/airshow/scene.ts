import { fitPaint, type Scene } from '../../pipeline/scene/types.ts'

export default {
  id: 'airshow',
  note: 'Balloon projected from Airshow.blend and shaded against its orthographic logo render.',
  plate: fitPaint('plate'),
  items: [
    {
      kind: 'group',
      transform: { scale: 0.0625 },
      shapes: [
        {
          d: 'M199 394q0 64 57 64t57-64Z',
          fill: fitPaint('bowl'),
          stroke: { paint: fitPaint('bowlEdge'), width: 3.5, lineJoin: 'round' },
        },
        {
          d: 'M196 385c0-21 120-21 120 0v8c0 22-120 22-120 0Z',
          fill: fitPaint('lip'),
          stroke: { paint: { kind: 'solid', color: '#190018', opacity: 0.29 }, width: 1, lineJoin: 'round' },
        },
        // The inner wall of the basket lip sits behind the opening and sockets.
        {
          d: 'M212 385a44 11 0 0 1 88 0v8a44 11 0 0 0-88 0Z',
          fill: '#692d2f',
        },
        // The rear stay meets the far rim. Paint all three stays over the sockets.
        {
          d: 'M214 389a43 11 0 0 1 84 0a43 11 0 0 1-84 0Zm-9-1h12l-1 6h-10zm45-21h12l-1 6h-10zm45 21h12l-1 6h-10z',
          fill: '#3d1e13',
          stroke: { paint: { kind: 'solid', color: '#491f1d', opacity: 0.65 }, width: 1.25, lineJoin: 'round' },
        },
        {
          d: 'M197 346l10 44h8l-10-44zm55 7v16h8v-16zm55-7-10 44h8l10-44z',
          fill: fitPaint('ropes'),
        },
        {
          d: 'M185 323v15c0 28 142 28 142 0v-15Z',
          fill: fitPaint('collar'),
          stroke: { paint: { kind: 'solid', color: '#984d4a', opacity: 0.51 }, width: 1, lineJoin: 'round' },
        },
        // Overlap the panels so the background never shows through their seams.
        {
          d: 'M172 82q32-25 68-24h32q36-1 68 24Z',
          fill: '#ffd974',
          stroke: { paint: { kind: 'solid', color: '#ffd38a', opacity: 0.9 }, width: 2.05, lineJoin: 'round' },
        },
        {
          d: 'M256 68q32-15 84 14c48 27 66 65 66 106 0 88-75 138-91 150-21 16-97 16-118 0-16-12-91-62-91-150 0-41 18-79 66-106q52-29 84-14Z',
          fill: fitPaint('sides'),
          overlays: [fitPaint('sidesLight')],
          stroke: { paint: fitPaint('sidesEdge'), width: 1.5, lineJoin: 'round' },
        },
        {
          d: 'M256 68c35-12 131 48 131 137 0 54-44 109-77 136-24 12-84 12-108 0-33-27-77-82-77-136 0-89 96-149 131-137Z',
          fill: fitPaint('gold'),
          overlays: [fitPaint('goldLight')],
          stroke: { paint: fitPaint('goldEdge'), width: 2.25, lineJoin: 'round' },
        },
        {
          d: 'M256 68c21 0 96 154 23 281q-23 3-46 0c-73-127 2-281 23-281ZM240 58q16-6 32 0-8 1-16 10-8-9-16-10Z',
          fill: fitPaint('front'),
          stroke: { paint: fitPaint('frontEdge'), width: 1.25, lineJoin: 'round' },
        },
      ],
    },
  ],
} satisfies Scene
