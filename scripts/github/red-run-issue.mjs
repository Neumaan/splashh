#!/usr/bin/env node
/**
 * D68: a red scheduled run opens exactly one issue, names both developers,
 * links the run and gives a seven-day deadline. A later failure in the same
 * week comments on that issue instead of opening a second one.
 *
 * Shared by weekly-verify.yml and mutation.yml so the two workflows cannot
 * drift. The workflow supplies the title and the GitHub event environment.
 */
const SCRIPT_AND_NODE_ARGUMENTS = 2;
const title = process.argv[SCRIPT_AND_NODE_ARGUMENTS] ?? "";
if (title.length === 0) {
  throw new Error("red-run-issue.mjs needs an issue title");
}

const HOURS_PER_DAY = 24;
const MINUTES_PER_HOUR = 60;
const SECONDS_PER_MINUTE = 60;
const MILLISECONDS_PER_SECOND = 1000;
const MILLISECONDS_PER_DAY =
  HOURS_PER_DAY *
  MINUTES_PER_HOUR *
  SECONDS_PER_MINUTE *
  MILLISECONDS_PER_SECOND;
const DEADLINE_DAYS = 7;
const ISSUES_PER_PAGE = 100;
const DATE_LENGTH = 10;

const token = process.env["GITHUB_TOKEN"];
const repository = process.env["GITHUB_REPOSITORY"];
const serverUrl = process.env["GITHUB_SERVER_URL"] ?? "https://github.com";
const runId = process.env["GITHUB_RUN_ID"];
const actor = process.env["GITHUB_ACTOR"] ?? "unknown";
const apiUrl = process.env["GITHUB_API_URL"] ?? "https://api.github.com";
const developers =
  process.env["DEVELOPERS"] ??
  `@${repository?.split("/")[0] ?? "owner"} and @${actor}`;

if (token === undefined || repository === undefined || runId === undefined) {
  throw new Error(
    "red-run-issue.mjs needs GITHUB_TOKEN, GITHUB_REPOSITORY and GITHUB_RUN_ID",
  );
}

const runUrl = `${serverUrl}/${repository}/actions/runs/${runId}`;
const deadline = new Date(Date.now() + DEADLINE_DAYS * MILLISECONDS_PER_DAY)
  .toISOString()
  .slice(0, DATE_LENGTH);

async function api(path, options = {}) {
  const response = await fetch(`${apiUrl}${path}`, {
    ...options,
    headers: {
      authorization: `Bearer ${token}`,
      accept: "application/vnd.github+json",
      "content-type": "application/json",
      ...options.headers,
    },
  });
  if (!response.ok) {
    throw new Error(`GitHub API ${String(response.status)} for ${path}`);
  }
  return response.json();
}

const issues = await api(
  `/repos/${repository}/issues?state=open&per_page=${String(ISSUES_PER_PAGE)}`,
);
const existing = issues.find((issue) => issue.title === title);

if (existing !== undefined) {
  await api(`/repos/${repository}/issues/${String(existing.number)}/comments`, {
    method: "POST",
    body: JSON.stringify({
      body: `Another failure: ${runUrl}. The seven-day deadline remains ${deadline}.`,
    }),
  });
} else {
  await api(`/repos/${repository}/issues`, {
    method: "POST",
    body: JSON.stringify({
      title,
      body: [
        `Developers: ${developers}.`,
        `Failed run: ${runUrl}`,
        `Fix it or record why it is acceptable by ${deadline} (D68).`,
      ].join("\n"),
    }),
  });
}
