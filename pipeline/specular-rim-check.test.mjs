import { test } from "node:test";
import assert from "node:assert/strict";
import { hasSpecularGlass, specularRimProblems } from "./specular-rim-check.mjs";

const group = (g, layers) => ({ groups: [{ ...g, layers }] });

test("specular counts only on a visible glass layer in Default", () => {
  assert.equal(hasSpecularGlass(group({ specular: true }, [{ glass: true }])), true);
  // podcastparrot / tunein: specular on, glass off in Default
  assert.equal(hasSpecularGlass(group({ specular: true }, [{ "glass-specializations": [{ value: false }, { appearance: "dark", value: true }] }])), false);
  assert.equal(hasSpecularGlass(group({ "specular-specializations": [{ value: true }] }, [{ "glass-specializations": [{ value: true }] }])), true);
  assert.equal(hasSpecularGlass(group({ specular: false }, [{ glass: true }])), false);
  assert.equal(hasSpecularGlass(group({ specular: true, hidden: true }, [{ glass: true }])), false);
  assert.equal(hasSpecularGlass(group({ specular: true }, [{ glass: true, hidden: true }])), false);
});

const needs = group({ specular: true }, [{ glass: true }]);
const rimmed = '<svg><g id="demo-specular-1"/></svg>';

test("a missing rim fails; a present rim or a listed exception passes", () => {
  assert.equal(specularRimProblems({ id: "demo", iconJson: needs, svg: "<svg/>" }).length, 1);
  assert.deepEqual(specularRimProblems({ id: "demo", iconJson: needs, svg: rimmed }), []);
  assert.deepEqual(specularRimProblems({ id: "demo", iconJson: needs, svg: "<svg/>", exception: "why" }), []);
});

test("stale exceptions fail", () => {
  assert.equal(specularRimProblems({ id: "demo", iconJson: needs, svg: rimmed, exception: "why" }).length, 1);
  assert.equal(specularRimProblems({ id: "demo", iconJson: group({ specular: false }, [{ glass: true }]), svg: "<svg/>", exception: "why" }).length, 1);
});
