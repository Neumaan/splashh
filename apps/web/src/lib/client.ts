import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { AppClient, ContractClient } from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import { routes } from "@saas/config/routes";
import { site } from "@saas/config/site";
import { normalizeTimeZone } from "@saas/i18n";
import ky from "ky";

import { loadWebEnv } from "../env";

const REQUEST_TIMEOUT_MS = limits.http.requestTimeoutMs;

export function resolveApiBaseUrl(): string {
  try {
    return loadWebEnv().VITE_API_URL;
  } catch {
    return site.urls.api;
  }
}

type AuthTokenGetter = () => Promise<string | null>;

let authTokenGetter: AuthTokenGetter | null = null;

/** Wires Clerk's `getToken` into outgoing oRPC requests without circular imports. */
export function setAuthTokenGetter(getter: AuthTokenGetter | null): void {
  authTokenGetter = getter;
}

export const apiHttp = ky.create({
  credentials: "include",
  timeout: REQUEST_TIMEOUT_MS,
  retry: 0,
  throwHttpErrors: false,
  hooks: {
    beforeRequest: [
      async ({ request }) => {
        if (authTokenGetter === null) {
          return;
        }
        const token = await authTokenGetter();
        if (token !== null && token.length > 0) {
          request.headers.set("authorization", `Bearer ${token}`);
        }
      },
    ],
  },
});

function createRpcClient(baseUrl: string): AppClient {
  const link = new RPCLink({
    url: `${baseUrl}${routes.api.rpc()}`,
    fetch: (request, init) => apiHttp(request, init),
  });
  return createORPCClient<ContractClient>(link);
}

export const apiClient: AppClient = createRpcClient(resolveApiBaseUrl());

export function browserTimezone(): string {
  try {
    return normalizeTimeZone(
      Intl.DateTimeFormat(site.languages.formattingLocale).resolvedOptions()
        .timeZone,
    );
  } catch {
    return normalizeTimeZone();
  }
}
