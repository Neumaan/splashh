#!/usr/bin/env node
/**
 * Provisioning check (D143, §6.8.6): names, DNS, health, readiness, Inngest,
 * the Postgres major, the direct-vs-pooled host and the certificates. Values
 * are never printed — only the missing key's name or the failed check.
 *
 * `--health-only` is the deploy poll: it needs no production env and no
 * workspace install, so the Render job can run it after the deploy hook.
 */
import { lookup } from "node:dns/promises";
import { connect as tlsConnect } from "node:tls";

// A standalone script that the Render job runs with plain `node`, where a
// workspace specifier would resolve into node_modules and Node refuses to strip
// types there. These are the package's declared root entry points, not internals.
import { site } from "../packages/config/site.ts";
import { routes } from "../packages/config/routes.ts";

const REQUIRED = [
  "DATABASE_URL",
  "DIRECT_URL",
  "CLERK_SECRET_KEY",
  "CLERK_PUBLISHABLE_KEY",
  "VITE_CLERK_PUBLISHABLE_KEY",
  "UPSTASH_REDIS_REST_URL",
  "UPSTASH_REDIS_REST_TOKEN",
  "RATE_LIMIT_SALT",
  "SENSITIVE_DATA_KEY_ID",
  "SENSITIVE_DATA_KEYS",
  "DODO_PAYMENTS_WEBHOOK_KEY",
  "RESEND_API_KEY",
  "RESEND_WEBHOOK_SECRET",
  "INNGEST_EVENT_KEY",
  "INNGEST_SIGNING_KEY",
  "SENTRY_DSN",
  "VITE_SENTRY_DSN",
  "PUBLIC_SENTRY_DSN",
  "SENTRY_AUTH_TOKEN",
  "RESEND_API_BASE_URL",
  "NEON_API_KEY",
  "NEON_PROJECT_ID",
  "NEON_API_BASE_URL",
  "CLOUDFLARE_API_BASE_URL",
  "CLOUDFLARE_API_TOKEN",
  "CLOUDFLARE_ZONE_ID",
  "OPS_ALERT_EMAIL",
];

const HEALTH_TIMEOUT_MS = 600_000;
const HEALTH_INTERVAL_MS = 5_000;
const REQUEST_TIMEOUT_MS = 5_000;
const HTTPS_PORT = 443;
const MOVED_PERMANENTLY = 301;
const OK = 200;
const POSTGRES_MAJOR = /PostgreSQL 18\./u;
const POOLED_HOST = "-pooler";

const state = { failed: false };

function fail(message) {
  console.error(`FAIL ${message}`);
  state.failed = true;
}

function pass(message) {
  console.log(`PASS ${message}`);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchWithTimeout(url, init = {}) {
  return fetch(url, {
    ...init,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  }).catch(() => null);
}

/** `/health` answers from memory; the body and no-store header are the proof. */
async function healthIsReady() {
  const response = await fetchWithTimeout(
    `${site.urls.api}${routes.api.health()}`,
  );
  if (response?.status !== OK) {
    return false;
  }
  if (!(response.headers.get("cache-control") ?? "").includes("no-store")) {
    return false;
  }
  const body = await response.json().catch(() => null);
  return (
    body !== null &&
    typeof body === "object" &&
    body.status === "ok" &&
    typeof body.uptime === "number"
  );
}

/** Polls for the deploy to come up instead of failing on the first 502. */
async function pollHealth() {
  const deadline = Date.now() + HEALTH_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (await healthIsReady()) {
      pass("/health is ready");
      return;
    }
    await sleep(HEALTH_INTERVAL_MS);
  }
  fail("/health did not become ready within ten minutes");
}

function hostOf(url) {
  return new URL(url).hostname;
}

async function checkDns(hosts) {
  for (const host of hosts) {
    const resolved = await lookup(host).catch(() => null);
    if (resolved === null) {
      fail(`DNS did not resolve ${host}`);
    } else {
      pass(`DNS resolves ${host}`);
    }
  }
}

async function checkWwwRedirect() {
  const response = await fetchWithTimeout(site.urls.www, {
    redirect: "manual",
  });
  if (response?.status !== MOVED_PERMANENTLY) {
    fail("www does not answer 301 to the apex");
    return;
  }
  const location = response.headers.get("location");
  if (location === null || hostOf(location) !== hostOf(site.urls.marketing)) {
    fail("www 301 does not point at the marketing host");
    return;
  }
  pass("www answers 301 to the apex");
}

async function checkCertificate(host) {
  const certificate = await new Promise((resolve) => {
    const socket = tlsConnect(
      { host, port: HTTPS_PORT, servername: host, rejectUnauthorized: true },
      () => {
        resolve(socket.getPeerCertificate());
        socket.end();
      },
    );
    socket.on("error", () => {
      resolve(null);
      socket.destroy();
    });
    socket.setTimeout(REQUEST_TIMEOUT_MS, () => {
      resolve(null);
      socket.destroy();
    });
  });

  if (certificate === null || certificate.valid_to === undefined) {
    fail(`no valid certificate for ${host}`);
    return;
  }
  if (new Date(certificate.valid_to).getTime() <= Date.now()) {
    fail(`certificate expired for ${host}`);
    return;
  }
  pass(`certificate valid for ${host}`);
}

async function checkReadiness() {
  const { Pool } = await import("pg");
  const { Redis } = await import("@upstash/redis");

  const pool = new Pool({
    connectionString: process.env["DATABASE_URL"],
    connectionTimeoutMillis: REQUEST_TIMEOUT_MS,
    query_timeout: REQUEST_TIMEOUT_MS,
  });
  const redis = new Redis({
    url: process.env["UPSTASH_REDIS_REST_URL"],
    token: process.env["UPSTASH_REDIS_REST_TOKEN"],
    retry: false,
  });

  try {
    await pool.query("select 1");
    pass("database readiness");
  } catch {
    fail("database readiness");
  }

  try {
    await redis.ping();
    pass("redis readiness");
  } catch {
    fail("redis readiness");
  } finally {
    await pool.end().catch(() => undefined);
  }
}

async function checkInngest() {
  const { createInngest } = await import("../apps/api/src/jobs/client.ts");
  const client = createInngest({
    INNGEST_EVENT_KEY: process.env["INNGEST_EVENT_KEY"],
    INNGEST_SIGNING_KEY: process.env["INNGEST_SIGNING_KEY"],
  });
  try {
    // A provisioning event has no handler, so it proves reachability without
    // starting a job or repeating a side effect.
    await client.send({
      name: "provision/check",
      data: { at: new Date().toISOString() },
    });
    pass("inngest event accepted");
  } catch {
    fail("inngest event rejected");
  }
}

async function checkPostgres() {
  const { Pool } = await import("pg");
  const directUrl = new URL(process.env["DIRECT_URL"]);
  const pooledUrl = new URL(process.env["DATABASE_URL"]);

  if (!directUrl.hostname.includes(POOLED_HOST)) {
    pass("direct URL is not the pooled host");
  } else {
    fail("direct URL points at the pooled host");
  }
  if (pooledUrl.hostname.includes(POOLED_HOST)) {
    pass("runtime URL is the pooled host");
  } else {
    fail("runtime URL is not the pooled host");
  }

  const pool = new Pool({
    connectionString: process.env["DIRECT_URL"],
    connectionTimeoutMillis: REQUEST_TIMEOUT_MS,
    query_timeout: REQUEST_TIMEOUT_MS,
  });
  try {
    const result = await pool.query("select version()");
    const version = String(result.rows[0]?.version ?? "");
    if (POSTGRES_MAJOR.test(version)) {
      pass("postgres is version 18");
    } else {
      fail("postgres is not version 18");
    }
  } catch {
    fail("direct database connection");
  } finally {
    await pool.end().catch(() => undefined);
  }
}

const healthOnly = process.argv.includes("--health-only");

if (healthOnly) {
  await pollHealth();
  process.exit(state.failed ? 1 : 0);
}

const missing = REQUIRED.filter((key) => !process.env[key]);
if (missing.length > 0) {
  fail(`missing production env: ${missing.toSorted().join(", ")}`);
}

await checkDns([
  hostOf(site.urls.marketing),
  hostOf(site.urls.app),
  hostOf(site.urls.api),
  hostOf(site.urls.www),
  hostOf(site.urls.status),
]);

if (await healthIsReady()) {
  pass("/health is ready");
} else {
  fail("/health is not answering 200 with the expected body");
}

await checkReadiness();
await checkInngest();
await checkWwwRedirect();

for (const host of [
  hostOf(site.urls.marketing),
  hostOf(site.urls.app),
  hostOf(site.urls.api),
]) {
  await checkCertificate(host);
}

await checkPostgres();

process.exit(state.failed ? 1 : 0);
