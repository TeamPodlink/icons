import { A, Code, DocsPage, P, Section } from "@/components/docs";
import { useTitle } from "@/lib/use-title";

export function PackagesDocs() {
  useTitle("Packages · Podcast Icon Studio");
  return (
    <DocsPage
      title="Packages"
      intro="@podlink/icons provides flat icons as React components, SVG data, and static SVG files."
    >
      <Section title="Install">
        <Code>{`npm i @podlink/icons`}</Code>
        <P>
          MIT-licensed code, zero runtime dependencies; React is an optional
          peer dependency (only the <code>/react</code> entry needs it).
        </P>
      </Section>

      <Section title="React components">
        <Code>{`import { PlatformIcon } from "@podlink/icons/react";

<PlatformIcon platform="overcast" size={32} />
<PlatformIcon platform="pocketcasts" shape="ios" />`}</Code>
        <P>
          The <code>shape</code> prop accepts <code>superellipse</code> (the
          default), <code>ios</code> (the Liquid Glass silhouette), or{" "}
          <code>square</code>. Pass a platform ID or alias.
        </P>
        <P>
          The two rounded shapes carry the Liquid Glass rim: light along the
          top and bottom edges, shade along the sides. Pass{" "}
          <code>specular={"{false}"}</code> for the plain shape.
        </P>
        <P>
          <code>variant="flat"</code> draws the artwork without the effects
          that approximate Liquid Glass (rims, shadows, fades) and without the
          canvas rim. The default is <code>glass</code>.
        </P>
      </Section>

      <Section title="Framework-agnostic core">
        <Code>{`import { getIconData, getPlatform, resolvePlatformId } from "@podlink/icons";

const data = getIconData("overcast"); // { viewBox, content } SVG strings
const flat = getIconData("overcast", "flat"); // without the glass effects
const p = getPlatform("pocket casts"); // aliases resolve too`}</Code>
        <P>
          The core entry exposes the platform list, alias resolution, and raw
          SVG data for building your own markup in any framework.
        </P>
        <Code>{`import { getPlatformsByCategory } from "@podlink/icons";

const music = getPlatformsByCategory("music").filter((platform) => platform.active);`}</Code>
      </Section>

      <Section title="Static SVGs">
        <Code>{`@podlink/icons/static/icons/<id>.svg         superellipse
@podlink/icons/static/icons/<id>-ios.svg     iOS squircle
@podlink/icons/static/icons/<id>-square.svg  square`}</Code>
        <P>
          Each has a flat twin: <code>&lt;id&gt;-flat.svg</code>,{" "}
          <code>&lt;id&gt;-flat-ios.svg</code>,{" "}
          <code>&lt;id&gt;-flat-square.svg</code>.
        </P>
      </Section>

      <Section title="Liquid Glass rasters">
        <P>
          Download Liquid Glass icons from the directory or embed them
          from the immutable CDN. See the <A href="/docs/guide">Guide</A>.
        </P>
      </Section>
    </DocsPage>
  );
}
