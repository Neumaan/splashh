import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { AppClient, ContractClient } from "@saas/api-contract";
import { routes } from "@saas/config/routes";
import { site } from "@saas/config/site";
import { normalizeTimeZone } from "@saas/i18n";
import ky from "ky";

import { loadWebEnv } from "../env";

const REQUEST_TIMEOUT_MS = 10_000;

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

export interface AuthResponse {
  readonly ok: boolean;
  readonly status: number;
  readonly twoFactorRedirect?: boolean | undefined;
  readonly message?: string | undefined;
  readonly totpUri?: string | undefined;
  readonly backupCodes?: readonly string[] | undefined;
}

async function postAuth(
  path: string,
  payload: Record<string, unknown>,
  turnstileToken?: string,
): Promise<AuthResponse> {
  const baseUrl = resolveApiBaseUrl();
  const headers: Record<string, string> = {
    "content-type": "application/json",
  };
  if (turnstileToken !== undefined && turnstileToken.length > 0) {
    headers["cf-turnstile-response"] = turnstileToken;
  }
  const response = await apiHttp.post(`${baseUrl}${routes.api.auth()}${path}`, {
    headers,
    json: payload,
  });
  let parsed: Record<string, unknown> = {};
  try {
    parsed = await response.json<Record<string, unknown>>();
  } catch {
    parsed = {};
  }
  if (!response.ok) {
    const nested = parsed["error"];
    const nestedMsg =
      nested !== null && typeof nested === "object" && "message" in nested
        ? String(nested.message)
        : undefined;
    const msg =
      typeof parsed["message"] === "string" ? parsed["message"] : nestedMsg;
    return { ok: false, status: response.status, message: msg };
  }
  return {
    ok: true,
    status: response.status,
    twoFactorRedirect: parsed["twoFactorRedirect"] === true,
    totpUri:
      typeof parsed["totpURI"] === "string" ? parsed["totpURI"] : undefined,
    backupCodes: Array.isArray(parsed["backupCodes"])
      ? parsed["backupCodes"].map(String)
      : undefined,
  };
}

async function redirectSocial(
  path: string,
  callbackURL: string,
): Promise<void> {
  const baseUrl = resolveApiBaseUrl();
  const res = await apiHttp.post(`${baseUrl}${routes.api.auth()}${path}`, {
    json: { provider: "google", callbackURL },
  });
  if (!res.ok) {
    return;
  }
  const data = await res.json<{ url?: unknown }>();
  if (typeof data.url === "string") {
    window.location.assign(data.url);
  }
}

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

export const authHttp = {
  signInEmail(input: {
    readonly email: string;
    readonly password: string;
    readonly turnstileToken?: string;
  }) {
    return postAuth(
      "/sign-in/email",
      { email: input.email, password: input.password },
      input.turnstileToken,
    );
  },
  signUpEmail(input: {
    readonly email: string;
    readonly password: string;
    readonly name: string;
    readonly termsVersion: string;
    readonly timezone: string;
    readonly turnstileToken?: string;
  }) {
    return postAuth(
      "/sign-up/email",
      {
        email: input.email,
        password: input.password,
        name: input.name,
        ageConfirmed: true,
        termsAccepted: true,
        termsVersion: input.termsVersion,
        timezone: input.timezone,
      },
      input.turnstileToken,
    );
  },
  signOut() {
    return postAuth("/sign-out", {});
  },
  requestPasswordReset(input: {
    readonly email: string;
    readonly redirectTo: string;
    readonly turnstileToken?: string;
  }) {
    return postAuth(
      "/request-password-reset",
      { email: input.email, redirectTo: input.redirectTo },
      input.turnstileToken,
    );
  },
  resetPassword(input: {
    readonly newPassword: string;
    readonly token: string;
  }) {
    return postAuth("/reset-password", input);
  },
  changePassword(input: {
    readonly currentPassword: string;
    readonly newPassword: string;
  }) {
    return postAuth("/change-password", input);
  },
  verifyTotp(code: string) {
    return postAuth("/two-factor/verify-totp", { code });
  },
  verifyBackupCode(code: string) {
    return postAuth("/two-factor/verify-backup-code", { code });
  },
  enableTwoFactor(password?: string) {
    return postAuth("/two-factor/enable", password ? { password } : {});
  },
  startGoogleSignIn(callbackURL: string): Promise<void> {
    return redirectSocial("/sign-in/social", callbackURL);
  },
  linkGoogle(callbackURL: string): Promise<void> {
    return redirectSocial("/link-social", callbackURL);
  },
};
