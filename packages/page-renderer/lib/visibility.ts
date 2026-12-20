import { blockPublishSchema } from "@saas/api-contract";
import type {
  BlockDraft,
  BlockPublish,
  BlockVisibility,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";

/**
 * The D237 visibility rules (T06.10): manual-hide and one-off window
 * filtering, then the stable pinned partition. Spec 7 bounds public HTML
 * caching by the next visibility transition.
 */

/** A block in either shape the hosts may hold (draft or publish-complete). */
export type RenderableBlock = BlockDraft | BlockPublish;

/**
 * A published snapshot block list the public host evaluates for visibility.
 * Draft documents are deliberately not accepted: draft edits never schedule
 * public work (D237).
 */
export interface VisibilityDocument {
  readonly blocks: readonly BlockPublish[];
}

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

function transitionBoundary(
  value: string | undefined,
  nowMs: number,
): number | undefined {
  if (value === undefined) {
    return undefined;
  }
  const boundary = Date.parse(value);
  if (!Number.isFinite(boundary) || !(boundary > nowMs)) {
    return undefined;
  }
  return boundary;
}

function boundaryInstantsOf(
  block: BlockPublish,
  nowMs: number,
): readonly number[] {
  const boundaries: number[] = [];
  for (const value of [block.visibility.startsAt, block.visibility.endsAt]) {
    const boundary = transitionBoundary(value, nowMs);
    if (boundary !== undefined) {
      boundaries.push(boundary);
    }
  }
  return boundaries;
}

function isVisibilityDocument(
  input: VisibilityDocument | readonly BlockPublish[],
): input is VisibilityDocument {
  return !Array.isArray(input);
}

/**
 * The earliest block schedule boundary strictly after `now`, as a canonical
 * UTC ISO instant, or `null` when no boundary remains (D237). Manual hide
 * wins, so a hidden block never contributes a transition; boundaries equal
 * to `now` have already taken effect. Spec 8 page publication time is not a
 * block schedule boundary.
 *
 * Spec 7's public host bounds its HTML cache lifetime by this instant so
 * cached HTML expires by the next visibility transition.
 */
export function nextVisibilityTransition(
  input: VisibilityDocument | readonly BlockPublish[],
  now: Date | string,
): string | null {
  const blocks = isVisibilityDocument(input) ? input.blocks : input;
  const nowMs = instantOf(now);
  let earliest = Number.POSITIVE_INFINITY;
  for (const block of blocks) {
    if (block.visibility.hidden) {
      continue;
    }
    for (const boundary of boundaryInstantsOf(block, nowMs)) {
      if (boundary < earliest) {
        earliest = boundary;
      }
    }
  }
  return Number.isFinite(earliest) ? new Date(earliest).toISOString() : null;
}
