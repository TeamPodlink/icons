"""The scene sources, from Python: read scene.ts / fit.json / derived.json,
compile a scene with the real compiler, write fit.json / derived.json.

Node does the TypeScript (pipeline/scene/compile.ts, compiler.ts, key.ts);
this file only shuttles JSON. icon.svg is never touched here: run
`node pipeline/scene/compile.ts --only <id>` after a writer.
"""
import json
import os
import subprocess

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../.."))
SCENE = os.path.join(ROOT, "pipeline/scene")

_LOAD = """
const [{ loadSceneInputs }, { computeDerivedKey }] = await Promise.all([
  import(process.env.SCENE_DIR + '/compile.ts'), import(process.env.SCENE_DIR + '/key.ts')])
const i = await loadSceneInputs(process.env.SCENE_ID)
process.stdout.write(JSON.stringify({ scene: i.scene, fit: i.fit, derived: i.derived,
  key: computeDerivedKey(i.scene, i.fit) }))
"""

_COMPILE = """
const { compile } = await import(process.env.SCENE_DIR + '/compiler.ts')
let s = ''
for await (const c of process.stdin) s += c
const i = JSON.parse(s)
process.stdout.write(compile(i.scene, i.fit, i.derived, i.assets))
"""


def _node(code, scene_id, stdin=None):
    env = {**os.environ, "SCENE_DIR": SCENE, "SCENE_ID": scene_id}
    r = subprocess.run(["node", "--input-type=module", "-e", code], input=stdin, capture_output=True,
                       text=True, cwd=ROOT, env=env)
    if r.returncode:
        raise SystemExit(f"scene bridge failed:\n{r.stderr.strip()}")
    return r.stdout


def load(scene_id):
    """{'scene', 'fit', 'derived', 'key'}: key is the geometry-scoped key the
    scene and fit hash to now (pipeline/scene/key.ts), not derived.json's."""
    return json.loads(_node(_LOAD, scene_id))


def compile_svg(scene, fit, derived):
    """The icon.svg the compiler makes of these inputs (nothing is written)."""
    return _node(_COMPILE, scene["id"], json.dumps({"scene": scene, "fit": fit, "derived": derived}))


def path(scene_id, name):
    return os.path.join(ROOT, "platforms", scene_id, name)


# ---- fit.json / derived.json, in their committed layout --------------------
def _num(x):
    if isinstance(x, float) and x.is_integer():
        x = int(x)
    return json.dumps(x)


def dumps(value, indent=0):
    """JSON.stringify(value, null, 2), except that an array of scalars (a
    gradient stop, a fade stop) stays on one line, as fit.json writes them."""
    pad, inner = "  " * indent, "  " * (indent + 1)
    if isinstance(value, dict):
        if not value:
            return "{}"
        return "{\n" + ",\n".join(f"{inner}{json.dumps(k)}: {dumps(v, indent + 1)}" for k, v in value.items()) + f"\n{pad}}}"
    if isinstance(value, (list, tuple)):
        if not value:
            return "[]"
        if all(not isinstance(v, (dict, list, tuple)) for v in value) and indent > 0 and len(value) <= 3:
            return "[" + ", ".join(dumps(v) for v in value) + "]"
        return "[\n" + ",\n".join(inner + dumps(v, indent + 1) for v in value) + f"\n{pad}]"
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        return _num(value)
    return json.dumps(value, ensure_ascii=False)


def write(file, value):
    with open(file, "w") as f:
        f.write(dumps(value) + "\n")
