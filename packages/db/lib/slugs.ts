import { and, eq, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";

import { addDays } from "./dates";
import { releasePageMediaHolds } from "./media";
import { ownedBy } from "./owned-by";
import { schema } from "../schema";

type Db = NodePgDatabase<typeof schema>;
type DbTx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type SlugExecutor = Db | DbTx;

export async function checkSlugStatus(
  db: SlugExecutor,
  slug: string,
  now: Date,
): Promise<"available" | "taken" | "cooldown"> {
  const [claim] = await db
    .select({
      status: schema.slugClaims.status,
      reusableAt: schema.slugClaims.reusableAt,
    })
    .from(schema.slugClaims)
    .where(eq(schema.slugClaims.slug, slug))
    .limit(1);
  if (claim === undefined) {
    return "available";
  }
  if (claim.status === "active") {
    return "taken";
  }
  return claim.reusableAt !== null && claim.reusableAt > now
    ? "cooldown"
    : "available";
}

export type ClaimSlugResult =
  | { readonly ok: true; readonly pageId: string; readonly slug: string }
  | { readonly ok: false; readonly reason: "taken" | "cooldown" };

export type RenameSlugResult =
  | { readonly ok: true; readonly oldSlug: string; readonly newSlug: string }
  | { readonly ok: false; readonly reason: "taken" | "cooldown" | "not_found" };

async function lockSlugsInOrder(
  tx: DbTx,
  slugs: readonly string[],
): Promise<void> {
  for (const slug of [...new Set(slugs)].toSorted()) {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${slug}))`);
  }
}

async function upsertActiveClaim(
  tx: DbTx,
  input: {
    readonly slug: string;
    readonly pageId: string;
    readonly userId: string;
    readonly now: Date;
  },
): Promise<boolean> {
  const [claimed] = await tx
    .insert(schema.slugClaims)
    .values({
      slug: input.slug,
      pageId: input.pageId,
      userId: input.userId,
      status: "active",
      claimedAt: input.now,
      reusableAt: null,
    })
    .onConflictDoUpdate({
      target: schema.slugClaims.slug,
      set: {
        pageId: input.pageId,
        userId: input.userId,
        status: "active",
        claimedAt: input.now,
        reusableAt: null,
      },
      setWhere: sql`${schema.slugClaims.status} = 'cooldown' and ${schema.slugClaims.reusableAt} <= ${input.now}`,
    })
    .returning({ slug: schema.slugClaims.slug });
  return claimed !== undefined;
}

/**
 * Creates a page row and its active slug claim in one transaction body so the
 * row and the claim commit together or not at all (D191, D234). Shared by the
 * onboarding claim, `createOwnedPage` and `duplicateOwnedPage`.
 */
export async function insertPageRowWithClaim(
  tx: DbTx,
  input: {
    readonly userId: string;
    readonly slug: string;
    readonly title: string | null;
    readonly pageId?: string | undefined;
    readonly now: Date;
  },
): Promise<ClaimSlugResult> {
  await lockSlugsInOrder(tx, [input.slug]);
  const currentStatus = await checkSlugStatus(tx, input.slug, input.now);
  if (currentStatus !== "available") {
    return { ok: false, reason: currentStatus };
  }

  const [page] = await tx
    .insert(schema.pages)
    .values({
      ...(input.pageId === undefined ? {} : { id: input.pageId }),
      userId: input.userId,
      slug: input.slug,
      title: input.title,
      createdAt: input.now,
      updatedAt: input.now,
    })
    .returning({ id: schema.pages.id });
  if (page === undefined) {
    throw new Error("Expected page insert to return id");
  }

  const claimed = await upsertActiveClaim(tx, {
    slug: input.slug,
    pageId: page.id,
    userId: input.userId,
    now: input.now,
  });
  if (!claimed) {
    await tx.delete(schema.pages).where(eq(schema.pages.id, page.id));
    const status = await checkSlugStatus(tx, input.slug, input.now);
    return {
      ok: false,
      reason: status === "cooldown" ? "cooldown" : "taken",
    };
  }
  return { ok: true, pageId: page.id, slug: input.slug };
}

/**
 * Creates the creator's first page row and atomically claims or reclaims the
 * slug in one transaction so concurrent claims have exactly one winner (D191).
 * D234 collects the page title together with the slug, so the claim now stores
 * the management title on the row; a legacy claim without one keeps `null`.
 */
export function claimInitialPageSlug(
  db: Db,
  input: {
    readonly userId: string;
    readonly slug: string;
    readonly title?: string | undefined;
    readonly now: Date;
  },
): Promise<ClaimSlugResult> {
  return db.transaction(async (tx) => {
    const claimed = await insertPageRowWithClaim(tx, {
      userId: input.userId,
      slug: input.slug,
      title: input.title ?? null,
      now: input.now,
    });
    if (!claimed.ok) {
      return claimed;
    }

    await tx
      .update(schema.user)
      .set({ onboardingStep: "theme", updatedAt: input.now })
      .where(
        and(
          eq(schema.user.id, input.userId),
          sql`${schema.user.onboardingStep} in ('account', 'slug')`,
        ),
      );

    return claimed;
  });
}

export async function findOwnedPage(
  tx: DbTx,
  pageId: string,
  userId: string,
): Promise<{ readonly id: string; readonly slug: string } | undefined> {
  const [page] = await tx
    .select({ id: schema.pages.id, slug: schema.pages.slug })
    .from(schema.pages)
    .where(and(eq(schema.pages.id, pageId), ownedBy(schema.pages, userId)))
    .limit(1);
  return page;
}

async function moveSlugToCooldown(
  tx: DbTx,
  slug: string,
  reusableAt: Date,
): Promise<void> {
  await tx
    .update(schema.slugClaims)
    .set({ status: "cooldown", pageId: null, userId: null, reusableAt })
    .where(eq(schema.slugClaims.slug, slug));
}

/**
 * Renames an owned page to a new slug while moving the previous slug into the
 * 30-day cooldown namespace in one atomic transaction (D191).
 */
export function renamePageSlug(
  db: Db,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly newSlug: string;
    readonly cooldownDays: number;
    readonly now: Date;
  },
): Promise<RenameSlugResult> {
  const reusableAt = addDays(input.now, input.cooldownDays);
  return db.transaction(async (tx) => {
    const existing = await findOwnedPage(tx, input.pageId, input.userId);
    if (existing === undefined) {
      return { ok: false, reason: "not_found" };
    }
    if (existing.slug === input.newSlug) {
      return { ok: true, oldSlug: existing.slug, newSlug: input.newSlug };
    }
    await lockSlugsInOrder(tx, [existing.slug, input.newSlug]);
    const status = await checkSlugStatus(tx, input.newSlug, input.now);
    if (status !== "available") {
      return { ok: false, reason: status };
    }
    await tx
      .update(schema.pages)
      .set({ slug: input.newSlug, updatedAt: input.now })
      .where(
        and(
          eq(schema.pages.id, existing.id),
          ownedBy(schema.pages, input.userId),
        ),
      );
    await moveSlugToCooldown(tx, existing.slug, reusableAt);
    const claimed = await upsertActiveClaim(tx, {
      slug: input.newSlug,
      pageId: existing.id,
      userId: input.userId,
      now: input.now,
    });
    if (!claimed) {
      return { ok: false, reason: "taken" };
    }
    return { ok: true, oldSlug: existing.slug, newSlug: input.newSlug };
  });
}

export function releasePageSlugToCooldown(
  db: Db,
  input: {
    readonly userId: string;
    readonly pageId: string;
    readonly cooldownDays: number;
    readonly now: Date;
  },
): Promise<string | undefined> {
  const reusableAt = addDays(input.now, input.cooldownDays);
  return db.transaction(async (tx) => {
    const page = await findOwnedPage(tx, input.pageId, input.userId);
    if (page === undefined) {
      return undefined;
    }
    await moveSlugToCooldown(tx, page.slug, reusableAt);
    // D239: permanent page deletion ends recovery for that page, so every
    // active hold associated with it (including working-copy holds whose own
    // scope id is arbitrary) is released explicitly before the FK nulls them.
    await releasePageMediaHolds(tx, {
      userId: input.userId,
      pageId: page.id,
      now: input.now,
    });
    await tx
      .delete(schema.pages)
      .where(
        and(eq(schema.pages.id, page.id), ownedBy(schema.pages, input.userId)),
      );
    return page.slug;
  });
}

export function listUserPages(
  db: Db,
  userId: string,
): Promise<
  Array<{
    readonly id: string;
    readonly slug: string;
    readonly publishedAt: Date | null;
    readonly createdAt: Date;
  }>
> {
  return db
    .select({
      id: schema.pages.id,
      slug: schema.pages.slug,
      publishedAt: schema.pages.publishedAt,
      createdAt: schema.pages.createdAt,
    })
    .from(schema.pages)
    .where(ownedBy(schema.pages, userId));
}
