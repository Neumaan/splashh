import { BlockContent } from "./blocks.tsx";
import type { PageRendererProps } from "./props.ts";
import { renderableBlocks, visibleBlocks } from "./visibility.ts";

/**
 * The shared creator-page renderer (D230, ADR 0014): the profile `h1` and
 * the visible blocks in an `<ol>`, as pure markup scoped by `styles.css`.
 * The same component serves the editor's sandboxed preview and the public
 * host's server render; equal data, time and viewport produce equal markup.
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
 * no `h1` — preview renders validated content only.
 */
export function PageRenderer({
  document: pageDocument,
  now,
  width = "fluid",
  links = "inert",
  media,
  labels,
}: PageRendererProps) {
  const blocks = visibleBlocks(renderableBlocks(pageDocument.blocks), now);
  const displayName = pageDocument.profile?.displayName;
  const bio = pageDocument.profile?.bio;
  return (
    <article className={`spr-page spr-width-${width}`}>
      <header className="spr-profile">
        {displayName === undefined ? null : (
          <h1 className="spr-profile-name">{displayName}</h1>
        )}
        {bio === undefined || bio.length === 0 ? null : (
          <p className="spr-profile-bio">{bio}</p>
        )}
      </header>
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
            />
          </li>
        ))}
      </ol>
    </article>
  );
}
