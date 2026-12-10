import { fitPaint, type Scene } from '../../pipeline/scene/types.ts'

const GLOW = 'M0 0h32v32H0z'

export default {
  id: 'globalplayer',
  note: 'One glass layer (the white g-and-play mark) over the site-sprite plate: a vertical ramp under three radial glows. Fills run top to bottom, so the bundle keeps the plate as a non-glass layer in its own group (hidden in Dark, where the dark marketing art stands as it was).',
  plate: fitPaint('base', 'globalplayer-plate-base'),
  items: [
    {
      kind: 'group',
      shapes: [
        { d: GLOW, fill: fitPaint('topLeft', 'globalplayer-plate-top-left') },
        { d: GLOW, fill: fitPaint('bottomRight', 'globalplayer-plate-bottom-right') },
        { d: GLOW, fill: fitPaint('bottomLeft', 'globalplayer-plate-bottom-left') },
      ],
    },
    {
      kind: 'layer',
      id: 'mark',
      transform: { translate: [4.649, 4.014], scale: 0.60057 },
      shapes: [
        { d: 'M8.09768 27.7759C8.09791 26.8351 8.29707 25.9051 8.68207 25.0468L12.1062 26.5957C11.5898 27.7562 11.8982 29.118 12.8641 29.9428C13.83 30.7676 15.2233 30.8588 16.2886 30.1671C17.3538 29.4754 17.8372 28.1655 17.4767 26.9476C17.1162 25.7297 15.9976 24.894 14.7275 24.8936H13.7374C9.50713 24.8936 6.07782 21.4643 6.07782 17.234C6.07782 13.0038 9.50713 9.57445 13.7374 9.57445H13.9416H20.8636L4.06931 0.487926C3.32554 0.0782326 2.42134 0.0888818 1.68743 0.515979C0.953521 0.943076 0.497562 1.72397 0.486328 2.57303V37.3418C0.495593 38.1919 0.95077 38.9746 1.68503 39.4031C2.41929 39.8315 3.32466 39.8428 4.06931 39.4326L13.4963 34.3262C10.3547 33.7267 8.08606 30.9741 8.09768 27.7759Z', fill: '#fff', fillRule: 'evenodd' },
        { d: 'M13.9362 13.3672H13.6355C11.5513 13.4491 9.91586 15.1838 9.95681 17.2692C9.99776 19.3546 11.7 21.0238 13.7859 21.0238C15.8717 21.0238 17.574 19.3546 17.6149 17.2692C17.6559 15.1838 16.0204 13.4491 13.9362 13.3672Z', fill: '#fff', fillRule: 'evenodd' },
        { d: 'M36.1264 17.8721L21.3462 9.85791C21.3746 10.5019 21.315 12.1728 20.0526 12.9558C22.1311 16.0292 21.708 20.1504 19.0483 22.7373C21.2223 24.6111 21.9516 27.6667 20.8583 30.3203L36.1264 22.0423C36.8964 21.6316 37.3774 20.8299 37.3774 19.9572C37.3774 19.0845 36.8964 18.2828 36.1264 17.8721Z', fill: '#fff', fillRule: 'evenodd' },
      ],
      effects: { shadow: true, fade: true, rim: true },
    },
  ],
} satisfies Scene
