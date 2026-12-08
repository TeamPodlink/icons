import { test } from "node:test";
import assert from "node:assert/strict";
import { SceneGraph, FigmaAPI, exportFigFile, parseFigFile, initCanvasKit, SkiaRenderer, renderNodesToImage } from "@open-pencil/core";
import sharp from "sharp";
import { readFileSync } from "node:fs";
import { importIconSVG } from "./figma-svg.mjs";

// Parsed .fig files reuse node IDs. Use a renderer per document so cached
// paints from another fixture cannot be mistaken for this document's nodes.
async function renderFixture(graph, page, nodes, options) {
  const ck = await initCanvasKit();
  const renderer = new SkiaRenderer(ck, ck.MakeSurface(1, 1));
  renderer.viewportWidth = 1; renderer.viewportHeight = 1; renderer.dpr = 1;
  try {
    await renderer.loadFonts();
    await renderer.prepareForExport(graph, page, nodes);
    return renderNodesToImage(ck, renderer, graph, page, nodes, { format: "PNG", ...options });
  } finally { renderer.destroy(); }
}

for (const [id, strokes] of [["spreaker", true], ["podbean", true], ["airshow", false], ["podcastparrot", false]]) test(`${id}: ${strokes ? "outlined strokes" : "traced masks"} retain source appearance through .fig`, async () => {
  const source = readFileSync(new URL(`../platforms/${id}/icon.svg`, import.meta.url), "utf8");
  const graph = new SceneGraph();
  const figma = new FigmaAPI(graph);
  const report = { masks: 0, filters: 0, filterApproximations: [] };
  const component = figma.createComponent();
  component.name = "Fixture"; component.resize(32, 32); component.fills = []; component.clipsContent = true;
  component.appendChild(await importIconSVG(figma, source, report));
  const bytes = await exportFigFile(graph);
  const parsed = await parseFigFile(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  if (strokes) assert.ok(report.outlinedStrokes > 0);
  else assert.ok(report.masks > 0);
  assert.ok(![...parsed.nodes.values()].some((n) => n.type === "VECTOR" && n.strokes.length));
  const node = [...parsed.nodes.values()].find((n) => n.name === "Fixture");
  const page = [...parsed.nodes.values()].find((n) => n.type === "CANVAS" && !n.internalOnly);
  const rendered = await renderFixture(parsed, page.id, [node.id], { scale: 8, trimTransparent: false });
  const actual = await sharp(rendered).flatten({ background: "white" }).raw().toBuffer();
  const expected = await sharp(Buffer.from(source), { density: 576 }).flatten({ background: "white" }).raw().toBuffer();
  assert.equal(actual.length, expected.length);
  const rmse = Math.sqrt(actual.reduce((sum, value, i) => sum + (value - expected[i]) ** 2, 0) / actual.length);
  assert.ok(rmse < 2.5, `source/export pixel RMSE ${rmse.toFixed(3)} exceeds 2.5/255`);
});

test("the canvas rim on a rounded flat shape imports as outlined gradient fills", async () => {
  // packages/icons/scripts/build-static.ts generateIcon(), on a plain plate: the static <id>-ios.svg form.
  const { shapes } = await import("../packages/icons/src/core/shapes.ts");
  const source = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><mask id="x_m" width="32" height="32" x="0" y="0" maskUnits="userSpaceOnUse" style="mask-type:alpha"><path d="${shapes.ios.svgPath(32)}"/></mask><g mask="url(#x_m)"><svg viewBox="0 0 32 32" width="32" height="32"><path fill="#34343a" d="M0 0h32v32H0z"/></svg><g>${shapes.ios.specularRim(32, "x-rim-")}</g></g></svg>`;
  const graph = new SceneGraph();
  const figma = new FigmaAPI(graph);
  const report = { masks: 0, filters: 0, filterApproximations: [] };
  const component = figma.createComponent();
  component.name = "Fixture"; component.resize(32, 32); component.fills = []; component.clipsContent = true;
  component.appendChild(await importIconSVG(figma, source, report));
  const bytes = await exportFigFile(graph);
  const parsed = await parseFigFile(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  assert.equal(report.masks, 1);
  assert.equal(report.filters, 0);
  assert.equal(report.outlinedStrokes, 8);
  const vectors = [...parsed.nodes.values()].filter((n) => n.type === "VECTOR");
  assert.ok(!vectors.some((n) => n.strokes.length));
  assert.equal(vectors.filter((n) => n.fills.some((f) => f.type === "GRADIENT_RADIAL")).length, 8);
  const node = [...parsed.nodes.values()].find((n) => n.name === "Fixture");
  const page = [...parsed.nodes.values()].find((n) => n.type === "CANVAS" && !n.internalOnly);
  const rendered = await renderFixture(parsed, page.id, [node.id], { scale: 8, trimTransparent: false });
  const actual = await sharp(rendered).flatten({ background: "white" }).raw().toBuffer();
  const expected = await sharp(Buffer.from(source), { density: 576 }).flatten({ background: "white" }).raw().toBuffer();
  assert.equal(actual.length, expected.length);
  const rmse = Math.sqrt(actual.reduce((sum, value, i) => sum + (value - expected[i]) ** 2, 0) / actual.length);
  assert.ok(rmse < 2.5, `source/export pixel RMSE ${rmse.toFixed(3)} exceeds 2.5/255`);
  // The rim survived: the top-centre edge is lit, the plate's centre is not.
  const { data, info } = await sharp(rendered).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const green = (x, y) => data[(y * info.width + x) * 4 + 1];
  assert.ok(green(info.width / 2, 1) > green(info.width / 2, info.height / 2) + 60, "top edge must carry the light");
});

test("nested SVG masks and gradients survive .fig serialization without a white viewport", async () => {
  const graph = new SceneGraph();
  const figma = new FigmaAPI(graph);
  const report = { masks: 0, filters: 0, filterApproximations: [] };
  const artwork = await importIconSVG(figma, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
    <mask id="circle" maskUnits="userSpaceOnUse" style="mask-type:alpha"><circle cx="16" cy="16" r="16" fill="white"/></mask>
    <g mask="url(#circle)"><svg width="32" height="32" viewBox="0 0 32 32"><defs>
      <linearGradient id="paint"><stop stop-color="#ff0000"/><stop offset="1" stop-color="#0000ff"/></linearGradient>
      <mask id="half" maskUnits="userSpaceOnUse"><rect width="16" height="32" fill="white"/><rect x="16" width="16" height="32" fill="black"/></mask>
    </defs><g mask="url(#half)"><rect width="32" height="32" fill="url(#paint)"/></g></svg></g>
  </svg>`, report);
  artwork.name = "Fixture";
  const bytes = await exportFigFile(graph);
  const parsed = await parseFigFile(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  const node = [...parsed.nodes.values()].find((n) => n.name === "Fixture");
  const page = [...parsed.nodes.values()].find((n) => n.type === "CANVAS" && !n.internalOnly);
  const image = await renderFixture(parsed, page.id, [node.id], { scale: 4, trimTransparent: false });
  const { data, info } = await sharp(image).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const pixel = (x, y) => [...data.subarray((y * info.width + x) * 4, (y * info.width + x) * 4 + 4)];
  assert.equal(report.masks, 2);
  assert.equal(pixel(0, 0)[3], 0, "circle must keep corners transparent");
  assert.equal(pixel(96, 64)[3], 0, "black luminance mask must hide right half");
  const [r, g, b, a] = pixel(32, 64);
  assert.ok(r > b && b > 20 && g < 5 && a > 250, "gradient must remain colored and opaque within mask");
  assert.ok([...parsed.nodes.values()].some((n) => n.fills.some((f) => f.type === "GRADIENT_LINEAR")));
  assert.ok(![...parsed.nodes.values()].some((n) => n.fills.some((f) => f.type === "IMAGE")));
});

test("apple: the rim shadow imports as a filled, blurred, dimmed copy of its layer", async () => {
  const source = readFileSync(new URL("../platforms/apple/icon.svg", import.meta.url), "utf8");
  const figma = new FigmaAPI(new SceneGraph());
  const report = { masks: 0, filters: 0, filterApproximations: [] };
  const artwork = await importIconSVG(figma, source, report);
  assert.equal(report.filters, 3);
  assert.deepEqual(report.filterApproximations, [1, 2, 3].map((n) => `apple-material-${n}-shadow`));
  const shadows = artwork.findAll((n) => n.effects?.some((e) => e.type === "LAYER_BLUR"));
  assert.equal(shadows.length, 3);
  // 0.747 flood opacity on the person, 0.19 of it as a filled shadow; sigma hypot(14, 18) px of 1024
  const person = shadows.reduce((a, b) => (a.opacity > b.opacity ? a : b));
  assert.ok(Math.abs(person.opacity - 0.747 * 0.19) < 1e-6);
  assert.ok(Math.abs(person.effects[0].radius - 2 * Math.hypot(14, 18) / 32) < 1e-3);
});

test("apple: the refraction band imports as paths under its own mask", async () => {
  const { sourceVariant } = await import("../packages/icons/scripts/variants.ts");
  const source = sourceVariant(readFileSync(new URL("../platforms/apple/icon.svg", import.meta.url), "utf8"), "glass");
  const figma = new FigmaAPI(new SceneGraph());
  const report = { masks: 0, filters: 0, filterApproximations: [] };
  const artwork = await importIconSVG(figma, source, report);
  // three translucency fades and the band
  assert.equal(report.masks, 4);
  const band = artwork.findAll((n) => n.name === "apple-refraction");
  // one copy under the mask frame; the band, the bowl and the bent inner disk in their fitted
  // gradients; the two bent light hairlines solid
  assert.equal(band.filter((n) => n.parent.isMask).length, 1);
  const paints = band.filter((n) => !n.parent.isMask)
    .map((n) => n.findAll((c) => c.type === "VECTOR").map((c) => c.fills[0].type));
  assert.deepEqual(paints, [
    ["GRADIENT_LINEAR"], ["GRADIENT_LINEAR"], ["GRADIENT_LINEAR"], ["SOLID"], ["SOLID"],
  ]);
});

test("apple flat: the glass effects stay out of the .fig and the artwork keeps its appearance", async () => {
  const { sourceVariant } = await import("../packages/icons/scripts/variants.ts");
  const source = sourceVariant(readFileSync(new URL("../platforms/apple/icon.svg", import.meta.url), "utf8"), "flat");
  const graph = new SceneGraph();
  const figma = new FigmaAPI(graph);
  const report = { masks: 0, filters: 0, filterApproximations: [] };
  const component = figma.createComponent();
  component.name = "Fixture"; component.resize(32, 32); component.fills = []; component.clipsContent = true;
  component.appendChild(await importIconSVG(figma, source, report));
  assert.equal(report.filters, 0);
  // One alpha mask: the refraction seen through the person, clipped to the
  // body (Apple's one kept glass effect, pipeline/README.md).
  assert.equal(report.masks, 1);
  const bytes = await exportFigFile(graph);
  const parsed = await parseFigFile(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  assert.ok(![...parsed.nodes.values()].some((n) => /-specular-|-refraction/.test(n.name ?? "")));
  assert.ok(![...parsed.nodes.values()].some((n) => n.effects?.length));
  const node = [...parsed.nodes.values()].find((n) => n.name === "Fixture");
  const page = [...parsed.nodes.values()].find((n) => n.type === "CANVAS" && !n.internalOnly);
  const rendered = await renderFixture(parsed, page.id, [node.id], { scale: 8, trimTransparent: false });
  const actual = await sharp(rendered).flatten({ background: "white" }).raw().toBuffer();
  const expected = await sharp(Buffer.from(source), { density: 576 }).flatten({ background: "white" }).raw().toBuffer();
  assert.equal(actual.length, expected.length);
  const rmse = Math.sqrt(actual.reduce((sum, value, i) => sum + (value - expected[i]) ** 2, 0) / actual.length);
  assert.ok(rmse < 2.5, `source/export pixel RMSE ${rmse.toFixed(3)} exceeds 2.5/255`);
});
