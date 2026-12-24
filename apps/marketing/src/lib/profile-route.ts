import {
  freshProfileResponseHeaders,
  loadPublicProfileSnapshot,
  nextVisibilityTransitionMs,
  profileUnavailableHeaders,
  type ProfileFetcher,
  type PublicProfileSnapshotResult,
} from "./profile";

/**
 * Resolves one public-profile request (Spec 7, T07.01): strict public snapshot
 * read, verified-public permission headers and the internal cache metadata
 * consumed by the middleware. Every outcome is explicit and fail-closed.
 */

export const PROFILE_HTTP_OK = 200;
export const PROFILE_HTTP_NOT_FOUND = 404;
export const PROFILE_HTTP_SERVICE_UNAVAILABLE = 503;

export interface ProfileRouteResolution {
  readonly result: PublicProfileSnapshotResult;
  readonly httpStatus: number;
  readonly headers: Readonly<Record<string, string>>;
  readonly metadataHeaders: Readonly<Record<string, string>>;
}

export interface ProfileRouteInput {
  readonly apiOrigin: string;
  readonly slug: string;
  readonly nowMs: number;
  readonly fetcher?: ProfileFetcher | undefined;
}

export async function resolveProfileRoute(
  input: ProfileRouteInput,
): Promise<ProfileRouteResolution> {
  const result = await loadPublicProfileSnapshot(
    input.apiOrigin,
    input.slug,
    input.fetcher,
  );

  if (result.status !== "ok") {
    const notFound = result.status === "not-found";
    return {
      result,
      httpStatus: notFound
        ? PROFILE_HTTP_NOT_FOUND
        : PROFILE_HTTP_SERVICE_UNAVAILABLE,
      headers: profileUnavailableHeaders(input.apiOrigin),
      metadataHeaders: {},
    };
  }

  const transitionMs = nextVisibilityTransitionMs(
    result.snapshot.document,
    input.nowMs,
  );
  const fresh = freshProfileResponseHeaders({
    apiOrigin: input.apiOrigin,
    nowMs: input.nowMs,
    nextVisibilityTransitionMs: transitionMs,
  });

  if (!fresh.allowed) {
    return {
      result: { status: "unavailable" },
      httpStatus: PROFILE_HTTP_SERVICE_UNAVAILABLE,
      headers: profileUnavailableHeaders(input.apiOrigin),
      metadataHeaders: {},
    };
  }

  return {
    result,
    httpStatus: PROFILE_HTTP_OK,
    headers: { ...fresh.headers, ...fresh.metadataHeaders },
    metadataHeaders: fresh.metadataHeaders,
  };
}
