import { A, Code, DocsPage, P, Section } from "@/components/docs";
import { useTitle } from "@/lib/use-title";

const REPO_URL = "https://github.com/TeamPodlink/icons";

export function GuideDocs() {
  useTitle("Guide · Podlink Icons");
  return (
    <DocsPage
      title="Guide"
      intro="How to browse, download, and embed podcast platform icons."
    >
      <Section title="Liquid Glass and Vector">
        <Code>{`Liquid Glass  /         ground-truth renders of real .icon bundles by
                        Apple's own Icon Composer renderer, light +
                        dark renditions — served as rasters
Vector        /vector   flat 32×32 SVGs in Superellipse, iOS, and Square shapes`}</Code>
      </Section>

      <Section title="Browse and search">
        <P>
          Search matches platform names, ids, and aliases (fuzzy). Sort by
          Popular (OP3 download-share order, the default), Latest
          (first-addition date), A-Z, or File size (largest first; each
          card shows the size of the file you'd download). Both persist in the URL as{" "}
          <code>?search</code> and <code>?sort</code>, so filtered views are
          shareable links.
        </P>
      </Section>

      <Section title="Per-icon downloads">
        <P>
          Right-click a Liquid Glass card to copy or download its 1024px
          PNG or copy the embed HTML. PNG actions follow your color
          scheme. Vector cards offer SVGs. The same actions appear as
          buttons when you open a card.
        </P>
      </Section>

      <Section title="Dark renditions">
        <P>
          A Liquid Glass bundle that declares (or receives) a distinct dark
          rendition ships it as a parallel <code>-dark</code> asset set.
          The site swaps renditions with your color scheme. Bundles whose
          artwork is natively dark ship one set for both schemes.
        </P>
      </Section>

      <Section title="Hotlinking">
        <P>
          The fastest correct embed is <strong>Copy embed HTML</strong> —
          right-click a Liquid Glass card (or use the button on its detail
          page) and paste. You get a complete <code>&lt;picture&gt;</code>{" "}
          element: AVIF with a WebP fallback, 1x/2x renditions for a 64px
          icon, the dark rendition wired to{" "}
          <code>prefers-color-scheme</code> when one exists, and a
          lazy-loading <code>&lt;img&gt;</code> fallback. For example:
        </P>
        <Code>{`<picture>
  <source media="(prefers-color-scheme: dark)" type="image/avif"
          srcset=".../overcast-dark-64.avif 1x, .../overcast-dark-128.avif 2x">
  <source media="(prefers-color-scheme: dark)" type="image/webp"
          srcset=".../overcast-dark-64.webp 1x, .../overcast-dark-128.webp 2x">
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
        <P>URL anatomy, if you'd rather assemble your own:</P>
        <Code>{`https://icon-assets.podlink.com/<release>/<slug>[-dark]-<size>.avif|.webp
https://icon-assets.podlink.com/<release>/<slug>.png   ← 1024px PNG

<release> e.g. 0.2.0 · <slug> platform id, e.g. overcast
<size> 32 | 64 | 128 | 256 | 512 · -dark where a dark rendition exists`}</Code>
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
