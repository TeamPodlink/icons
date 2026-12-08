import { A, Code, DocsPage, P, Section } from "@/components/docs";
import { useTitle } from "@/lib/use-title";

export function PackagesDocs() {
  useTitle("Packages · refraction");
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
<PlatformIcon platform="pocketcasts" shape="square" />`}</Code>
        <P>
          <code>PlatformIcon</code> renders the flat vector clipped to a{" "}
          <code>shape</code> — <code>superellipse</code> (default) or{" "}
          <code>square</code>. Pass a platform ID or alias.
        </P>
      </Section>

      <Section title="Framework-agnostic core">
        <Code>{`import { getIconData, getPlatform, resolvePlatformId } from "@podlink/icons";

const data = getIconData("overcast"); // { viewBox, content } SVG strings
const p = getPlatform("pocket casts"); // aliases resolve too`}</Code>
        <P>
          The core entry exposes the platform list, alias resolution, and raw
          SVG data for building your own markup in any framework.
        </P>
      </Section>

      <Section title="Static SVGs">
        <Code>{`@podlink/icons/static/icons/<id>.svg         squircle
@podlink/icons/static/icons/<id>-square.svg  square`}</Code>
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
