// Guard: a flat whose Liquid Glass bundle puts specular on a glass layer
// in the Default appearance must carry the specular rim
// (`<g id="<id>-specular-<n>">`, written by specular-flat.mjs), or be listed
// in pipeline/specular-exceptions.json with the reason it has none.
// Rule and law: pipeline/README.md, "The specular rim in the flats".

/** Default-appearance value of an icon.json key: the plain key, else the
 *  appearance-less entry of `<key>-specializations` (the reading
 *  audit-facet-drift.mjs's glassLayers() uses; an absent key is off). */
const light = (node, key) =>
  node[key] ?? node[`${key}-specializations`]?.find((s) => !s.appearance && !s.idiom)?.value;

/** True when some visible Default group has specular on and holds a
 *  visible layer with glass on — the case where ictool draws the rim. */
export function hasSpecularGlass(iconJson) {
  return (iconJson.groups ?? []).some(
    (g) =>
      !light(g, "hidden") &&
      light(g, "specular") === true &&
      (g.layers ?? []).some((l) => !light(l, "hidden") && light(l, "glass") === true)
  );
}

export const hasRim = (id, svg) => new RegExp(`\\bid="${id}-specular-\\d`).test(svg ?? "");

/** Problems for one platform. `exception` is the listed reason, if any. */
export function specularRimProblems({ id, iconJson, svg, exception }) {
  const needs = hasSpecularGlass(iconJson);
  const rim = hasRim(id, svg);
  if (exception !== undefined) {
    if (!needs) return [`${id}: listed in pipeline/specular-exceptions.json but its bundle has no Default specular glass layer — remove the entry`];
    if (rim) return [`${id}: listed in pipeline/specular-exceptions.json but icon.svg now has the specular rim — remove the entry`];
    return [];
  }
  if (needs && svg !== null && !rim)
    return [
      `${id}: the bundle puts specular on a glass layer (Default) but icon.svg has no specular rim. ` +
        `Add it with \`node pipeline/specular-flat.mjs apply --only ${id} --layer "<selector>"\`, ` +
        `or list ${id} in pipeline/specular-exceptions.json with the reason`,
    ];
  return [];
}
