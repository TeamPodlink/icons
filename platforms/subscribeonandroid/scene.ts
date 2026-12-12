import type { Scene, TransformSpec } from '../../pipeline/scene/types.ts'

// Google's Android robot heads, with eye contours fitted as strokes at compile time.
// Sources from
// https://developer.android.com/distribute/marketing-tools/brand-guidelines
// ("The Android robot is reproduced or modified from work created and shared
// by Google and used according to terms described in the Creative Commons 3.0
// Attribution License.")

/** The 3D head (430 wide) spans the canvas width (32 / 430), bottom-aligned. */
const HEAD_3D: TransformSpec = [{ translate: [-0.029, 13.2818] }, { scale: 0.0744186 }]

export default {
  id: 'subscribeonandroid',
  plate: '#fff',
  items: [
    {
      kind: 'artwork',
      file: 'official/android-head_flat.svg',
      idPrefix: 'awflat',
      variant: 'flat',
      roundStrokes: {
        'e69a3818c2caab90': { d: 'M109.85 59.57l1.77 2.67M40.41 62.26l1.77-2.67', width: 12.71 },
      },
      // Flat head (151 wide, clip origin .459/.555) scaled 430 / 151 and measured onto the 3D silhouette.
      transform: [...HEAD_3D, { translate: [0, 0.75] }, { scale: 2.8477 }, { translate: [-0.459, -0.555] }],
    },
    {
      kind: 'artwork',
      file: 'official/android-head_3D.svg',
      idPrefix: 'aw3d',
      variant: 'glass',
      transform: HEAD_3D,
      // Retain the separate eye shadows and highlights in their original groups.
      roundStrokes: {
        '40ddf31a7b766494': { d: 'M107 182.1l4-7.9', width: 45.28 },
        '2750c307ab6cdbc5': { d: 'M318.5 174.6l4.1 7.7', width: 45.26 },
        '3d398736daf25d90': { d: 'M318.3 172.5l5.2 7.8', width: 42.56 },
        'aae68e66000fb212': { d: 'M106.1 180.5l5.8-8.7', width: 41.45 },
        '101e6462d7362db6': { d: 'M317.6 172.1l5.8 8.7', width: 41.45 },
        'f3e1499d0beaab94': { d: 'M106.1 180.5l5.8-8.7', width: 41.45 },
        '4c5618601379db1f': { d: 'M317.6 172.1l5.8 8.7', width: 41.45 },
      },
      // Blur passes removed to match the Liquid Glass render (8cc7dcd9).
      dropFilters: 'blur',
    },
  ],
} satisfies Scene
