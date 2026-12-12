import type { Scene } from '../../pipeline/scene/types.ts'

const GLYPH_V =
  "M131 206C142 212 155 216 169 218C155 221 142 225 131 230C109 241 92 255 80 273C68 290 62 310 62 333H137C137 321 140 310 145 301C151 291 159 284 169 279C179 274 192 271 206 271C221 271 233 274 244 279C254 284 262 291 268 301C273 310 276 321 276 333H351C351 310 345 290 333 273C321 255 304 240 282 230C271 225 258 221 244 218C258 216 271 212 282 206C304 196 321 182 333 164C345 146 351 126 351 104H276C276 116 273 126 268 135C262 145 254 153 244 158C234 163 221 166 206 166C192 166 180 163 169 158C159 153 151 145 145 136C140 127 137 116 137 104H62C62 126 68 146 80 164C92 182 109 196 131 206Z"

export default {
  id: "ivoox",
  plate: '#F45F31',
  items: [
    {
      kind: 'layer',
      id: 'glyph',
      transform: { scale: 0.07748184 },
      shapes: [
        {
          d: GLYPH_V,
          fill: '#fff',
        },
        {
          d: 'M200 72.77h13.05',
          fill: 'none',
          stroke: { paint: '#fff', width: 60.35, lineCap: 'round' },
        },
      ],
      effects: { shadow: true, fade: true, rim: true },
    },
  ],
} satisfies Scene
