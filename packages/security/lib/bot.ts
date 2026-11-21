import { defaults } from "@saas/config/defaults";
import { safeFetch } from "@saas/errors";

/**
 * Bot-protection helpers (D99, D101, D102). Double opt-in and rate limits are
 * separate layers; these are the honeypot and Turnstile pieces. No client JS,
 * no captcha widget and no edge rule — the API stays unproxied.
 */

/** A hidden form field must be left empty by a human. */
export function honeypotIsClean(value: string | undefined): boolean {
  return value === undefined || value === "";
}

export type TurnstileOutcome = "pass" | "reject" | "network-fail";

/** The narrow slice of the HTTP client the verifier needs, for injection. */
export interface TurnstileFetcher {
  post(
    url: string,
    options: { readonly timeout: number; readonly body: URLSearchParams },
  ): Promise<{ json(): Promise<{ success?: unknown }> }>;
}

const defaultFetcher: TurnstileFetcher = {
  post: (url, options) =>
    safeFetch.post(url, options).then((response) => ({
      json: () => response.json<{ success?: unknown }>(),
    })),
};

export interface TurnstileInput {
  /** An absent or empty token is an explicit bot failure (fail closed). */
  readonly token: string;
  readonly secret: string;
  readonly remoteIp?: string;
}

/**
 * Verifies a Turnstile token through the one sanctioned HTTP client. A network
 * error or timeout fails open so a Cloudflare outage cannot lock out sign-in;
 * a missing or explicitly invalid token fails closed. The caller decides which
 * requests enable Turnstile at all (absent keys mean it is off).
 */
export async function verifyTurnstile(
  input: TurnstileInput,
  fetcher: TurnstileFetcher = defaultFetcher,
): Promise<TurnstileOutcome> {
  if (input.token === "") {
    return "reject";
  }
  try {
    const form = new URLSearchParams({
      secret: input.secret,
      response: input.token,
      ...(input.remoteIp === undefined ? {} : { remoteip: input.remoteIp }),
    });
    const response = await fetcher.post(defaults.turnstile.verifyUrl, {
      timeout: defaults.turnstile.timeoutMs,
      body: form,
    });
    const result = await response.json();
    return result.success === true ? "pass" : "reject";
  } catch {
    return "network-fail";
  }
}
