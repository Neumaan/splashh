import { migrate } from "drizzle-orm/node-postgres/migrator";

import { closeDb, getDb } from "./index";
import { assertLocalSeedTarget } from "./lib/seed-guard";
import { settings } from "./lib/schema/settings";

/**
 * Development-only seed. It applies the committed migrations and writes the
 * one M0 settings row; it invents no user, page or product data. The guard runs
 * before a pool exists, so a production URL cannot be touched.
 */
const connectionString = process.env["DATABASE_URL"];
if (connectionString === undefined) {
  throw new Error("DATABASE_URL is required for db:seed");
}

assertLocalSeedTarget(
  { connectionString },
  process.env["NODE_ENV"] ?? "development",
);

const db = getDb({ connectionString });
await migrate(db, {
  migrationsFolder: new URL("./drizzle", import.meta.url).pathname,
});

await db
  .insert(settings)
  .values({
    key: "ops.alerts.neon",
    value: { billingCycle: "local-development", fired: [] },
  })
  .onConflictDoNothing();

await closeDb();
