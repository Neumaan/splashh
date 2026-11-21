import { fileURLToPath } from "node:url";

import { expectTypeOf } from "expect-type";
import { describe, expect, it } from "vitest";

import { defaults } from "@saas/config/defaults";
import { limits } from "@saas/config/limits";
import { entitlementsFor, plans } from "@saas/config/plans";
import { routes, validateSlug } from "@saas/config/routes";
import { site } from "@saas/config/site";
import { AppError, safeFetch } from "@saas/errors";
import { fetchUserUrl, SsrfError } from "@saas/security";
import type { GuardedResponse, SsrfGuardOptions } from "@saas/security";

import {
  configKeyProblems,
  entryPointProblems,
  missingAgentHeadings,
  missingDocs,
  missingStubFlags,
} from "./support/repo-shape";

/**
 * Repository-shape invariants no single package can own: the docs every
 * workspace carries, the two headings in each AGENTS.md, the README sections
 * that keep `exports` and the code's environment reads honest, and the `stub`
 * flag that says whether a package is real yet.
 *
 * These run with the package tests, so a new app or package that forgets one
 * of them fails `pnpm verify` rather than rotting quietly.
 */

const ROOT = fileURLToPath(new URL("..", import.meta.url));

describe("workspace shape", () => {
  it("gives every app and package a README, an AGENTS.md and a GLOSSARY.md", () => {
    expect(missingDocs(ROOT)).toEqual([]);
  });

  it("gives every AGENTS.md the two required headings", () => {
    expect(missingAgentHeadings(ROOT)).toEqual([]);
  });

  it("lists every export in its README and points it at a file", () => {
    expect(entryPointProblems(ROOT)).toEqual([]);
  });

  it("documents exactly the config keys the source reads", () => {
    expect(configKeyProblems(ROOT)).toEqual([]);
  });

  it("declares a stub flag in every app and package", () => {
    expect(missingStubFlags(ROOT)).toEqual([]);
  });
});

/**
 * Seam 2 (spec §7.2): an app imports these packages through their `exports`
 * maps. A missing subpath or a widened signature must fail here, with no linter
 * involved. Runtime values and public types are both pinned.
 */
describe("real-package import smoke", () => {
  it("imports every config entry through its package subpath", () => {
    expect(site.name).toBe("Splashh");
    expect(plans.pro.id).toBe("pro");
    expect(routes.public.creator("asha")).toBe("/@asha");
    expect(limits.deletionGraceDays).toBe(14);
    expect(defaults.doubleOptIn).toBe(true);
    expect(validateSlug("asha").valid).toBe(true);
    expect(entitlementsFor("pro")?.quotas.subscribers).toBe(5000);
  });

  it("imports the error and security roots with their public signatures", () => {
    const error = new AppError("INTERNAL", "boom");
    expect(error).toMatchObject({
      name: "AppError",
      status: 500,
      code: "INTERNAL",
    });
    expect(new SsrfError("invalid-url", "bad").reason).toBe("invalid-url");

    expectTypeOf(site.name).toEqualTypeOf<"Splashh">();
    // The configured client is the only outbound one; pin its typed shape
    // instead of asserting `typeof`, which any function would satisfy.
    expectTypeOf(safeFetch).toMatchTypeOf<{
      get: unknown;
      post: unknown;
    }>();
    expectTypeOf(fetchUserUrl).toEqualTypeOf<
      (
        input: string | URL,
        options?: SsrfGuardOptions,
      ) => Promise<GuardedResponse>
    >();
  });

  it("reaches the imported SSRF guard through its package root", async () => {
    // A malformed URL is rejected before any network work, so this exercises
    // the real export without a network double.
    await expect(fetchUserUrl("not a url")).rejects.toMatchObject({
      reason: "invalid-url",
    });
  });
});
