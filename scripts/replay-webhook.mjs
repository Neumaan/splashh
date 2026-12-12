#!/usr/bin/env node
/**
 * Local-only signed replay (D126): signs the exact fixture bytes and posts
 * them to localhost. A non-local URL is refused before any request.
 */
import { signSvixPayload } from "@saas/security";
import { readFile } from "node:fs/promises";

const FIRST_ARGUMENT = 2;
const USAGE_EXIT = 2;
const REFUSAL_EXIT = 1;
const [fixture, rawUrl, id, timestamp, secret] =
  process.argv.slice(FIRST_ARGUMENT);
if (!fixture || !rawUrl || !id || !timestamp || !secret) {
  console.error(
    "usage: node scripts/replay-webhook.mjs <fixture> <url> <id> <timestamp> <secret>",
  );
  process.exit(USAGE_EXIT);
}

const url = new URL(rawUrl);
if (!["localhost", "127.0.0.1"].includes(url.hostname)) {
  console.error("replay-webhook refuses a non-local URL");
  process.exit(REFUSAL_EXIT);
}

const body = await readFile(fixture);
const signature = signSvixPayload({ id, timestamp, rawBody: body, secret });

const response = await fetch(url, {
  method: "POST",
  headers: {
    "content-type": "application/json",
    "svix-id": id,
    "svix-timestamp": timestamp,
    "svix-signature": signature,
  },
  body,
});
console.log(`replay status: ${response.status}`);
