// Icon Composer supplies the plate and positions the artwork on a 1024-point canvas.
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { loadSceneInputs } from '../scene/compile.ts'
import { compile } from '../scene/compiler.ts'

const { dir, scene, fit, derived } = await loadSceneInputs('airshow')
const [group] = scene.items
if (scene.items.length !== 1 || group.kind !== 'group') throw new Error('Expected one balloon group')

const balloon = compile(
  {
    ...scene,
    viewBox: '0 0 1024 1024',
    plate: 'none',
    items: [{ kind: 'group', transform: { scale: 1024 / 32 }, children: [group] }],
  },
  fit,
  derived,
)
  .replace('pipeline/scene/compile.ts', 'pipeline/airshow-flat/balloon.ts')
  .replace('<path fill="none" d="M0 0h32v32H0z"/>', '')

writeFileSync(join(dir, 'Airshow.icon/Assets/balloon.svg'), balloon)
