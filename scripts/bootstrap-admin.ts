#!/usr/bin/env tsx
/**
 * Operator CLI to bootstrap an initial `admin` role or recover a locked-out
 * operator account by clearing enrolled 2FA factors (D196).
 *
 * Production runs require `--confirm` to avoid accidental privilege changes.
 */
import { parseArgs } from "node:util";

import {
  bootstrapAdminRole,
  closeDb,
  getDb,
  operatorResetTwoFactor,
} from "@saas/db";

const USAGE =
  "Usage: tsx scripts/bootstrap-admin.ts --email <email> [--reset-2fa] [--confirm]";

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      email: { type: "string" },
      "reset-2fa": { type: "boolean", default: false },
      confirm: { type: "boolean", default: false },
    },
    strict: true,
  });

  const email = values.email?.trim().toLowerCase();
  if (email === undefined || email.length === 0) {
    throw new Error(`Missing --email. ${USAGE}`);
  }

  const production = process.env["NODE_ENV"] === "production";
  if (production && !values.confirm) {
    throw new Error("Refusing to run in production without --confirm");
  }

  const connectionString = process.env["DATABASE_URL"];
  if (connectionString === undefined || connectionString.length === 0) {
    throw new Error("DATABASE_URL is required");
  }

  const db = getDb({ connectionString });
  const now = new Date();
  try {
    const ok = values["reset-2fa"]
      ? await operatorResetTwoFactor(db, email, now)
      : await bootstrapAdminRole(db, email, now);
    if (!ok) {
      throw new Error("No user found matching --email");
    }
    process.stdout.write(
      `${JSON.stringify({
        event: values["reset-2fa"] ? "admin.reset_2fa" : "admin.bootstrap",
        promoted: !values["reset-2fa"],
        resetTwoFactor: values["reset-2fa"],
      })}\n`,
    );
  } finally {
    await closeDb();
  }
}

await main();
