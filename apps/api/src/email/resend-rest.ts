import { site } from "@saas/config/site";
import { safeFetch } from "@saas/errors";

export interface ResendEnv {
  readonly RESEND_API_BASE_URL?: string | undefined;
  readonly RESEND_API_KEY?: string | undefined;
}

export interface EmailLogger {
  warn(value: unknown): void;
}

export type ResendPoster = (
  url: string,
  options: {
    readonly headers: { readonly authorization: string };
    readonly json: {
      readonly from: string;
      readonly to: readonly string[];
      readonly subject: string;
      readonly text: string;
    };
  },
) => Promise<unknown>;

const defaultPost: ResendPoster = (url, options) =>
  safeFetch.post(url, options);

/**
 * Shared plain-text Resend REST transport (D155, D193, D198, D202c). Templates
 * arrive in Spec 9 (`@saas/email`); until then all transactional and alert mail
 * passes through this single helper.
 */
export async function sendPlainEmail(
  input: {
    readonly to: string;
    readonly subject: string;
    readonly text: string;
  },
  env: ResendEnv,
  logger?: EmailLogger,
  post: ResendPoster = defaultPost,
  unconfiguredEvent = "email.resend.unconfigured",
): Promise<boolean> {
  const baseUrl = env.RESEND_API_BASE_URL;
  const apiKey = env.RESEND_API_KEY;
  if (baseUrl === undefined || apiKey === undefined) {
    logger?.warn({ event: unconfiguredEvent });
    return false;
  }
  await post(`${baseUrl}/emails`, {
    headers: { authorization: `Bearer ${apiKey}` },
    json: {
      from: site.supportEmail,
      to: [input.to],
      subject: input.subject,
      text: input.text,
    },
  });
  return true;
}
