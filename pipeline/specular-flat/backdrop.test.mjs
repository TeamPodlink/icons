import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { DOMParser } from "@xmldom/xmldom";
import { initCanvasKit } from "@open-pencil/core";

test("a side band follows the plate and overlapping backdrop regions", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "specular-backdrop-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const src = join(dir, "before.svg"), out = join(dir, "after.svg");
  writeFileSync(src, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
    <path fill="#aaa" d="M0 0h32v32H0z"/>
    <g transform="translate(0 1)"><rect id="art" x="5" y="9" width="22" height="10" fill="#ea6040"/></g>
    <rect id="white" x="5" y="13" width="22" height="3" fill="#fff"/>
    <rect id="glass" x="12" y="5" width="8" height="20" fill="#fff"/>
  </svg>`);
  const apply = (...options) => {
    execFileSync(process.execPath, [
      fileURLToPath(new URL("../specular-flat.mjs", import.meta.url)),
      "apply", "--only", "netflix", "--src", src, "--out", out,
      "--layer", "#glass", "--parts", "shade", ...options,
    ]);
    return readFileSync(out, "utf8");
  };
  const legacy = apply();
  assert.equal(apply("--backdrop", "plate"), legacy);
  const svg = apply("--backdrop", "plate; #art => linear(0 10 0 20, #ea6040, #f08060); #white => none");
  const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
  const rim = doc.getElementById("netflix-specular-1");
  const [base, artwork] = Array.from(rim.getElementsByTagName("path"));
  assert.equal(rim.getElementsByTagName("path").length, 2);
  assert.match(legacy, new RegExp(`fill="${base.getAttribute("fill")}"`));
  assert.equal(artwork.getAttribute("fill"), "url(#netflix-specular-1-region-1-shade)");
  const ramp = doc.getElementById("netflix-specular-1-region-1-shade");
  assert.equal(ramp.getAttribute("gradientUnits"), "userSpaceOnUse");
  assert.equal(ramp.getElementsByTagName("stop").length, 2);

  const ck = await initCanvasKit();
  const paths = [base, artwork].map((element) => {
    const path = ck.Path.MakeFromSVGString(element.getAttribute("d"));
    if (element.getAttribute("fill-rule") === "evenodd") path.setFillType(ck.FillType.EvenOdd);
    return path;
  });
  for (const x of [11.94, 20.06]) {
    assert.deepEqual([8, 12, 14, 17, 22].map((y) => paths.map((path) => path.contains(x, y))), [
      [true, false], [false, true], [false, false], [false, true], [true, false],
    ]);
  }
  for (const path of paths) path.delete();
});
