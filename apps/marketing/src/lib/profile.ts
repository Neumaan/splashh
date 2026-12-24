import {
  publicPageSlugSchema,
  publicPageSnapshotSchema,
  type PageDocumentV1Publish,
  type ProviderEmbedProviderId,
  type PublicPageSnapshot,
  type SocialNetwork,
} from "@saas/api-contract";
import { contentSecurityPolicy, securityHeaders } from "@saas/config/headers";
import { limits } from "@saas/config/limits";
import {
  publicPageDeniedHeaders,
  publicPagePermission,
} from "@saas/config/public-cache";
import { routes } from "@saas/config/routes";
import { safeFetch } from "@saas/errors";
import {
  nextVisibilityTransition,
  type RendererLabels,
} from "@saas/page-renderer";

import { EMBED_TITLE_KEYS } from "./embed";
import { marketingTranslator, type MarketingMessageKey } from "./i18n";

/**
 * Public profile host helpers (Spec 7, T07.01): catalog-backed renderer labels,
 * the public snapshot read through `safeFetch`, and the response-header policy
 * shared by the SSR route. No creator or account field is read beyond the
 * strict public snapshot.
 */

const SOCIAL_NETWORK_KEYS = {
  instagram: "profile.socialNetworks.instagram",
  youtube: "profile.socialNetworks.youtube",
  tiktok: "profile.socialNetworks.tiktok",
  linkedin: "profile.socialNetworks.linkedin",
  x: "profile.socialNetworks.x",
  facebook: "profile.socialNetworks.facebook",
  threads: "profile.socialNetworks.threads",
  github: "profile.socialNetworks.github",
  spotify: "profile.socialNetworks.spotify",
  website: "profile.socialNetworks.website",
  email: "profile.socialNetworks.email",
  phone: "profile.socialNetworks.phone",
} as const satisfies Record<SocialNetwork, MarketingMessageKey>;

export function profileRendererLabels(): RendererLabels {
  const translator = marketingTranslator;
  const socialNetworks: Record<SocialNetwork, string> = {
    instagram: translator.format(SOCIAL_NETWORK_KEYS.instagram),
    youtube: translator.format(SOCIAL_NETWORK_KEYS.youtube),
    tiktok: translator.format(SOCIAL_NETWORK_KEYS.tiktok),
    linkedin: translator.format(SOCIAL_NETWORK_KEYS.linkedin),
    x: translator.format(SOCIAL_NETWORK_KEYS.x),
    facebook: translator.format(SOCIAL_NETWORK_KEYS.facebook),
    threads: translator.format(SOCIAL_NETWORK_KEYS.threads),
    github: translator.format(SOCIAL_NETWORK_KEYS.github),
    spotify: translator.format(SOCIAL_NETWORK_KEYS.spotify),
    website: translator.format(SOCIAL_NETWORK_KEYS.website),
    email: translator.format(SOCIAL_NETWORK_KEYS.email),
    phone: translator.format(SOCIAL_NETWORK_KEYS.phone),
  };
  const youtube = translator.format(EMBED_TITLE_KEYS.youtube);
  const vimeo = translator.format(EMBED_TITLE_KEYS.vimeo);
  const spotify = translator.format(EMBED_TITLE_KEYS.spotify);
  const appleMusic = translator.format(EMBED_TITLE_KEYS["apple-music"]);
  const soundcloud = translator.format(EMBED_TITLE_KEYS.soundcloud);
  const embedTitles: Record<ProviderEmbedProviderId, string> = {
    youtube,
    vimeo,
    spotify,
    "apple-music": appleMusic,
    soundcloud,
  };
  return {
    socialNetworks,
    video: translator.format("profile.video"),
    music: translator.format("profile.music"),
    embedTitles,
    opensInNewTab: translator.format("profile.opensInNewTab"),
    selectProfile: translator.format("profile.selectProfile"),
  };
}

export function publicPageRequestUrl(apiOrigin: string, slug: string): string {
  const origin = apiOrigin.replace(/\/+$/u, "");
  const query = new URLSearchParams({ slug }).toString();
  return `${origin}${routes.api.publicPage()}?${query}`;
}

export function publicPageViewEndpoint(apiOrigin: string): string {
  return `${apiOrigin.replace(/\/+$/u, "")}${routes.api.publicPageViews()}`;
}

export interface ProfileFetchResponse {
  readonly ok: boolean;
  readonly status: number;
  json(): Promise<unknown>;
}

export interface ProfileFetcher {
  get(url: string): Promise<ProfileFetchResponse>;
}

const defaultFetcher: ProfileFetcher = {
  get: (url) =>
    safeFetch.get(url, {
      throwHttpErrors: false,
    }),
};

export type PublicProfileSnapshotResult =
  | { readonly status: "ok"; readonly snapshot: PublicPageSnapshot }
  | { readonly status: "not-found" }
  | { readonly status: "unavailable" };

const NOT_FOUND_STATUS = 404;

export async function loadPublicProfileSnapshot(
  apiOrigin: string,
  rawSlug: string,
  fetcher: ProfileFetcher = defaultFetcher,
): Promise<PublicProfileSnapshotResult> {
  const slugResult = publicPageSlugSchema.safeParse(rawSlug);
  if (!slugResult.success) {
    return { status: "not-found" };
  }
  const slug = slugResult.data;
  let response: ProfileFetchResponse;
  try {
    response = await fetcher.get(publicPageRequestUrl(apiOrigin, slug));
  } catch {
    return { status: "unavailable" };
  }
  if (response.status === NOT_FOUND_STATUS) {
    return { status: "not-found" };
  }
  if (!response.ok) {
    return { status: "unavailable" };
  }
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return { status: "not-found" };
  }
  const parsed = publicPageSnapshotSchema.safeParse(payload);
  if (!parsed.success || parsed.data.slug !== slug) {
    return { status: "not-found" };
  }
  return { status: "ok", snapshot: parsed.data };
}

export function nextVisibilityTransitionMs(
  document: PageDocumentV1Publish,
  nowMs: number,
): number | null {
  const boundary = nextVisibilityTransition(document, new Date(nowMs));
  if (boundary === null) {
    return null;
  }
  const parsed = Date.parse(boundary);
  return Number.isFinite(parsed) ? parsed : null;
}

const AGE_PATTERN = /^\d+$/u;

export function parseInheritedAgeSeconds(header: string | null) {
  if (header === null || !AGE_PATTERN.test(header.trim())) {
    return 0;
  }
  const parsed = Number.parseInt(header.trim(), 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

export interface ProfileResponseHeaderInput {
  readonly apiOrigin: string;
  readonly nowMs: number;
  readonly verifiedAtMs?: number | undefined;
  readonly inheritedAgeSeconds?: number | undefined;
  readonly nextVisibilityTransitionMs?: number | null | undefined;
}

/**
 * Builds the complete public-profile response header set. The CSP has no
 * `frame-src` until O-S6-02 supplies an approved consent gate; the cache
 * headers come from the five-minute verified-public policy, never a local
 * literal. `Set-Cookie` and `Vary` are deliberately absent.
 */
export function profileResponseHeaders(
  input: ProfileResponseHeaderInput,
): Readonly<Record<string, string>> {
  const decision = publicPagePermission({
    verifiedAtMs: input.verifiedAtMs ?? input.nowMs,
    nowMs: input.nowMs,
    inheritedAgeSeconds: input.inheritedAgeSeconds ?? 0,
    nextVisibilityTransitionMs: input.nextVisibilityTransitionMs,
  });
  return {
    ...securityHeaders,
    "Content-Security-Policy": contentSecurityPolicy({
      apiOrigin: input.apiOrigin,
    }),
    ...decision.headers,
  };
}

export function profileUnavailableHeaders(
  apiOrigin: string,
): Readonly<Record<string, string>> {
  return {
    ...securityHeaders,
    "Content-Security-Policy": contentSecurityPolicy({ apiOrigin }),
    // Strict refusals are never stored at any layer; re-check public status
    // on every hit and never let an edge copy survive the refusal.
    ...publicPageDeniedHeaders(),
  };
}

export const profileBeaconMaxSourceChars = limits.publicBeacon.maxSourceChars;
