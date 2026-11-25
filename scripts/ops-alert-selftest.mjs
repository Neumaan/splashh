#!/usr/bin/env node
/**
 * Alert drill (D155, §6.7.6): a synthetic threshold crossing for every budget
 * watch calls the same `sendOpsAlert` path production uses — one Resend POST
 * plus one Sentry message. Run from provisioning, never from `pnpm verify`.
 */
import { sendOpsAlert } from "../apps/api/src/jobs/ops-alert.ts";
import { limits } from "@saas/config/limits";

const REQUIRED = ["RESEND_API_BASE_URL", "RESEND_API_KEY", "OPS_ALERT_EMAIL"];
const missing = REQUIRED.filter((key) => !process.env[key]);
if (missing.length > 0) {
  console.error(`missing alert env: ${missing.toSorted().join(", ")}`);
  process.exit(1);
}

const env = {
  RESEND_API_BASE_URL: process.env["RESEND_API_BASE_URL"],
  RESEND_API_KEY: process.env["RESEND_API_KEY"],
  OPS_ALERT_EMAIL: process.env["OPS_ALERT_EMAIL"],
};

const watches = [
  ...Object.keys(limits.budget.upstash).map((name) => `upstash.${name}`),
  "inngest.executionsPerMonth",
  "ops.neon.computeHoursPerMonth",
  "cloudflare.requests",
  "resend.emails",
  "dodo.fees",
];

const threshold = limits.budget.alerts.warnAtPercent;
let failed = false;

for (const watch of watches) {
  try {
    await sendOpsAlert(
      {
        subject: `Synthetic budget alert: ${watch}`,
        text: `Drill: ${watch} crossed the ${threshold}% warning threshold. No real usage is implied.`,
        runId: `selftest-${watch}`,
      },
      env,
    );
    console.log(`PASS ${watch} -> sendOpsAlert`);
  } catch {
    failed = true;
    console.error(`FAIL ${watch} -> sendOpsAlert`);
  }
}

process.exit(failed ? 1 : 0);
