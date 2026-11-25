import { site } from "@saas/config/site";
import { safeFetch } from "@saas/errors";
import * as Sentry from "@sentry/node";

/** The slice of a pino logger the alert path needs; no payload is logged. */
export interface AlertLogger {
  warn(value: unknown): void;
}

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
  logger?: AlertLogger,
): Promise<void> {
  Sentry.captureMessage(input.subject, {
    level: "error",
    tags: { runId: input.runId, job: "ops-alert" },
  });

  const baseUrl = env.RESEND_API_BASE_URL;
  const to = env.OPS_ALERT_EMAIL;
  const apiKey = env.RESEND_API_KEY;
  if (baseUrl === undefined || to === undefined || apiKey === undefined) {
    // Never drop an alert silently: provisioning checks these names, and the
    // log makes a runtime misconfiguration visible (D155).
    logger?.warn({ event: "ops.alert.unconfigured" });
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
