import { ERROR_CODES } from "@saas/errors";
import {
  QueryClient,
  type QueryClientConfig,
  type QueryKey,
} from "@tanstack/react-query";

import { parseApiError } from "./error-map";

const DEFAULT_QUERY_RETRY_COUNT = 2;
const DEFAULT_STALE_TIME_MS = 30_000;
const HTTP_CLIENT_ERROR_MIN = 400;
const HTTP_CLIENT_ERROR_MAX = 499;

/**
 * Typed TanStack Query key factory for `@saas/web`.
 */
export const queryKeys = {
  auth: {
    session: ["auth", "session"] as const,
    sessions: ["auth", "sessions"] as const,
  },
  account: {
    exportStatus: ["account", "export"] as const,
  },
  slug: {
    availability: (slug: string) => ["slug", "availability", slug] as const,
  },
  pages: {
    all: ["pages"] as const,
    list: (search: string) => ["pages", "list", search] as const,
    draft: (pageId: string) => ["pages", "draft", pageId] as const,
  },
  media: {
    all: ["media"] as const,
    list: (search: string, filter: string) =>
      ["media", "list", filter, search] as const,
    detail: (assetId: string) => ["media", "detail", assetId] as const,
    preview: (assetId: string, width: number | undefined) =>
      ["media", "preview", assetId, width ?? "full"] as const,
  },
  system: {
    info: ["system", "info"] as const,
  },
} as const;

function readNumericStatus(error: unknown): number | null {
  if (error !== null && typeof error === "object" && "status" in error) {
    const status = (error as { readonly status?: unknown }).status;
    if (typeof status === "number" && Number.isFinite(status)) {
      return status;
    }
  }
  return null;
}

/**
 * Determines whether TanStack Query should retry a failed read.
 * Never retries 4xx client/validation/auth/forbidden/not-found/conflict/quota errors.
 */
export function shouldRetryQuery(
  failureCount: number,
  error: unknown,
): boolean {
  if (failureCount >= DEFAULT_QUERY_RETRY_COUNT) {
    return false;
  }
  const parsed = parseApiError(error);
  if (parsed.code !== null) {
    const status = ERROR_CODES[parsed.code].status;
    if (status >= HTTP_CLIENT_ERROR_MIN && status <= HTTP_CLIENT_ERROR_MAX) {
      return false;
    }
  }
  const rawStatus = readNumericStatus(error);
  if (
    rawStatus !== null &&
    rawStatus >= HTTP_CLIENT_ERROR_MIN &&
    rawStatus <= HTTP_CLIENT_ERROR_MAX
  ) {
    return false;
  }
  return true;
}

/**
 * Creates the application `QueryClient` with shared retry and stale-time conventions.
 */
export function createAppQueryClient(
  config: QueryClientConfig = {},
): QueryClient {
  return new QueryClient({
    ...config,
    defaultOptions: {
      ...config.defaultOptions,
      queries: {
        retry: shouldRetryQuery,
        staleTime: DEFAULT_STALE_TIME_MS,
        ...config.defaultOptions?.queries,
      },
      mutations: {
        retry: false,
        ...config.defaultOptions?.mutations,
      },
    },
  });
}

export interface OptimisticUpdateContext<TData> {
  readonly previousData: TData | undefined;
  readonly rollback: () => void;
}

/**
 * Cancels in-flight reads, snapshots cached data, applies an optimistic update,
 * and returns a `rollback()` helper for mutation `onError` handlers when the
 * owning API semantics permit optimistic updates.
 */
export async function applyOptimisticUpdate<TData>(
  queryClient: QueryClient,
  queryKey: QueryKey,
  updater: (previous: TData | undefined) => TData | undefined,
): Promise<OptimisticUpdateContext<TData>> {
  await queryClient.cancelQueries({ queryKey });
  const previousData = queryClient.getQueryData<TData>(queryKey);
  queryClient.setQueryData<TData>(queryKey, updater);

  return {
    previousData,
    rollback: () => {
      queryClient.setQueryData<TData>(queryKey, previousData);
    },
  };
}
