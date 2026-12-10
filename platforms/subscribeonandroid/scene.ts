import type { Scene, TransformSpec } from '../../pipeline/scene/types.ts'

// Google's Android robot heads, unmodified from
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
      // Flat head (151 wide, clip origin .459/.555) scaled 430 / 151 and measured onto the 3D silhouette.
      transform: [...HEAD_3D, { translate: [0, 0.75] }, { scale: 2.8477 }, { translate: [-0.459, -0.555] }],
    },
    {
      kind: 'artwork',
      file: 'official/android-head_3D.svg',
      idPrefix: 'aw3d',
      variant: 'glass',
      transform: HEAD_3D,
      // Blur passes removed to match the Liquid Glass render (8cc7dcd9).
      dropFilters: 'blur',
    },
  ],
} satisfies Scene
