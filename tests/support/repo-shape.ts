import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

/**
 * The repository-shape contract shared by `tests/repo.test.ts` and the
 * guardrail fixture. Every function takes the root it inspects, so the same
 * real check can be pointed at a deliberately broken fixture.
 *
 * Nothing here invents product data. It only checks the documents and the
 * `exports`/`stub` declarations the architecture already requires.
 */

const WORKSPACE_KINDS = ["apps", "packages"] as const;
const REQUIRED_DOCS = ["README.md", "AGENTS.md", "GLOSSARY.md"] as const;
const AGENT_HEADINGS = [
  "## What this package owns",
  "## What it must never do",
] as const;
const SKIP_DIRS = new Set([
  "node_modules",
  "dist",
  ".astro",
  ".turbo",
  ".stryker-tmp",
  "tests",
  "reports",
  "coverage",
]);

export interface Manifest {
  name?: unknown;
  exports?: unknown;
  stub?: unknown;
}

export function workspaceDirs(root: string): string[] {
  return WORKSPACE_KINDS.flatMap((kind) => {
    const directory = join(root, kind);
    if (!existsSync(directory)) {
      return [];
    }
    return readdirSync(directory, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => join(directory, entry.name));
  });
}

export function readManifest(dir: string): Manifest {
  const value: unknown = JSON.parse(
    readFileSync(join(dir, "package.json"), "utf8"),
  );
  return value !== null && typeof value === "object" ? value : {};
}

function exportEntries(value: unknown, prefix = ""): Array<[string, string]> {
  if (typeof value === "string") {
    return [[prefix || ".", value]];
  }
  if (value === null || typeof value !== "object") {
    return [];
  }
  return Object.entries(value).flatMap(([key, target]) =>
    exportEntries(target, prefix === "" ? key : `${prefix}${key}`),
  );
}

export function missingDocs(root: string): string[] {
  return workspaceDirs(root).flatMap((dir) =>
    REQUIRED_DOCS.filter((name) => !existsSync(join(dir, name))).map((name) =>
      relative(root, join(dir, name)),
    ),
  );
}

export function missingAgentHeadings(root: string): string[] {
  return workspaceDirs(root).flatMap((dir) => {
    const path = join(dir, "AGENTS.md");
    if (!existsSync(path)) {
      return [];
    }
    const text = readFileSync(path, "utf8");
    return AGENT_HEADINGS.filter((heading) => !text.includes(heading)).map(
      (heading) => `${relative(root, dir)}: ${heading}`,
    );
  });
}

export function missingStubFlags(root: string): string[] {
  return workspaceDirs(root).flatMap((dir) => {
    const manifest = readManifest(dir);
    return typeof manifest.stub === "boolean"
      ? []
      : [`${relative(root, dir)}: stub`];
  });
}

export function entryPointProblems(root: string): string[] {
  return workspaceDirs(root).flatMap((dir) => {
    const manifest = readManifest(dir);
    const entries = exportEntries(manifest.exports);
    const name = typeof manifest.name === "string" ? manifest.name : "";
    const readmePath = join(dir, "README.md");
    const readme = existsSync(readmePath)
      ? readFileSync(readmePath, "utf8")
      : "";
    const problems: string[] = [];

    if (entries.length > 0 && !readme.includes("## Entry points")) {
      problems.push(`${relative(root, dir)}: README missing ## Entry points`);
    }

    for (const [subpath, target] of entries) {
      const publicPath = subpath === "." ? name : `${name}${subpath.slice(1)}`;
      if (!readme.includes(publicPath)) {
        problems.push(`${relative(root, dir)}: README missing ${publicPath}`);
      }
      if (!existsSync(join(dir, target))) {
        problems.push(`${relative(root, dir)}: export ${target} has no file`);
      }
    }

    return problems;
  });
}

function sourceFiles(dir: string): string[] {
  const found: string[] = [];
  const walk = (current: string): void => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) {
          walk(join(current, entry.name));
        }
        continue;
      }
      if (/\.(?:ts|tsx|astro|js|mjs)$/u.test(entry.name)) {
        found.push(join(current, entry.name));
      }
    }
  };
  walk(dir);
  return found;
}

function keysInSource(dir: string): string[] {
  const keys = new Set<string>();
  // Vite/Astro expose these themselves; they are not product config keys.
  const builtIn = new Set(["BASE_URL", "DEV", "MODE", "PROD", "SSR"]);
  for (const file of sourceFiles(dir)) {
    const text = readFileSync(file, "utf8");
    for (const match of text.matchAll(
      /(?:process\.env|import\.meta\.env)\.(?:\["?([A-Z0-9_]+)"?\]|([A-Z0-9_]+))/gu,
    )) {
      const key = match[1] ?? match[2];
      if (key !== undefined && !builtIn.has(key)) {
        keys.add(key);
      }
    }
    for (const match of text.matchAll(
      /(?:process\.env|import\.meta\.env)\[["']([A-Z0-9_]+)["']\]/gu,
    )) {
      const [key] = match.slice(1);
      if (key !== undefined && !builtIn.has(key)) {
        keys.add(key);
      }
    }
  }
  return [...keys].toSorted();
}

function keysInReadme(readme: string): string[] {
  const start = readme.indexOf("## Config keys");
  if (start === -1) {
    return [];
  }
  const rest = readme.slice(start + "## Config keys".length);
  const next = rest.indexOf("\n## ");
  const section = next === -1 ? rest : rest.slice(0, next);
  return [...section.matchAll(/`([A-Z][A-Z0-9_]+)`/gu)]
    .map((match) => match[1])
    .filter((key): key is string => key !== undefined)
    .toSorted();
}

export function configKeyProblems(root: string): string[] {
  return workspaceDirs(root).flatMap((dir) => {
    const sourceKeys = keysInSource(dir);
    // The shared config helper is the third source of config values named in
    // ARCHITECTURE.md §10.2, alongside process.env and import.meta.env.
    const usesConfigHelper = sourceFiles(dir).some((file) =>
      readFileSync(file, "utf8").includes('"@saas/config'),
    );
    const readmePath = join(dir, "README.md");
    if (!existsSync(readmePath)) {
      return [];
    }
    const readme = readFileSync(readmePath, "utf8");
    if (sourceKeys.length === 0) {
      return usesConfigHelper && !readme.includes("## Config keys")
        ? [
            `${relative(root, dir)}: README missing ## Config keys (config helper)`,
          ]
        : [];
    }
    if (!readme.includes("## Config keys")) {
      return [`${relative(root, dir)}: README missing ## Config keys`];
    }
    const documented = keysInReadme(readme);
    const missing = sourceKeys.filter((key) => !documented.includes(key));
    const extra = documented.filter((key) => !sourceKeys.includes(key));
    return [...missing, ...extra].map(
      (key) =>
        `${relative(root, dir)}: config key ${key} disagrees with source`,
    );
  });
}
