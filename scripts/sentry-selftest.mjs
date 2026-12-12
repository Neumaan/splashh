#!/usr/bin/env node
/**
 * Sentry self-test (D153, §6.7.5): one synthetic envelope per app, sent to the
 * configured DSN and accepted by Sentry. A provisioning step, not a gate.
 */
import { newRequestId } from "@saas/security";

const REQUEST_TIMEOUT_MS = 10_000;
const apps = [
  {
    name: "api",
    dsn: "SENTRY_DSN",
    release: ["GIT_COMMIT_SHA", "RENDER_GIT_COMMIT"],
  },
  { name: "web", dsn: "VITE_SENTRY_DSN", release: ["VITE_SENTRY_RELEASE"] },
  {
    name: "marketing",
    dsn: "PUBLIC_SENTRY_DSN",
    release: ["PUBLIC_DEPLOY_ID"],
  },
];

function firstEnv(keys) {
  return (
    keys.map((key) => process.env[key]).find((value) => value) ?? "unknown"
  );
}

/** The Store envelope endpoint derived from the DSN, never hardcoded. */
function envelopeUrl(dsn) {
  const parsed = new URL(dsn);
  const projectId = parsed.pathname.replace(/^\//u, "");
  const key = decodeURIComponent(parsed.username);
  return `${parsed.protocol}//${parsed.host}/api/${projectId}/envelope/?sentry_key=${key}&sentry_version=7`;
}

function envelope(dsn, app) {
  const eventId = newRequestId().replace(/-/gu, "");
  const release = firstEnv(app.release);
  const lines = [
    JSON.stringify({
      event_id: eventId,
      sent_at: new Date().toISOString(),
      dsn,
    }),
    JSON.stringify({ type: "event", content_type: "application/json" }),
    JSON.stringify({
      event_id: eventId,
      message: `sentry self-test: ${app.name}`,
      level: "info",
      platform: "javascript",
      release,
      environment: process.env["NODE_ENV"] ?? "production",
      tags: { selftest: "true", app: app.name },
    }),
  ];
  return `${lines.join("\n")}\n`;
}

const missing = apps
  .filter((app) => !process.env[app.dsn])
  .map((app) => app.dsn);
if (missing.length > 0) {
  console.error(`Sentry DSN missing for: ${missing.join(", ")}`);
  process.exit(1);
}

let failed = false;
for (const app of apps) {
  const dsn = process.env[app.dsn];
  const response = await fetch(envelopeUrl(dsn), {
    method: "POST",
    headers: { "content-type": "application/x-sentry-envelope" },
    body: envelope(dsn, app),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  }).catch(() => null);

  if (response?.ok === true) {
    console.log(`PASS ${app.name} -> sentry accepted`);
  } else {
    failed = true;
    console.error(`FAIL ${app.name} -> sentry rejected`);
  }
}

process.exit(failed ? 1 : 0);
