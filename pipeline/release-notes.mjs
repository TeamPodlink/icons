// CHANGELOG and version rules for pipeline/release.mjs.

const HEADING = /^## (.+)$/gm;

/** Body of one `## <title>` section, trimmed; null when it is absent. */
export function changelogSection(changelog, title) {
  const headings = [...changelog.matchAll(HEADING)];
  const i = headings.findIndex((h) => h[1].trim() === title);
  if (i === -1) return null;
  const start = headings[i].index + headings[i][0].length;
  return changelog.slice(start, headings[i + 1]?.index).trim();
}

/** The version to release: explicit, bumped by name, or read from the notes. */
export function nextVersion(current, changelog, request) {
  const notes = changelogSection(changelog, "Unreleased");
  if (!notes) throw new Error("the CHANGELOG has nothing under ## Unreleased");
  const [major, minor, patch] = current.split(".").map(Number);
  const bump =
    request ?? (/^### Breaking/m.test(notes) ? "major" : /^### Added/m.test(notes) ? "minor" : "patch");
  if (bump === "major") return `${major + 1}.0.0`;
  if (bump === "minor") return `${major}.${minor + 1}.0`;
  if (bump === "patch") return `${major}.${minor}.${patch + 1}`;
  if (!/^\d+\.\d+\.\d+$/.test(bump)) throw new Error(`not a version: ${bump}`);
  const [a, b, c] = bump.split(".").map(Number);
  if ((a - major || b - minor || c - patch) <= 0) throw new Error(`${bump} is not newer than ${current}`);
  return bump;
}

/** Rename `## Unreleased` to the version. No change once it is renamed. */
export const startRelease = (changelog, version) =>
  changelog.replace(/^## Unreleased[ \t]*$/m, `## ${version}`);
