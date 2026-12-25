import type { PageDocumentV1Publish } from "@saas/api-contract";

/**
 * Injected publication side-effect ports (T07.02). Upstream owners supply the
 * real implementations; absence fails closed where the step is required and
 * fails loudly with retries/alerts where the step is asynchronous.
 */

export type PublicationEntitlementVerdict =
  | { readonly entitled: true }
  | { readonly entitled: false; readonly reason: string };

/** T13.01's real entitlement evaluator plugs in here. */
export interface PublicationEntitlementPort {
  evaluatePublicationEntitlement(input: {
    readonly userId: string;
    readonly pageId: string;
    readonly now: Date;
  }): Promise<PublicationEntitlementVerdict>;
}

export type PublicationDestinationVerdict = "allow" | "block" | "unresolved";

/** T07.05's exact-destination evidence store plugs in here. */
export interface PublicationDestinationChecker {
  checkDestinations(input: {
    readonly userId: string;
    readonly pageId: string;
    readonly destinations: readonly string[];
    readonly now: Date;
    readonly recheckAfterHours: number;
    readonly evidenceHours: number;
  }): Promise<ReadonlyMap<string, PublicationDestinationVerdict>>;
}

export type ShortLinkProvisionResult =
  { readonly ok: true } | { readonly ok: false; readonly reason: string };

/** T07.03's short-link provisioner plugs in here. Must be idempotent. */
export interface ShortLinkProvisioner {
  ensureShortLinks(input: {
    readonly userId: string;
    readonly pageId: string;
    readonly revisionId: string;
    readonly document: PageDocumentV1Publish;
    readonly now: Date;
  }): Promise<ShortLinkProvisionResult>;
}

export type AsyncPublicationKind = "share_image" | "sitemap";

/** Enqueues non-blocking metadata work after confirmed publication. */
export interface PublicationQueuePort {
  enqueue(input: {
    readonly userId: string;
    readonly pageId: string;
    readonly publicationId: string;
    readonly kind: AsyncPublicationKind;
  }): Promise<void>;
}

/** Delayed follow-up that retries or advances the page's publication queue. */
export interface PublicationSchedulerPort {
  schedule(input: {
    readonly userId: string;
    readonly pageId: string;
    readonly dueAt: Date;
  }): Promise<void>;
}

/** Sends an operational alert when a non-blocking side effect never enqueued. */
export interface PublicationAlertPort {
  alert(input: {
    readonly subject: string;
    readonly text: string;
    readonly runId: string;
  }): Promise<void>;
}

export interface AsyncPublicationInput {
  readonly userId: string;
  readonly pageId: string;
  readonly publicationId: string;
  readonly revisionId: string;
  readonly slug: string;
  readonly document: PageDocumentV1Publish;
  readonly now: Date;
}

/** T07.09's share-image generator plugs in here. */
export interface ShareImageRegenerator {
  regenerate(input: AsyncPublicationInput): Promise<void>;
}

/** T07.10's sitemap data updater plugs in here. */
export interface SitemapUpdater {
  update(input: AsyncPublicationInput): Promise<void>;
}

export interface PublicationAsyncExecutors {
  readonly shareImage?: ShareImageRegenerator | undefined;
  readonly sitemap?: SitemapUpdater | undefined;
}
