#!/usr/bin/env node
/**
 * Manual proof that a public write route's sliding window works from outside
 * the process. Not a Vitest test: an operator runs it against dev or CI.
 *
 *   node scripts/flood-rate-limit.mjs <url> [requests]
 */
const USAGE_EXIT = 2;
const ARGV_OFFSET = 2;
const EXPECTED_ARGUMENTS = 1;
const DEFAULT_REQUESTS = 50;
const NO_LIMIT_EXIT = 1;
const TOO_MANY_REQUESTS = 429;
const args = process.argv.slice(ARGV_OFFSET);
if (args.length < EXPECTED_ARGUMENTS) {
  console.error("usage: node scripts/flood-rate-limit.mjs <url> [requests]");
  process.exit(USAGE_EXIT);
}

const target = args[0];
const count =
  args.length > EXPECTED_ARGUMENTS ? Number(args[1]) : DEFAULT_REQUESTS;
if (!Number.isInteger(count) || count <= 0) {
  console.error("requests must be a positive integer");
  process.exit(USAGE_EXIT);
}

const histogram = new Map();
for (let index = 0; index < count; index += 1) {
  const response = await fetch(target, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      email: `flood-${index}@example.test`,
      honeypot: "",
    }),
  });
  histogram.set(response.status, (histogram.get(response.status) ?? 0) + 1);
  await response.arrayBuffer();
}

for (const [status, total] of [...histogram.entries()].toSorted(
  (a, b) => a[0] - b[0],
)) {
  console.log(`${String(status)}: ${String(total)}`);
}

if (!histogram.has(TOO_MANY_REQUESTS)) {
  console.error("no 429 observed — the route is not rate limited");
  process.exitCode = NO_LIMIT_EXIT;
}
