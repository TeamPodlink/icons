import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { unmarkedEffects } from "./glass-markers.mjs";

const read = (id) => readFileSync(new URL(`../platforms/${id}/icon.svg`, import.meta.url), "utf8");
const unmark = (svg) => svg.replace(/\sdata-(?:variant|flat-[a-z-]+)="[^"]*"/g, "");

test("every marked source passes", () => {
  for (const id of ["apple", "youtube", "overcast", "moonfm", "tunein", "spotify"]) assert.deepEqual(unmarkedEffects(id, read(id)), []);
});

test("an unmarked effect fails: rims, material shadows, fades, cutout shadows, refraction", () => {
  const problems = unmarkedEffects("youtube", unmark(read("youtube"))).join("\n");
  for (const ref of ["youtube-material-1-shadow", "youtube-material-1-hole-shadow", "youtube-specular-1"])
    assert.match(problems, new RegExp(`"${ref}"`));
  assert.match(unmarkedEffects("youtubemusic", unmark(read("youtubemusic"))).join("\n"), /"youtubemusic-material-translucency-mask"/);
  assert.match(unmarkedEffects("apple", unmark(read("apple"))).join("\n"), /"apple-refraction"/);
});

test("a brand-authored filter passes only through the allowlist", () => {
  assert.deepEqual(unmarkedEffects("queue", read("queue")), []);
  assert.equal(unmarkedEffects("notqueue", read("queue")).length, 2);
});

test("a malformed marker fails", () => {
  assert.match(unmarkedEffects("x", '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><g data-variant="glas"/></svg>')[0], /must be "glass" or "flat"/);
});
