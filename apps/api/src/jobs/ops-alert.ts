import * as Sentry from "@sentry/node";

import { sendPlainEmail } from "../email/resend-rest";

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

  const to = env.OPS_ALERT_EMAIL;
  if (to === undefined) {
    // Never drop an alert silently: provisioning checks these names, and the
    // log makes a runtime misconfiguration visible (D155).
    logger?.warn({ event: "ops.alert.unconfigured" });
    return;
  }

  await sendPlainEmail(
    {
      to,
      subject: input.subject,
      text: `${input.text}\nrun: ${input.runId}`,
    },
    env,
    logger,
    undefined,
    "ops.alert.unconfigured",
  );
}
