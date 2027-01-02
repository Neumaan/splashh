import {
  linkBlockHandoff,
  type BlockPublish,
  type PageDocumentV1Publish,
  type SectionPublish,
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
 * A block inside a section inherits the ancestor's visibility (T08.06): a
 * hidden or expired section disables its children's short URLs too.
 */
export function publishedShortLinks(
  document: PageDocumentV1Publish,
  now: Date,
): PublishedShortLinkInput[] {
  const links: PublishedShortLinkInput[] = [];
  for (const item of document.blocks) {
    if (item.type === "section") {
      collectSectionLinks(links, item, now);
      continue;
    }
    if (item.type !== "link") {
      continue;
    }
    pushLink(links, item, now, true);
  }
  return links;
}

function collectSectionLinks(
  links: PublishedShortLinkInput[],
  section: SectionPublish,
  now: Date,
): void {
  const sectionEnabled = itemEnabled(section, now);
  for (const child of section.blocks) {
    if (child.type !== "link") {
      continue;
    }
    pushLink(links, child, now, sectionEnabled);
  }
}

function pushLink(
  links: PublishedShortLinkInput[],
  block: Extract<BlockPublish, { type: "link" }>,
  now: Date,
  ancestorEnabled: boolean,
): void {
  const handoff = linkBlockHandoff(block);
  if (handoff.kind !== "web") {
    return;
  }
  links.push({
    blockId: block.id,
    targetUrl: handoff.destination,
    enabled: ancestorEnabled && blockIsEnabled(block, now),
  });
}

function blockIsEnabled(block: BlockPublish, now: Date): boolean {
  return itemEnabled(block, now);
}

/** Shared enabled predicate over any top-level item's visibility (T08.06). */
function itemEnabled(
  item: Pick<BlockPublish, "visibility">,
  now: Date,
): boolean {
  if (item.visibility.hidden) {
    return false;
  }
  const endsAt = item.visibility.endsAt;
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
