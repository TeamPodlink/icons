import assert from "node:assert/strict";
import test from "node:test";
import { changelogSection, nextVersion, startRelease } from "./release-notes.mjs";

const log = (sections) => `# Changelog\n\n## Unreleased\n\n${sections}\n\n## 1.1.0\n\n### Breaking\n\n- Old.\n`;

test("the notes decide the bump, ignoring older releases", () => {
  assert.equal(nextVersion("1.1.0", log("### Changed\n\n- A.")), "1.1.1");
  assert.equal(nextVersion("1.1.0", log("### Changed\n\n- A.\n\n### Added\n\n- B.")), "1.2.0");
  assert.equal(nextVersion("1.1.0", log("### Added\n\n- B.\n\n### Breaking\n\n- C.")), "2.0.0");
});

test("an explicit version or bump wins, and must be newer", () => {
  const changed = log("### Changed\n\n- A.");
  assert.equal(nextVersion("1.1.0", changed, "minor"), "1.2.0");
  assert.equal(nextVersion("1.9.0", changed, "1.10.0"), "1.10.0");
  assert.throws(() => nextVersion("1.1.0", changed, "1.1.0"), /not newer/);
  assert.throws(() => nextVersion("1.1.0", changed, "1.0.9"), /not newer/);
  assert.throws(() => nextVersion("1.1.0", changed, "next"), /not a version/);
});

test("an empty or absent Unreleased section stops the release", () => {
  assert.throws(() => nextVersion("1.1.0", log("")), /nothing under/);
  assert.throws(() => nextVersion("1.1.0", "# Changelog\n\n## 1.1.0\n\n- Old.\n"), /nothing under/);
});

test("starting a release renames the section once", () => {
  const once = startRelease(log("### Added\n\n- B."), "1.2.0");
  assert.equal(changelogSection(once, "1.2.0"), "### Added\n\n- B.");
  assert.equal(changelogSection(once, "Unreleased"), null);
  assert.equal(startRelease(once, "1.2.0"), once);
  assert.equal(startRelease("## Unreleased  \n\n- B.\n", "1.2.0"), "## 1.2.0\n\n- B.\n");
});
