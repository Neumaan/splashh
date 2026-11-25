import { site } from "@saas/config/site";
import { safeFetch } from "@saas/errors";
import * as Sentry from "@sentry/node";

export interface OpsAlertEnv {
  RESEND_API_BASE_URL?: string | undefined;
  RESEND_API_KEY?: string | undefined;
  OPS_ALERT_EMAIL?: string | undefined;
  NEON_API_BASE_URL?: string | undefined;
  NEON_API_KEY?: string | undefined;
  NEON_PROJECT_ID?: string | undefined;
}

/**
 * The one alert channel (D155): a plain-text Resend REST POST through
 * `safeFetch` plus a Sentry event. No payload, email or secret is included.
 */
export async function sendOpsAlert(
  input: { subject: string; text: string; runId: string },
  env: OpsAlertEnv,
): Promise<void> {
  Sentry.captureMessage(input.subject, {
    level: "error",
    tags: { runId: input.runId, job: "ops-alert" },
  });

  const baseUrl = env.RESEND_API_BASE_URL;
  const to = env.OPS_ALERT_EMAIL;
  const apiKey = env.RESEND_API_KEY;
  if (baseUrl === undefined || to === undefined || apiKey === undefined) {
    return;
  }

  await safeFetch.post(`${baseUrl}/emails`, {
    headers: { authorization: `Bearer ${apiKey}` },
    json: {
      from: site.supportEmail,
      to: [to],
      subject: input.subject,
      text: `${input.text}\nrun: ${input.runId}`,
    },
  });
}
