import {
  linkDestinationKind,
  type BlockPublish,
  type PageDocumentV1Publish,
  type TextNode,
} from "@saas/api-contract";

/**
 * One creator-controlled external web destination extracted from a validated
 * publish document (T07.02/T07.05). The field path is relative to the block
 * (`data.destination`) or to the document (`profile.links.0.url`).
 */
export interface PublishDestination {
  readonly destination: string;
  readonly blockId: string | null;
  readonly field: string;
}

function pushWebDestination(
  destinations: PublishDestination[],
  destination: string,
  blockId: string | null,
  field: string,
): void {
  if (linkDestinationKind(destination) === "web") {
    destinations.push({ destination, blockId, field });
  }
}

function collectTextRuns(
  destinations: PublishDestination[],
  blockId: string,
  prefix: string,
  runs: readonly { type: "text" | "link"; destination?: string }[],
): void {
  runs.forEach((run, index) => {
    if (run.type === "link" && run.destination !== undefined) {
      pushWebDestination(
        destinations,
        run.destination,
        blockId,
        `${prefix}.${String(index)}.destination`,
      );
    }
  });
}

function collectTextNodes(
  destinations: PublishDestination[],
  blockId: string,
  prefix: string,
  nodes: readonly TextNode[],
): void {
  nodes.forEach((node, nodeIndex) => {
    const nodePrefix = `${prefix}.${String(nodeIndex)}`;
    if (node.type === "paragraph") {
      collectTextRuns(
        destinations,
        blockId,
        `${nodePrefix}.children`,
        node.children,
      );
      return;
    }
    node.items.forEach((item, itemIndex) => {
      const itemPrefix = `${nodePrefix}.items.${String(itemIndex)}`;
      collectTextRuns(
        destinations,
        blockId,
        `${itemPrefix}.children`,
        item.children,
      );
      if (item.sublist !== undefined) {
        collectTextNodes(destinations, blockId, `${itemPrefix}.sublist`, [
          item.sublist,
        ]);
      }
    });
  });
}

function blockIsEnabled(block: BlockPublish, now: Date): boolean {
  if (block.visibility.hidden) {
    return false;
  }
  const endsAt = block.visibility.endsAt;
  if (endsAt !== undefined && Date.parse(endsAt) <= now.getTime()) {
    return false;
  }
  return true;
}

function collectBlockDestinations(
  destinations: PublishDestination[],
  block: BlockPublish,
  now: Date,
): void {
  if (!blockIsEnabled(block, now)) {
    return;
  }
  switch (block.type) {
    case "link":
      pushWebDestination(
        destinations,
        block.data.destination,
        block.id,
        "data.destination",
      );
      return;
    case "image":
      if (block.data.destination !== undefined) {
        pushWebDestination(
          destinations,
          block.data.destination,
          block.id,
          "data.destination",
        );
      }
      return;
    case "text":
      collectTextNodes(destinations, block.id, "data.nodes", block.data.nodes);
      return;
    case "social-icons":
      block.data.items.forEach((item, index) => {
        pushWebDestination(
          destinations,
          item.url,
          block.id,
          `data.items.${String(index)}.url`,
        );
      });
      return;
    case "video":
    case "music":
      pushWebDestination(destinations, block.data.url, block.id, "data.url");
      return;
    case "header":
    case "divider":
      return;
  }
}

/**
 * Extracts every enabled external web destination from a publish-complete
 * document: link blocks, inline text links, image links, social/profile links
 * and provider share URLs. Hidden or permanently expired blocks are not
 * enabled; future scheduled blocks still count because they can appear later
 * without another publication. Contact mailto/tel links stay direct.
 */
export function collectPublishDestinations(
  document: PageDocumentV1Publish,
  now: Date,
): readonly PublishDestination[] {
  const destinations: PublishDestination[] = [];
  document.profile.links?.forEach((item, index) => {
    pushWebDestination(
      destinations,
      item.url,
      null,
      `profile.links.${String(index)}.url`,
    );
  });
  for (const block of document.blocks) {
    collectBlockDestinations(destinations, block, now);
  }
  return destinations;
}

export function uniqueDestinations(
  destinations: readonly PublishDestination[],
): readonly string[] {
  return [...new Set(destinations.map((entry) => entry.destination))];
}

/**
 * D235/T07.05 publication boundary: drafts may hold broad http(s) URLs, but
 * an external web destination is eligible to publish only as HTTPS on the
 * default port 443 with no embedded credentials. Contact links stay direct.
 */
export function isPublishableWebDestination(destination: string): boolean {
  let url: URL;
  try {
    url = new URL(destination);
  } catch {
    return false;
  }
  return (
    url.protocol === "https:" &&
    url.port === "" &&
    url.username === "" &&
    url.password === "" &&
    url.hostname.length > 0
  );
}
