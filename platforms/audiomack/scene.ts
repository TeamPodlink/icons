import type { Scene } from '../../pipeline/scene/types.ts'

// Vector trace of the App Store artwork (retrieved 2026-10-16):
// https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/88/19/5b/88195b2f-d2ac-1ae0-07de-eaa6f2e9652d/AppIcon-1-0-0-1x_U007emarketing-0-6-0-85-220.png/1024x1024bb.png
const MARK = 'M19.12 23.44a3 3 0 01-1.25-1.11v-1.41c0-1.84-.05-4.36-.09-4.87a.7.7 0 00-.13-.52l-1.25 2.1c-1.36 2.25-1.24 2.1-1.53 2.03a.4.4 0 01-.32-.35l-.78-2.5-.3-.82c-.27-.27-1.42 1.75-2.28 2.25a1 1 0 01-.54.16c-.38-.1-.54-2.31-.76-2.31l-.37.25a2.15 2.15 0 01-2.9-.03c.08-1.13.19-1.2 1.27-.81 1.31.55 1.51-1.06 2.4-1.06s.53 1.25.84 1.25c.43 0 2.98-4.42 3.39-2.05.08.39.7 2.42 1.11 2.42a18 18 0 001.39-2.4 25 25 0 011.54-2.73 1 1 0 011.21.01 1 1 0 01.19.92l-.15 4.92a13 13 0 00-.01 1.27c.09-.09 2.56-8.01 2.91-9.32.1-.38.99-.25 1.25-.2 1.1.21.88 1.34.78 2.2s-.26 2.89-.44 5.96c0 .02-.05.3.03.2a1.9 1.9 0 012.31-1.27c.5.12.24 1.51.2 1.51a7 7 0 00-1.53.36c-.33.34-.63 1.73-1.23 1.62-.33-.06-1.92-.92-1.92-1.23a16 16 0 00.09-1.85l-2.33 6.81c-.15.38-.29.8-.8.6z'

const INK = {
  kind: 'linear',
  id: 'audiomack-mark',
  x1: 5, y1: 16, x2: 27, y2: 16,
  stops: [[0, '#fbad02'], [1, '#ec6f08']],
} as const

export default {
  id: 'audiomack',
  note: 'Audiomack: traced App Store artwork (see MARK); glass material imported from specular-flat / material-flat.',
  plate: '#0e0e0e',
  items: [
    {
      kind: 'layer',
      id: 'mark',
      shapes: [
        {
          d: MARK,
          fill: INK,
        },
        {
          d: 'M5.46 15.81l.3.01',
          fill: 'none',
          stroke: { paint: INK, width: 0.8, lineCap: 'round' },
        },
      ],
      effects: { shadow: true, fade: true, rim: true },
    },
  ],
} satisfies Scene
