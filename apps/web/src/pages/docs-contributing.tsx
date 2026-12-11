import { A, Code, DocsPage, P, Section } from "@/components/docs";
import { useTitle } from "@/lib/use-title";

const REPO_URL = "https://github.com/TeamPodlink/icons";

export function ContributingDocs() {
  useTitle("Contributing · Podcast Icon Studio");
  return (
    <DocsPage
      title="Contributing"
      intro="The collection grows by request and by PR. The one hard rule: artwork comes from the platform itself, never recreated by eye."
    >
      <Section title="Request a platform">
        <P>
          Missing a platform? Open a{" "}
          <A href={`${REPO_URL}/issues/new?template=request-icon.yml`}>
            Request an icon
          </A>{" "}
          issue with the platform&apos;s App Store or Google Play link.
          Extracting a Liquid Glass bundle requires macOS and maintainer
          tooling, so maintainers source the artwork for requests.
        </P>
        <P>
          <strong>App developers:</strong> export the <code>.icon</code> file
          from Icon Composer or your Xcode project and attach it to a{" "}
          <A href={`${REPO_URL}/issues/new?template=submit-icon.yml`}>
            Submit an icon
          </A>{" "}
          issue, or open a PR directly. A developer-submitted bundle is
          authoritative and doubles as permission to include the icon.
        </P>
      </Section>

      <Section title="Artwork policy">
        <P>
          Every icon must come from the platform&apos;s own official artwork:
          the app&apos;s shipped icon bundle, or brand assets the platform
          publishes itself. Only official, current icons are accepted: no
          fan redesigns, no mockups, no recreating a logo by eye. Where no
          official vector exists, maintainers fit a drawing to the shipped
          icon and keep it only when it measures closer.
        </P>
      </Section>

      <Section title="What a platform PR contains">
        <P>
          One folder per platform, <code>platforms/&lt;id&gt;/</code> (flat
          lowercase id, e.g. <code>pocketcasts</code>):
        </P>
        <Code>{`platforms/overcast/
  meta.json       name, active, categories, url, added (YYYY-MM-DD),
                  flatSource, guidelinesUrl, aliases
  icon.svg        flat 32×32 full-bleed square (viewBox "0 0 32 32")
  Overcast.icon/  Liquid Glass bundle (Icon Composer format)`}</Code>
        <P>
          A PR with <code>meta.json</code> and an official{" "}
          <code>icon.svg</code> is complete: maintainers add the Liquid
          Glass bundle and render it. App developers can include their own{" "}
          <code>.icon</code> bundle. Run <code>pnpm validate</code> before
          opening the PR. CI runs the same checks. Don&apos;t commit rendered
          images.
        </P>
      </Section>

      <Section title="The deep version">
        <P>
          Field reference, icon rules, checks, and maintainer tooling live in
          the repo&apos;s{" "}
          <A href={`${REPO_URL}/blob/main/CONTRIBUTING.md`}>
            CONTRIBUTING.md
          </A>
          .
        </P>
      </Section>
    </DocsPage>
  );
}
