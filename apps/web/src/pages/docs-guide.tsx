import { A, Code, DocsPage, P, Section } from "@/components/docs";
import { useTitle } from "@/lib/use-title";

const REPO_URL = "https://github.com/TeamPodlink/icons";

export function GuideDocs() {
  useTitle("Guide · Podcast Icon Studio");
  return (
    <DocsPage
      title="Guide"
      intro="How to browse, download, and embed podcast platform icons."
    >
      <Section title="Categories">
        <Code>{`All icons           /                    Popular
Podcasts            /podcasts            Popular
Music               /music               Popular
Membership          /membership          A-Z
Support             /support             A-Z
Social              /social              A-Z
Video               /video               A-Z
Resources           /resources           A-Z`}</Code>
        <P>
          A platform in several categories appears in each. The last column
          is the default sort: Popular follows OP3 download share, which
          measures podcast apps (and music apps by their podcast listening)
          and none of the others, so those open A-Z.
        </P>
      </Section>

      <Section title="Browse and search">
        <P>
          Search matches platform names, ids, and aliases (fuzzy) within
          the grid you are on. Sort by Popular, Latest (first-addition
          date), A-Z, or File size (largest first; each card shows the size
          of its SVG). Both persist in the URL as <code>?search</code> and{" "}
          <code>?sort</code>, so filtered views are shareable links. On an
          icon's page, ← and → step through the grid you opened it from.
        </P>
      </Section>

      <Section title="Glass and Flat">
        <P>
          Every icon comes in two variants. <strong>Glass</strong>, the
          default and the look of the grids, adds lighting that
          approximates Apple's Liquid Glass. <strong>Flat</strong> is the
          mark as the brand drew it, with no added effects. Many brand
          guidelines forbid modified marks; use Flat there. Switch with
          the Liquid Glass and Flat buttons above any grid or on an
          icon's page.
        </P>
        <P>
          The site serves the superellipse shape. The iOS and Square shapes
          are in the npm package; see <A href="/docs/packages">Packages</A>.
        </P>
      </Section>

      <Section title="Per-icon downloads">
        <P>
          Open an icon to copy or download its SVG in the variant you
          chose. With Liquid Glass chosen, you also get its Liquid Glass
          rendition: a 1024px PNG, AVIF and WebP from 32 to 512px, and
          embed HTML. Right-click a card for the same actions without
          opening it.
        </P>
      </Section>

      <Section title="Hotlinking">
        <P>
          The fastest correct Liquid Glass embed is{" "}
          <strong>Embed HTML</strong> in an icon's Copy menu, with Liquid Glass selected
          (or a card's right-click menu). You get a complete{" "}
          <code>&lt;picture&gt;</code>{" "}
          element with AVIF and WebP sources at 1x and 2x for a 64px icon,
          plus a lazy-loading <code>&lt;img&gt;</code> fallback.
        </P>
        <Code>{`<picture>
  <source type="image/avif" srcset=".../overcast-64.avif 1x, .../overcast-128.avif 2x">
  <source type="image/webp" srcset=".../overcast-64.webp 1x, .../overcast-128.webp 2x">
  <img src=".../overcast-64.webp" alt="Overcast app icon"
       width="64" height="64" loading="lazy">
</picture>`}</Code>
        <P>
          Assets are served from an immutable release prefix on the asset
          CDN — files under a published release never change, so hotlinking
          is safe and cache-friendly. A 32px-CSS icon costs ~2 KB as AVIF.
        </P>
        <Code>{`https://icon-assets.podlink.com/<release>/<slug>-<size>.avif|.webp
https://icon-assets.podlink.com/<release>/<slug>.png   ← 1024px PNG

<release> e.g. 0.2.0 · <slug> platform id, e.g. overcast
<size> 32 | 64 | 128 | 256 | 512`}</Code>
      </Section>

      <Section title="Bulk download">
        <P>
          Each asset release is also attached to the corresponding{" "}
          <A href={`${REPO_URL}/releases`}>GitHub Release</A> as{" "}
          <code>assets-&lt;release&gt;.zip</code> — every raster plus the
          release manifest, for offline or build-time use.
        </P>
        <P>
          For the flat vectors as an npm package, see{" "}
          <A href="/docs/packages">Packages</A>.
        </P>
      </Section>
    </DocsPage>
  );
}
