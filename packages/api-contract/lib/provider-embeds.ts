import { limits } from "@saas/config/limits";
import {
  providerEmbedPolicy,
  providerEmbedProviderIds,
  type ProviderEmbedKind,
  type ProviderEmbedProviderId,
} from "@saas/config/provider-embeds";
import { z } from "zod";

/**
 * Provider share-URL parser and official embed derivation (D236, T06.07).
 * Pure and browser-safe: parsing and embed derivation never call a provider.
 * Only the exact supported HTTPS hosts and share paths resolve; unrelated
 * tracking parameters and playlist context are removed, while required
 * identifiers (Vimeo's privacy hash, Apple Music's album track selector) stay.
 */

export type { ProviderEmbedKind, ProviderEmbedProviderId };

/** The parsed provider embed: canonical provider link plus official iframe URL. */
export interface ProviderEmbed {
  readonly kind: ProviderEmbedKind;
  readonly provider: ProviderEmbedProviderId;
  readonly canonicalUrl: string;
  readonly embedUrl: string;
}

const YOUTUBE_VIDEO_ID = /^[A-Za-z0-9_-]{11}$/u;
const YOUTUBE_WATCH_PATH = /^\/watch\/?$/u;
const YOUTUBE_SHORTS_PATH = /^\/shorts\/([A-Za-z0-9_-]{11})\/?$/u;
const YOUTU_BE_PATH = /^\/([A-Za-z0-9_-]{11})\/?$/u;

const VIMEO_PATH = /^\/([0-9]{1,12})(?:\/([A-Za-z0-9]{1,32}))?\/?$/u;
const VIMEO_HASH = /^[A-Za-z0-9]{1,32}$/u;

const SPOTIFY_PATH =
  /^\/(?:intl-[a-z]{2}(?:-[A-Z]{2})?\/)?(track|album|playlist|artist)\/([A-Za-z0-9]{22})\/?$/u;

const APPLE_MUSIC_PATH =
  /^\/([a-z]{2})\/(album|song|playlist)\/([A-Za-z0-9%._~-]{1,128})\/([A-Za-z0-9._-]{1,80})\/?$/u;
const APPLE_NUMERIC_ID = /^[0-9]{1,15}$/u;
const APPLE_PLAYLIST_ID = /^pl\.[A-Za-z0-9._-]{1,64}$/u;

const SOUNDCLOUD_SEGMENT = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/u;
const SOUNDCLOUD_TRACK_SEGMENT_COUNT = 2;
const SOUNDCLOUD_PLAYLIST_SEGMENT_COUNT = 3;
const SOUNDCLOUD_RESERVED_FIRST_SEGMENTS = new Set([
  "charts",
  "discover",
  "explore",
  "groups",
  "messages",
  "mobile",
  "notifications",
  "pages",
  "people",
  "privacy",
  "search",
  "sets",
  "settings",
  "signin",
  "signup",
  "stations",
  "stream",
  "terms",
  "tracks",
  "upload",
  "you",
]);
const SOUNDCLOUD_RESERVED_TRACK_SEGMENTS = new Set([
  "comments",
  "followers",
  "following",
  "likes",
  "popular-tracks",
  "reposts",
  "sets",
  "tracks",
]);

function isSupportedHttpsUrl(value: string): URL | undefined {
  if (
    value.length === 0 ||
    value.length > limits.content.destinationChars ||
    value !== value.trim() ||
    !value.startsWith("https://")
  ) {
    return undefined;
  }
  const authority = value.slice("https://".length).split(/[/?#]/u, 1)[0] ?? "";
  if (authority.includes(":") || authority.includes("@")) {
    return undefined;
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return undefined;
  }
  if (
    url.protocol !== "https:" ||
    url.username !== "" ||
    url.password !== "" ||
    url.port !== "" ||
    url.hash !== ""
  ) {
    return undefined;
  }
  return url;
}

function providerForHost(
  hostname: string,
): ProviderEmbedProviderId | undefined {
  for (const provider of providerEmbedProviderIds) {
    const shareHosts: readonly string[] =
      providerEmbedPolicy[provider].shareHosts;
    if (shareHosts.includes(hostname)) {
      return provider;
    }
  }
  return undefined;
}

interface ProviderMatch {
  readonly canonicalUrl: string;
  readonly embedUrl: string;
}

function singleQueryValue(url: URL, name: string): string | null | undefined {
  const values = url.searchParams.getAll(name);
  if (values.length === 0) {
    return undefined;
  }
  if (values.length > 1) {
    return null;
  }
  return values[0];
}

function matchYouTube(url: URL): ProviderMatch | undefined {
  const policy = providerEmbedPolicy.youtube;
  if (url.hostname === "youtu.be") {
    const match = YOUTU_BE_PATH.exec(url.pathname);
    const id = match?.[1];
    if (id === undefined || !YOUTUBE_VIDEO_ID.test(id)) {
      return undefined;
    }
    return {
      canonicalUrl: `${policy.canonicalOrigin}/watch?v=${id}`,
      embedUrl: `${policy.embedOrigin}/embed/${id}`,
    };
  }
  if (YOUTUBE_SHORTS_PATH.test(url.pathname)) {
    const match = YOUTUBE_SHORTS_PATH.exec(url.pathname);
    const id = match?.[1];
    if (id === undefined || !YOUTUBE_VIDEO_ID.test(id)) {
      return undefined;
    }
    return {
      canonicalUrl: `${policy.canonicalOrigin}/watch?v=${id}`,
      embedUrl: `${policy.embedOrigin}/embed/${id}`,
    };
  }
  if (!YOUTUBE_WATCH_PATH.test(url.pathname)) {
    return undefined;
  }
  const videoId = singleQueryValue(url, "v");
  if (
    videoId === null ||
    videoId === undefined ||
    !YOUTUBE_VIDEO_ID.test(videoId)
  ) {
    return undefined;
  }
  // Playlist context is ignored on individual watch links (D236).
  return {
    canonicalUrl: `${policy.canonicalOrigin}/watch?v=${videoId}`,
    embedUrl: `${policy.embedOrigin}/embed/${videoId}`,
  };
}

function matchVimeo(url: URL): ProviderMatch | undefined {
  const policy = providerEmbedPolicy.vimeo;
  const match = VIMEO_PATH.exec(url.pathname);
  const id = match?.[1];
  if (id === undefined) {
    return undefined;
  }
  const pathHash = match?.[2];
  const queryHash = singleQueryValue(url, "h");
  if (queryHash === null) {
    return undefined;
  }
  if (queryHash !== undefined && !VIMEO_HASH.test(queryHash)) {
    return undefined;
  }
  if (
    pathHash !== undefined &&
    queryHash !== undefined &&
    pathHash !== queryHash
  ) {
    return undefined;
  }
  if (pathHash !== undefined && !VIMEO_HASH.test(pathHash)) {
    return undefined;
  }
  const privacyHash = pathHash ?? queryHash;
  const suffix =
    privacyHash === undefined ? "" : `?h=${encodeURIComponent(privacyHash)}`;
  return {
    canonicalUrl: `${policy.canonicalOrigin}/${id}${suffix}`,
    embedUrl: `${policy.embedOrigin}/video/${id}${suffix}`,
  };
}

function matchSpotify(url: URL): ProviderMatch | undefined {
  const policy = providerEmbedPolicy.spotify;
  const match = SPOTIFY_PATH.exec(url.pathname);
  const contentType = match?.[1];
  const id = match?.[2];
  if (contentType === undefined || id === undefined) {
    return undefined;
  }
  return {
    canonicalUrl: `${policy.canonicalOrigin}/${contentType}/${id}`,
    embedUrl: `${policy.embedOrigin}/embed/${contentType}/${id}`,
  };
}

function appleMusicIdValid(contentType: string, id: string): boolean {
  return contentType === "playlist"
    ? APPLE_PLAYLIST_ID.test(id)
    : APPLE_NUMERIC_ID.test(id);
}

function appleTrackSelector(
  url: URL,
  contentType: string,
): string | null | undefined {
  if (contentType !== "album") {
    return undefined;
  }
  const selector = singleQueryValue(url, "i");
  if (selector === null || selector === undefined) {
    return selector;
  }
  return APPLE_NUMERIC_ID.test(selector) ? selector : null;
}

function matchAppleMusic(url: URL): ProviderMatch | undefined {
  const policy = providerEmbedPolicy["apple-music"];
  const match = APPLE_MUSIC_PATH.exec(url.pathname);
  const storefront = match?.[1];
  const contentType = match?.[2];
  const slug = match?.[3];
  const id = match?.[4];
  if (
    storefront === undefined ||
    contentType === undefined ||
    slug === undefined ||
    id === undefined ||
    slug === "." ||
    slug === ".."
  ) {
    return undefined;
  }
  if (!appleMusicIdValid(contentType, id)) {
    return undefined;
  }
  const trackSelector = appleTrackSelector(url, contentType);
  if (trackSelector === null) {
    return undefined;
  }
  const suffix =
    trackSelector === undefined
      ? ""
      : `?i=${encodeURIComponent(trackSelector)}`;
  const path = `/${storefront}/${contentType}/${slug}/${id}`;
  return {
    canonicalUrl: `${policy.canonicalOrigin}${path}${suffix}`,
    embedUrl: `${policy.embedOrigin}${path}${suffix}`,
  };
}

function matchSoundCloud(url: URL): ProviderMatch | undefined {
  const policy = providerEmbedPolicy.soundcloud;
  if (url.pathname.includes("//")) {
    return undefined;
  }
  const segments = url.pathname.split("/").slice(1);
  if (segments.at(-1) === "") {
    segments.pop();
  }
  if (segments.some((segment) => !SOUNDCLOUD_SEGMENT.test(segment))) {
    return undefined;
  }
  const first = segments[0];
  if (
    first === undefined ||
    SOUNDCLOUD_RESERVED_FIRST_SEGMENTS.has(first.toLowerCase())
  ) {
    return undefined;
  }
  const isTrack =
    segments.length === SOUNDCLOUD_TRACK_SEGMENT_COUNT &&
    segments[1] !== undefined &&
    !SOUNDCLOUD_RESERVED_TRACK_SEGMENTS.has(segments[1].toLowerCase());
  const isPlaylist =
    segments.length === SOUNDCLOUD_PLAYLIST_SEGMENT_COUNT &&
    segments[1] === "sets" &&
    segments[2] !== undefined;
  if (!isTrack && !isPlaylist) {
    return undefined;
  }
  const canonicalUrl = `${policy.canonicalOrigin}/${segments.join("/")}`;
  const embed = new URL("/player/", policy.embedOrigin);
  embed.searchParams.set("url", canonicalUrl);
  return { canonicalUrl, embedUrl: embed.toString() };
}

/**
 * Parses one pasted provider share URL. Returns `undefined` for raw iframe
 * HTML, non-HTTPS links, unsupported hosts/paths and mismatched block kinds.
 */
export function parseProviderShareUrl(
  value: string,
  expectedKind?: ProviderEmbedKind,
): ProviderEmbed | undefined {
  const url = isSupportedHttpsUrl(value);
  if (url === undefined) {
    return undefined;
  }
  const provider = providerForHost(url.hostname);
  if (provider === undefined) {
    return undefined;
  }
  const policy = providerEmbedPolicy[provider];
  if (expectedKind !== undefined && policy.kind !== expectedKind) {
    return undefined;
  }
  const match =
    provider === "youtube"
      ? matchYouTube(url)
      : provider === "vimeo"
        ? matchVimeo(url)
        : provider === "spotify"
          ? matchSpotify(url)
          : provider === "apple-music"
            ? matchAppleMusic(url)
            : matchSoundCloud(url);
  if (match === undefined) {
    return undefined;
  }
  return {
    kind: policy.kind,
    provider,
    canonicalUrl: match.canonicalUrl,
    embedUrl: match.embedUrl,
  };
}

function providerShareUrlSchema(
  kind: ProviderEmbedKind,
  message: string,
): z.ZodString {
  return z
    .string()
    .max(limits.content.destinationChars)
    .refine((value) => parseProviderShareUrl(value, kind) !== undefined, {
      message,
    });
}

/** D236 Video share URL: YouTube watch/short/youtu.be or Vimeo video. */
export const videoShareUrlSchema = providerShareUrlSchema(
  "video",
  "url must be a supported YouTube or Vimeo share link",
);

/** D236 Music share URL: Spotify, Apple Music or SoundCloud permalink. */
export const musicShareUrlSchema = providerShareUrlSchema(
  "music",
  "url must be a supported Spotify, Apple Music or SoundCloud share link",
);
