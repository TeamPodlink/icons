import { fitPaint, type Scene } from '../../pipeline/scene/types.ts'

const BALLOON_1 =
  'M497 119c7 1 9 8 15 10 6-3 8-9 15-10q-1 8-7 13c26 13 65 109 74 138l17 60c5 19 4 39 10 59a520 520 0 0 1-26 232l-8 20q-11 27-24 52c11 10 27-5 39 3-13 13-100 11-121 10-14-1-80-6-82-21v-3c14-1 47 18 59 9l-32-74c-24-72-32-150-23-225 3-32 12-65 18-96l9-31c10-31 45-117 73-132l1-1c-3-4-8-7-7-13'
const BALLOON_2 =
  'm506 132 3 3q-8 1-13 7c-13 13-25 38-34 55q-26 51-39 107a595 595 0 0 0-8 260q13 55 38 107l10 23c-6 1-19 0-25-1l-14-3-21-7h-2l3 4c-11-3-29-25-39-33q-10-7-17-15l-36-44c-33-47-65-104-64-163 0-39-2-61 11-100 25-76 85-135 153-175 31-19 53-28 89-25z'
const BALLOON_3 =
  'M561 694c1-7 8-17 11-24q12-22 20-45a489 489 0 0 0 20-269c-10-54-23-105-47-154-9-16-27-55-41-64q-4-3-9-3l3-3c18 2 29-3 49 3 69 22 153 99 185 164 18 36 24 64 24 104 0 49 1 72-23 117l-12 24a393 393 0 0 1-110 134c-12 11-55 22-70 16'
const BALLOON_4 =
  'm678 639-3-4 18-20q37-46 61-101a253 253 0 0 0-26-251 366 366 0 0 0-166-127q-19-6-40-2l-7 1 2-4-3 3 1-4c17-4 20-7 39-7 38 0 56 3 91 19q17 7 32 16 13 10 26 17a245 245 0 0 1 110 221c-5 71-35 132-79 187q-24 32-56 56M211 384v-23c5 5 4 17 0 23'
const BALLOON_5 =
  'm508 130 3 4-4-3 2 4-24-2q-28 1-53 14c-41 20-86 57-115 91a263 263 0 0 0-52 265c14 34 36 72 58 102l24 29 2 1-1 5a376 376 0 0 1-130-197q-6-24-7-47v-23l1-11a239 239 0 0 1 87-170q20-16 44-30 11-9 23-16c33-15 61-23 97-23 20 0 23 1 42 6z'
const BALLOON_6 =
  'M627 795q-2 11-2 23c-4 54-27 89-84 97-52 7-115-1-135-58-5-16-9-39-8-57v-3c15 3 31 10 47 13 17 3 25 5 42 5 50 2 86 1 132-20z'

const ART = { scale: 0.03125 } as const
const BOUNDS = [0, 0, 1024, 1024] as const

export default {
  id: 'airshow',
  note: 'Balloon contours from the 2026-12-07 fit, in 1024-unit artwork space.',
  plate: { glass: fitPaint('glassPlate'), flat: fitPaint('plate') },
  items: [
    {
      kind: 'layer',
      id: 'balloon1',
      transform: ART,
      shapes: [
        { d: BALLOON_1, fill: fitPaint('g1a') },
        { d: BALLOON_1, fill: fitPaint('g1b') },
      ],
    },
    {
      kind: 'group',
      transform: ART,
      mask: { id: 'airshow-c1', bounds: BOUNDS, shape: { d: BALLOON_2, fill: '#fff' } },
      shapes: [
        { d: BALLOON_2, fill: fitPaint('g2a') },
        { d: BALLOON_2, fill: fitPaint('g2b') },
      ],
    },
    {
      kind: 'layer',
      id: 'balloon2',
      transform: ART,
      shapes: [
        { d: BALLOON_3, fill: fitPaint('g3a') },
        { d: BALLOON_3, fill: fitPaint('g3b') },
      ],
    },
    {
      kind: 'group',
      transform: ART,
      mask: { id: 'airshow-c2', bounds: BOUNDS, shape: { d: BALLOON_4, fill: '#fff' } },
      shapes: [
        { d: BALLOON_4, fill: fitPaint('g4a') },
        { d: 'M644 142c16-3 77 42 91 54 47 40 78 100 78 163 0 49 3 81-17 128-15 35-56 106-86 128q-4 3-8 1c3-6 10-16 15-21l14-21q10-14 18-29l16-29 10-15 12-24q8-17 10-36l3-12 3-24 1-17 1-18-1-14-7-36a263 263 0 0 0-84-127q-23-16-47-30c-7-5-22-11-24-19z', fill: fitPaint('g5a') },
      ],
    },
    {
      kind: 'group',
      transform: ART,
      mask: { id: 'airshow-c3', bounds: BOUNDS, shape: { d: BALLOON_5, fill: '#fff' } },
      shapes: [
        { d: BALLOON_5, fill: fitPaint('g6a') },
        { d: BALLOON_5, fill: fitPaint('g6b') },
        { d: 'm389 141-1 3q-16 8-31 18l-39 25-21 18-9 7-12 14c-7 7-10 11-14 20-3 7-7 2-11 10l-10 25c-19 38-23 74-19 117l1 18c6 53 26 94 55 138q17 29 40 55l7 9c-10 4-21-13-28-20-35-37-75-111-83-162-6-33-7-101 5-132 18-49 34-73 71-110 13-12 79-58 94-56z', fill: fitPaint('g7a') },
      ],
    },
    {
      kind: 'group',
      transform: ART,
      mask: { id: 'airshow-c4', bounds: BOUNDS, shape: { d: BALLOON_6, fill: '#fff' } },
      shapes: [
        { d: BALLOON_6, fill: fitPaint('g8a') },
        { d: BALLOON_6, fill: fitPaint('g8b') },
      ],
    },
    {
      kind: 'layer',
      id: 'balloon3',
      transform: ART,
      shapes: [
        { d: 'M596 778q9 4 17-2 4 6 0 13c-18 3-27-1-47 6s-119 7-133-10q-4-5-4-11c24-21 133-18 160-3q5 3 7 7', fill: fitPaint('g9a') },
        { d: 'm374 658 25 23c6 5 4 8 12 10 29 10 65 13 95 13l32-1 3-1h-16l22-1 23-3h14l11-2-1-1c22-6 35-9 54-22l6-2c1 15-4 21-17 27-5 3-8 3-11 8l-13 4-2-2a419 419 0 0 1-109 11q-31-1-63-6l-26-5-2 2-13-4c-3-6-6-5-12-8q-15-6-16-21-2-11 4-19', fill: fitPaint('g10a') },
        { d: 'M632 776c0 6 1 16-6 19l-14 7q-24 8-49 13c-17 5-39 4-58 4q-27 1-53-4l-7-1-20-5c-11-3-33-10-33-24v-8c6 1 16 9 23 12 51 18 146 19 196-1 8-3 13-10 21-12', fill: fitPaint('g11a') },
        { d: 'm500 738 4 6 20 1c22 1 58 2 75 17q2 10-2 18l-8-6c-38-16-110-16-149-3q-6 1-9 6-2 3-6 2-5-14-4-29 13-4 28-6z', fill: fitPaint('g12a') },
        { d: 'M399 704q7 0 12 4c3 7 5 19 7 27l4 16 4 20v8c-5 5-10 4-14 10q-11-4-18-12l-2 2c-1-14 5-16 16-24l-11-49z', fill: fitPaint('g13a') },
        { d: 'M676 635v5l-24 19 2 10c-9 9-13 12-25 17q-16 7-36 10l-16 3-31 3c-5 1-17 1-22-1q15 0 29-3l4-1 2-4a134 134 0 0 0 70-16l40-36z', fill: fitPaint('g14a') },
        { d: 'm428 774 4 2 2 8c28 14 76 14 108 11h2l1 3c19 5 49-13 68-9l-21 6a374 374 0 0 1-159 1c-6-2-22-5-23-13v-1q8 0 15-2l4-1z', fill: fitPaint('g15a') },
        { d: 'M669 153c-8 0-31-12-40-15-34-12-70-20-105-7l-6 2q-1-2-3-2l9-11q7-9 17-7 12 2 25 2c27 3 46 7 71 19q18 7 32 19', fill: fitPaint('g16a') },
        { d: 'm509 131-4 2c-29-12-53-10-83-3q-18 4-35 11l-26 11h-4c2-3 13-9 16-11 35-19 65-26 104-27 9 0 9-4 18 2q6 4 11 10z', fill: fitPaint('g17a') },
        { d: 'M627 703c1 5-4 22-5 28l-5 22v10q0 8-3 15h-2l-2 3h-12q-2-7 1-16l-3-3 4-11 3-2 8-38 2-4z', fill: fitPaint('g18a') },
        { d: 'M523 738c6 2 19 2 26 3q26 1 50 8l3 2q0 7-3 13c-24-14-59-16-87-17h-12c5-9 19 0 23-9m-20 8h17z', fill: fitPaint('g19a') },
        { d: 'M538 113c-2 4-10 5-14 10l-12 12-16-16q-6-2-11-6c12-5 42-6 53 0', fill: fitPaint('g20a') },
        { d: 'M590 785c4 4 9 3 13 6-11 7-56 11-70 11-5 0-28 1-30-2 3-3 33-3 39-3l-1-2q25-1 49-10', fill: fitPaint('g21a') },
        { d: 'M616 756c8 3 16 8 16 19-4 4-9 10-16 10-2-2-4-9-4-12z', fill: '#ba7173' },
        { d: 'M524 735q1 4-1 10h-21l-2-10c7-2 7-3 14-3z', fill: fitPaint('g23a') },
        { d: 'M519 720v13q-7 2-14-1v-12z', fill: fitPaint('g24a') },
      ],
    },
  ],
} satisfies Scene
