import {
  linkBlockHandoff,
  type BlockPublish,
  type PageDocumentV1Publish,
} from "@saas/api-contract";
import {
  syncPublishedShortLinks,
  type PlatformDb,
  type PublishedShortLinkInput,
} from "@saas/db";
import { newShortcode } from "@saas/security";

import type {
  ShortLinkProvisioner,
  ShortLinkProvisionResult,
} from "../publish/ports";

/**
 * Publishes one stable short-link identity per web Link block (T07.03,
 * T07.02). The handoff owns the four-scheme split, so contact links stay
 * direct and only web links enter the redirect namespace. Hidden or expired
 * blocks keep their reserved code/row but are disabled; future scheduled
 * blocks stay enabled because they can appear without another publication.
 */
export function publishedShortLinks(
  document: PageDocumentV1Publish,
  now: Date,
): PublishedShortLinkInput[] {
  const links: PublishedShortLinkInput[] = [];
  for (const block of document.blocks) {
    if (block.type !== "link") {
      continue;
    }
    const handoff = linkBlockHandoff(block);
    if (handoff.kind !== "web") {
      continue;
    }
    links.push({
      blockId: block.id,
      targetUrl: handoff.destination,
      enabled: blockIsEnabled(block, now),
    });
  }
  return links;
}

function blockIsEnabled(block: BlockPublish, now: Date): boolean {
  if (block.visibility.hidden) {
    return false;
  }
  const endsAt = block.visibility.endsAt;
  return endsAt === undefined || Date.parse(endsAt) > now.getTime();
}

/**
 * Real T07.02 `ShortLinkProvisioner` port. Each successful publication syncs
 * live targets through `syncPublishedShortLinks`; drafts never call it, and
 * the stable row/code means a warmed identity lookup sees the switched target
 * on the next click.
 */
export function createShortLinkProvisioner(
  db: PlatformDb,
  generateCode: () => string = newShortcode,
): ShortLinkProvisioner {
  return {
    async ensureShortLinks(input): Promise<ShortLinkProvisionResult> {
      const result = await syncPublishedShortLinks(db, {
        userId: input.userId,
        pageId: input.pageId,
        links: publishedShortLinks(input.document, input.now),
        generateCode,
        now: input.now,
      });
      if (result.ok) {
        return { ok: true };
      }
      return { ok: false, reason: result.reason };
    },
  };
}
