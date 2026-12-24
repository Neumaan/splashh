import { BlockContent } from "./blocks.tsx";
import { ProfileContent } from "./profile.tsx";
import type { PageRendererProps } from "./props.ts";
import { themeStyle } from "./theme.ts";
import { renderableBlocks, visibleBlocks } from "./visibility.ts";

/**
 * The shared creator-page renderer (D230, ADR 0014): the profile `h1` and
 * the visible blocks in an `<ol>`, as pure markup scoped by `styles.css`.
 * The same component serves the editor's sandboxed preview and the public
 * host's server render; equal data, time and viewport produce equal markup.
 *
 * The public host passes `layout="split"` for the canvas desktop split;
 * narrow viewports keep the single column. Theme values arrive only through
 * the allowlisted CSS-variable seam and fall back to shared tokens.
 */

const ALIGNMENTS = {
  left: "spr-align-left",
  center: "spr-align-center",
  right: "spr-align-right",
} as const;

function alignmentClassOf(alignment: "left" | "center" | "right" | undefined) {
  return ALIGNMENTS[alignment ?? "left"];
}

/**
 * Renders the document at `now`: the public display name as the `h1` (D234),
 * then the renderable, visible blocks. A draft without a display name renders
 * no `h1`: preview renders validated content only.
 */
export function PageRenderer({
  document: pageDocument,
  now,
  width = "fluid",
  links = "inert",
  media,
  labels,
  profileSelection,
  layout = "stack",
  theme,
  registry,
}: PageRendererProps) {
  const blocks = visibleBlocks(renderableBlocks(pageDocument.blocks), now);
  const style = themeStyle(theme);
  const pageClass = [
    "spr-page",
    `spr-width-${width}`,
    `spr-layout-${layout}`,
  ].join(" ");
  return (
    <article className={pageClass} style={style}>
      <ProfileContent
        profile={pageDocument.profile}
        links={links}
        media={media}
        labels={labels}
        selection={profileSelection}
      />
      <ol className="spr-blocks">
        {blocks.map((block) => (
          <li
            key={block.id}
            className={`spr-block spr-block-${block.type} ${alignmentClassOf(block.placement.alignment)}`}
          >
            <BlockContent
              block={block}
              links={links}
              media={media}
              labels={labels}
              theme={theme}
              registry={registry}
            />
          </li>
        ))}
      </ol>
    </article>
  );
}
