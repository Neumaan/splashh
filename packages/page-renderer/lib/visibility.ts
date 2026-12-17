import { blockPublishSchema } from "@saas/api-contract";
import type {
  BlockDraft,
  BlockPublish,
  BlockVisibility,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";

/**
 * The D237 visibility seam v1 (T06.04): manual-hide and window filtering,
 * then the stable pinned partition. T06.10 replaces this with the full rules.
 */

/** A block in either shape the hosts may hold (draft or publish-complete). */
export type RenderableBlock = BlockDraft | BlockPublish;

/**
 * Filters draft blocks down to publish-complete ones: preview renders
 * validated content only (D231/D232), so an incomplete block is skipped, not
 * guessed at. Publish documents pass through unchanged.
 */
export function renderableBlocks(
  blocks: readonly RenderableBlock[] | undefined,
): readonly BlockPublish[] {
  if (blocks === undefined) {
    return [];
  }
  const complete: BlockPublish[] = [];
  for (const block of blocks) {
    const parsed = blockPublishSchema.safeParse(block);
    if (parsed.success) {
      complete.push(parsed.data);
    }
  }
  return complete;
}

function instantOf(now: Date | string): number {
  return now instanceof Date ? now.getTime() : Date.parse(now);
}

function windowInstant(value: string): number {
  return Date.parse(value);
}

/**
 * A start is inclusive and an end is exclusive (D237); either may be omitted.
 */
function isWithinWindow(visibility: BlockVisibility, instant: number): boolean {
  const started =
    visibility.startsAt === undefined ||
    instant >= windowInstant(visibility.startsAt);
  const notEnded =
    visibility.endsAt === undefined ||
    instant < windowInstant(visibility.endsAt);
  return started && notEnded;
}

function isVisible(block: BlockPublish, instant: number): boolean {
  if (block.visibility.hidden) {
    return false;
  }
  return isWithinWindow(block.visibility, instant);
}

/**
 * The visible blocks at `now`: hidden and out-of-window blocks are removed
 * first, then the first `limits.pinnedBlocks` visible pinned blocks are
 * stably promoted to the front and the tail keeps its saved order (D237).
 */
export function visibleBlocks(
  blocks: readonly BlockPublish[],
  now: Date | string,
): readonly BlockPublish[] {
  const instant = instantOf(now);
  const visible = blocks.filter((block) => isVisible(block, instant));
  const pinned = visible
    .filter((block) => block.visibility.pinned)
    .slice(0, limits.pinnedBlocks);
  const promoted = new Set(pinned.map((block) => block.id));
  const tail = visible.filter((block) => !promoted.has(block.id));
  return [...pinned, ...tail];
}
