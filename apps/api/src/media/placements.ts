/**
 * Shared structural reader for image placements in page documents (T06.11,
 * D238): publish readiness, duplicate registration and live-media cleanup
 * all walk blocks/children the same way.
 */

export interface ImagePlacementNode {
  readonly assetId: string;
  readonly blockId: string | undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readImageNode(
  node: Record<string, unknown>,
): ImagePlacementNode | undefined {
  if (node["type"] !== "image" || !isRecord(node["data"])) {
    return undefined;
  }
  const assetId = node["data"]["assetId"];
  if (typeof assetId !== "string") {
    return undefined;
  }
  return {
    assetId,
    blockId: typeof node["id"] === "string" ? node["id"] : undefined,
  };
}

function walkNodes(
  nodes: readonly unknown[],
  found: ImagePlacementNode[],
): void {
  for (const node of nodes) {
    if (!isRecord(node)) {
      continue;
    }
    const placement = readImageNode(node);
    if (placement !== undefined) {
      found.push(placement);
    }
    if (Array.isArray(node["blocks"])) {
      walkNodes(node["blocks"], found);
    }
    if (Array.isArray(node["children"])) {
      walkNodes(node["children"], found);
    }
  }
}

export function collectImagePlacements(
  document: unknown,
): readonly ImagePlacementNode[] {
  if (!isRecord(document) || !Array.isArray(document["blocks"])) {
    return [];
  }
  const found: ImagePlacementNode[] = [];
  walkNodes(document["blocks"], found);
  return found;
}

export function collectImageAssetIds(document: unknown): readonly string[] {
  return collectImagePlacements(document).map((placement) => placement.assetId);
}
