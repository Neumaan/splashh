import { defineConfig } from "drizzle-kit";

/**
 * Build-tool-only environment read. Drizzle Kit runs as a CLI before any app
 * environment is loaded, so there is no `env.ts` seam here; the raw read is
 * confined to this file and the ast-grep rule ignores exactly this path.
 */
// `generate` only reads the schema and never connects; a fallback URL keeps
// static analysis able to load the config. `migrate` still needs a real URL.
const PLACEHOLDER_URL = "postgres://localhost:5432/unused";
const databaseUrl =
  process.env["DIRECT_URL"] ?? process.env["DATABASE_URL"] ?? PLACEHOLDER_URL;

export default defineConfig({
  dialect: "postgresql",
  schema: ["./schema.ts", "./lib/schema/*.ts"],
  out: "./drizzle",
  casing: "snake_case",
  dbCredentials: { url: databaseUrl },
});
