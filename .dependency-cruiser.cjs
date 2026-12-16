// @ts-check
// Boundary rules, not style rules. Two jobs:
//
// 1. Each package is a DEEP MODULE. Its public surface is its ENTRY POINTS:
//    the files at the package root (`index.ts`, and any other root file it
//    chooses to expose). Implementation lives in subfolders — `lib/` by
//    convention, `tests/` for tests — and is private. Prefer several small
//    entry points over one barrel that re-exports a whole subtree.
//
// 2. The architectural edges this repo has pinned: Workers cannot reach the
//    database, the SPA cannot reach the server packages, `@saas/config` and
//    `@saas/errors` are leaves, and Better Auth's tables stay private.
//
// The deep-module rules are path-depth based, so a new subfolder never needs a
// config change and adding an entry point never needs one either.

/** Where packages live. One immediate child dir per package (flat, no nesting). */
const PACKAGES_ROOT = "packages";

// --- derived patterns (no need to edit) -------------------------------------
const R = PACKAGES_ROOT;
/**
 * A package's private internals: anything nested inside a package subfolder.
 * The package's root files are its entry points and are NOT matched here:
 * they stay importable from outside.
 */
const PACKAGE_INTERNALS = `^${R}/[^/]+/[^/]+/`;

/**
 * The meta-test runs the same config from inside a fixture directory, so the
 * TypeScript config path has to be overridable there.
 */
const TS_CONFIG = process.env["DEPCRUISE_TSCONFIG"] ?? "tsconfig.base.json";

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    // --- deep modules --------------------------------------------------------
    {
      name: "entrypoint-boundary-from-app",
      comment:
        "App/root code may import a package's entry points (its root files), but nothing inside its subfolders.",
      severity: "error",
      from: { pathNot: `^${R}/` }, // importer is NOT inside any package
      to: { path: PACKAGE_INTERNALS },
    },
    {
      name: "entrypoint-boundary-across-packages",
      comment:
        "A package's own files import each other freely, but may reach OTHER packages only through their entry points, never their internals.",
      severity: "error",
      from: { path: `^${R}/([^/]+)/`, pathNot: `^${R}/[^/]+/tests/` },
      to: {
        path: PACKAGE_INTERNALS,
        pathNot: `^${R}/$1/`, // same package → intra-package freedom
      },
    },
    {
      name: "tests-through-entrypoints",
      comment:
        "Tests exercise a package through its entry points like everyone else: they may import any package's entry points and their own tests/ fixtures, but never any package's internals, not even their own.",
      severity: "error",
      from: { path: `^${R}/([^/]+)/tests/` },
      to: {
        path: PACKAGE_INTERNALS,
        pathNot: `^${R}/$1/tests/`, // own tests/ fixtures → allowed
      },
    },
    {
      name: "tests-folder-is-private",
      comment:
        "A package's tests/ folder is reachable only from tests: nothing else may import fixtures.",
      severity: "error",
      from: { pathNot: `^${R}/[^/]+/tests/` },
      to: { path: `^${R}/[^/]+/tests/` },
    },

    // --- architecture --------------------------------------------------------
    {
      name: "no-circular",
      severity: "error",
      from: {},
      to: { circular: true },
    },
    {
      // Workers has no TCP sockets. Importing the DB package into the
      // marketing build must fail here, not on the first request.
      name: "edge-safe-marketing",
      severity: "error",
      from: { path: "^apps/marketing" },
      to: { path: "^packages/(db|auth|email|security)" },
    },
    {
      // The SPA is browser code. Server-only packages never cross into it.
      name: "no-server-packages-in-web",
      severity: "error",
      from: { path: "^apps/web" },
      to: { path: "^packages/(db|auth|email|security)" },
    },
    {
      // Leaf packages: nothing in the workspace may be imported from them,
      // beyond their own files.
      name: "leaf-config",
      severity: "error",
      from: { path: "^packages/config" },
      to: { path: `^${R}/`, pathNot: `^${R}/config/` },
    },
    {
      name: "leaf-errors",
      severity: "error",
      from: { path: "^packages/errors" },
      to: { path: `^${R}/`, pathNot: `^${R}/errors/` },
    },
    {
      name: "contract-is-browser-safe",
      comment:
        "The contract ships in the SPA bundle. Its tests may use Node, but no source file may import a core module — there is no `node:fs` in the browser.",
      severity: "error",
      from: {
        path: "^packages/api-contract/",
        pathNot: "^packages/api-contract/tests/",
      },
      to: { dependencyTypes: ["core"] },
    },
    {
      // Better Auth owns its tables. Application code never reaches them
      // directly, so a schema change cannot silently break sessions.
      name: "auth-tables-are-private",
      severity: "error",
      from: { path: "^apps/" },
      to: { path: `^${R}/db/(?:lib/schema/auth|auth-schema)\\.ts$` },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    // Built bundles are ignored: they legitimately contain cycles between
    // lazy chunks and must never be analysed as source modules.
    exclude: {
      path: "^(tests/guardrails/fixtures/|apps/[^/]+/dist/|packages/[^/]+/dist/|apps/[^/]+/tests/fixtures/[^/]+/dist/)",
    },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: TS_CONFIG },
    enhancedResolveOptions: {
      extensions: [".ts", ".tsx", ".js", ".jsx", ".json"],
      exportsFields: ["exports"],
      conditionNames: ["import", "require", "node", "default"],
    },
  },
};
