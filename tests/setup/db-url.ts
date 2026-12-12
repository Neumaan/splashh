/**
 * The guard every real-database suite shares (D138). It fails loudly with the
 * exact start command when the test URL is absent, and refuses any host or
 * database name that could be a development or Neon database. No fallback to
 * `DATABASE_URL` exists: a truncated table outside `_test` is never possible.
 */
import { Pool } from "pg";

const TEST_HOSTS = ["localhost", "127.0.0.1", "postgres"];
const TEST_SUFFIX = "_test";
const START_COMMAND = "pnpm db:up";

export function testDatabaseUrl(): string {
  const url = process.env["TEST_DATABASE_URL"];
  if (url === undefined || url.length === 0) {
    throw new Error(`TEST_DATABASE_URL is required; run \`${START_COMMAND}\``);
  }
  const parsed = new URL(url);
  if (!TEST_HOSTS.includes(parsed.hostname)) {
    throw new Error(
      `TEST_DATABASE_URL host must be local; run \`${START_COMMAND}\``,
    );
  }
  if (!parsed.pathname.endsWith(TEST_SUFFIX)) {
    throw new Error(`TEST_DATABASE_URL must end in ${TEST_SUFFIX}`);
  }
  return url;
}

export function testPool(): Pool {
  return new Pool({ connectionString: testDatabaseUrl() });
}

/** Truncates only public tables, preserving `drizzle.__drizzle_migrations`. */
export async function truncatePublicTables(pool: Pool): Promise<void> {
  const result = await pool.query<{ tablename: string }>(
    "select tablename from pg_tables where schemaname = 'public'",
  );
  const names = result.rows.map((row) => `"public"."${row.tablename}"`);
  if (names.length === 0) {
    return;
  }
  await pool.query(`truncate ${names.join(", ")} restart identity cascade`);
}
