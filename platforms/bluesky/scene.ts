import { fitPaint, type Scene } from '../../pipeline/scene/types.ts'

const OUTLINE =
  'M306.491 240.579C389.656 303.527 479.104 431.162 511.95 499.651C544.796 431.162 634.244 303.527 717.409 240.579C777.416 195.159 874.647 160.015 874.647 271.845C874.647 294.178 861.947 459.461 854.497 486.296C828.604 579.585 734.249 603.409 650.313 588.981C797.11 614.209 834.727 698.078 751.968 782.574C589.776 945.673 530.464 742.216 514.595 690.907C511.672 681.527 513.641 677.141 513.714 680.87C513.597 677.141 512.228 681.527 509.304 690.907C493.435 742.216 434.124 945.673 271.93 782.574C189.172 698.078 226.79 614.209 373.588 588.981C289.651 603.409 195.297 579.585 169.403 486.296C161.954 459.461 149.253 294.178 149.253 271.845C149.253 160.015 246.485 195.159 306.491 240.579Z'
const ART = { scale: 0.03125 } as const

export default {
  id: 'bluesky',
  note: 'Canvas and butterfly effects measured from the shipped light stack with material disabled. Glass outline and wing lights registered from the vector bundle (1024-unit space).',
  plate: fitPaint('plate'),
  items: [
    {
      kind: 'layer',
      id: 'outline',
      transform: ART,
      localEffects: true,
      shapes: [{ d: OUTLINE, fill: fitPaint('edge'), variant: 'glass' }],
      effects: { shadow: true },
    },
    {
      kind: 'layer',
      id: 'lights',
      transform: ART,
      shapes: [
        {
          d: OUTLINE,
          fill: fitPaint('light1Right'),
          overlays: [
            fitPaint('light1Left'),
            fitPaint('light2Right'),
            fitPaint('light2Left'),
            fitPaint('light3Right'),
            fitPaint('light3Left'),
            fitPaint('light4Right'),
            fitPaint('light4Left'),
            fitPaint('light5Right'),
            fitPaint('light5Left'),
            fitPaint('light6Right'),
            fitPaint('light6Left'),
          ],
          variant: 'glass',
        },
      ],
    },
    {
      kind: 'layer',
      id: 'butterfly',
      shapes: [
        {
          d: 'M123.121 33.6637C188.241 82.5526 258.281 181.681 284 234.873C309.719 181.681 379.759 82.5526 444.879 33.6637C491.866 -1.61183 568 -28.9064 568 57.9464C568 75.2916 558.055 203.659 552.222 224.501C531.947 296.954 458.067 315.434 392.347 304.249C507.222 323.8 536.444 388.56 473.333 453.32C353.473 576.312 301.061 422.461 287.631 383.039C285.169 375.812 284.017 372.431 284 375.306C283.983 372.431 282.831 375.812 280.369 383.039C266.939 422.461 214.527 576.312 94.6667 453.32C31.5556 388.56 60.7778 323.8 175.653 304.249C109.933 315.434 36.0535 296.954 15.7778 224.501C9.94525 203.659 0 75.2916 0 57.9464C0 -28.9064 76.1345 -1.61183 123.121 33.6637Z',
          fill: '#fff',
          transform: { translate: [4.7576, 6.2121], scale: [0.0396045, 0.0400764] },
          variant: 'flat',
        },
      ],
    },
  ],
} satisfies Scene
