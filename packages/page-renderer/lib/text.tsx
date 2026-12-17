import type { InlineRunNode, TextNode } from "@saas/api-contract";
import type { LinkMode } from "./props.ts";

/**
 * Structured text rendering (D233): paragraphs, bold/italic runs, inline
 * links and ordered/unordered lists nested up to the three schema levels.
 * Inert inline links render without `href` exactly like block links.
 */

interface RunProps {
  readonly run: InlineRunNode;
  readonly links: LinkMode;
}

function InlineRun({ run, links }: RunProps) {
  if (run.type === "text") {
    if (run.bold === true && run.italic === true) {
      return (
        <strong className="spr-run">
          <em>{run.value}</em>
        </strong>
      );
    }
    if (run.bold === true) {
      return <strong className="spr-run">{run.value}</strong>;
    }
    if (run.italic === true) {
      return <em className="spr-run">{run.value}</em>;
    }
    return <span className="spr-run">{run.value}</span>;
  }
  return (
    <a
      className="spr-inline-link"
      href={links === "inert" ? undefined : run.destination}
    >
      {run.label}
    </a>
  );
}

interface TextListProps {
  readonly node: Extract<TextNode, { type: "list" }>;
  readonly links: LinkMode;
  readonly level: number;
}

function TextList({ node, links, level }: TextListProps) {
  const items = node.items.map((item, index) => (
    <li key={index} className="spr-list-item">
      {item.children.map((run, runIndex) => (
        <InlineRun key={runIndex} run={run} links={links} />
      ))}
      {item.sublist === undefined ? null : (
        <TextList node={item.sublist} links={links} level={level + 1} />
      )}
    </li>
  ));
  const className = `spr-list spr-list-level-${level}`;
  return node.ordered ? (
    <ol className={`${className} spr-list-ordered`}>{items}</ol>
  ) : (
    <ul className={`${className} spr-list-unordered`}>{items}</ul>
  );
}

interface TextNodesProps {
  readonly nodes: readonly TextNode[];
  readonly links: LinkMode;
}

/** Renders the text block's node tree (paragraphs first, then lists). */
export function TextNodes({ nodes, links }: TextNodesProps) {
  return (
    <div className="spr-text">
      {nodes.map((node, index) => {
        if (node.type === "paragraph") {
          return (
            <p key={index} className="spr-paragraph">
              {node.children.map((run, runIndex) => (
                <InlineRun key={runIndex} run={run} links={links} />
              ))}
            </p>
          );
        }
        return <TextList key={index} node={node} links={links} level={1} />;
      })}
    </div>
  );
}
