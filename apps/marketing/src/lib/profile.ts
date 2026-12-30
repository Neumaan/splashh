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
  renewPublicPagePermission,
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
    carouselGroup: translator.format("profile.carouselGroup"),
    carouselPrevious: translator.format("profile.carouselPrevious"),
    carouselNext: translator.format("profile.carouselNext"),
    // The renderer replaces the tokens with the slide's numbers (T08.04).
    carouselPosition: translator.format("profile.carouselPosition", {
      position: POSITION_TOKEN,
      count: COUNT_TOKEN,
    }),
  };
}

const POSITION_TOKEN = "{position}";
const COUNT_TOKEN = "{count}";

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
  if (!slugResult.success || slugResult.data !== rawSlug) {
    // Reject padded or otherwise non-canonical aliases so the route and the
    // cache/purge key always agree on the canonical slug.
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

/**
 * Extracts the slug from the configured public-profile pathname
 * (`routes.marketing.profilePattern()`); any other path returns `undefined`
 * so the cache middleware never touches static or SSR routes.
 */
export function publicProfileSlugFromPathname(
  pathname: string,
): string | undefined {
  const marker = "{slug}";
  const pattern = routes.marketing.profilePattern();
  const markerIndex = pattern.indexOf(marker);
  if (markerIndex < 0) {
    return undefined;
  }
  const prefix = pattern.slice(0, markerIndex);
  const suffix = pattern.slice(markerIndex + marker.length);
  if (!pathname.startsWith(prefix) || !pathname.endsWith(suffix)) {
    return undefined;
  }
  const raw = pathname.slice(prefix.length, pathname.length - suffix.length);
  if (raw.length === 0 || raw.includes("/")) {
    return undefined;
  }
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return undefined;
  }
  const parsed = publicPageSlugSchema.safeParse(decoded);
  if (!parsed.success || parsed.data !== decoded) {
    return undefined;
  }
  return parsed.data;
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
const TIMESTAMP_PATTERN = /^\d+$/u;

/**
 * Parses a trusted inherited `Age` header. Missing/empty means zero age;
 * malformed or negative values fail closed (`undefined`) so the caller denies
 * serving instead of resetting the permission.
 */
export function parseInheritedAgeSeconds(
  header: string | null,
): number | undefined {
  if (header === null || header.trim().length === 0) {
    return 0;
  }
  const trimmed = header.trim();
  if (!AGE_PATTERN.test(trimmed)) {
    return undefined;
  }
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isFinite(parsed) ? parsed : undefined;
}

/**
 * Internal response metadata written by the SSR route and read by the Worker
 * cache layer. It never reaches visitors: middleware removes both headers
 * before returning a response.
 */
export const PROFILE_VERIFIED_AT_HEADER =
  "x-splashh-profile-verified-at" as const;
export const PROFILE_TRANSITION_AT_HEADER =
  "x-splashh-profile-transition-at" as const;

export interface ProfileResponseHeaderInput {
  readonly apiOrigin: string;
  readonly nowMs: number;
  readonly verifiedAtMs: number;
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
    verifiedAtMs: input.verifiedAtMs,
    nowMs: input.nowMs,
    inheritedAgeSeconds: input.inheritedAgeSeconds,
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

export interface FreshProfileResponse {
  readonly allowed: boolean;
  readonly headers: Readonly<Record<string, string>>;
  readonly metadataHeaders: Readonly<Record<string, string>>;
}

/**
 * Permission for a freshly verified public snapshot (a successful API read at
 * `nowMs`). Renewal starts from the new verification instant; a denied
 * decision carries only non-storable headers and never metadata that could
 * make old HTML cacheable.
 */
export function freshProfileResponseHeaders(input: {
  readonly apiOrigin: string;
  readonly nowMs: number;
  readonly inheritedAgeSeconds?: number | undefined;
  readonly nextVisibilityTransitionMs?: number | null | undefined;
}): FreshProfileResponse {
  const decision = renewPublicPagePermission({
    nowMs: input.nowMs,
    verificationSucceeded: true,
    inheritedAgeSeconds: input.inheritedAgeSeconds,
    nextVisibilityTransitionMs: input.nextVisibilityTransitionMs,
  });
  const headers = {
    ...securityHeaders,
    "Content-Security-Policy": contentSecurityPolicy({
      apiOrigin: input.apiOrigin,
    }),
    ...decision.headers,
  };
  if (!decision.allowed) {
    return { allowed: false, headers, metadataHeaders: {} };
  }
  const transition = input.nextVisibilityTransitionMs;
  const metadataHeaders: Record<string, string> = {
    [PROFILE_VERIFIED_AT_HEADER]: String(input.nowMs),
  };
  if (transition !== undefined && transition !== null) {
    metadataHeaders[PROFILE_TRANSITION_AT_HEADER] = String(transition);
  }
  return { allowed: true, headers, metadataHeaders };
}

export interface ProfileCacheMetadata {
  readonly verifiedAtMs: number;
  readonly nextVisibilityTransitionMs: number | null;
}

/**
 * Reads trusted verification metadata from a cached response. Missing,
 * malformed, negative or future instants fail closed (`undefined`) so a
 * corrupt copy is treated as a miss and re-verified, never served.
 */
export function parseProfileVerificationMetadata(
  headers: Headers,
  nowMs: number,
): ProfileCacheMetadata | undefined {
  const verifiedRaw = headers.get(PROFILE_VERIFIED_AT_HEADER);
  if (verifiedRaw === null || !TIMESTAMP_PATTERN.test(verifiedRaw)) {
    return undefined;
  }
  const verifiedAtMs = Number.parseInt(verifiedRaw, 10);
  if (
    !Number.isFinite(verifiedAtMs) ||
    verifiedAtMs < 0 ||
    verifiedAtMs > nowMs
  ) {
    return undefined;
  }
  const transitionRaw = headers.get(PROFILE_TRANSITION_AT_HEADER);
  if (transitionRaw === null || transitionRaw.length === 0) {
    return { verifiedAtMs, nextVisibilityTransitionMs: null };
  }
  if (!TIMESTAMP_PATTERN.test(transitionRaw)) {
    return undefined;
  }
  const transitionMs = Number.parseInt(transitionRaw, 10);
  if (!Number.isFinite(transitionMs) || transitionMs < 0) {
    return undefined;
  }
  return { verifiedAtMs, nextVisibilityTransitionMs: transitionMs };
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
