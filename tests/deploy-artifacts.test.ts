import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { site } from "@saas/config/site";
import { describe, expect, it } from "vitest";

/**
 * Seam 4 — deployment artifacts (D151, D150, D133): parse the files the
 * deploy step actually consumes and assert the settled decisions. No cloud
 * account is contacted here.
 */
const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (path: string) => readFileSync(join(ROOT, path), "utf8");

describe("deploy artifacts", () => {
  it("keeps one free Virginia Render service with no autoDeploy", () => {
    const yaml = read("render.yaml");
    expect(yaml.match(/type: web/gu)).toHaveLength(1);
    expect(yaml).toContain("region: virginia");
    expect(yaml).toContain("plan: free");
    expect(yaml).toContain("autoDeploy: false");
    expect(yaml).toContain("healthCheckPath: /health");
    expect(yaml).not.toContain("preDeployCommand");
    for (const key of [
      "DIRECT_URL",
      "NEON_API_KEY",
      "RESEND_API_BASE_URL",
      "OPS_ALERT_EMAIL",
    ]) {
      expect(yaml).toContain(`key: ${key}`);
    }
  });

  it("reads Worker hosts from config with no example.com and no .astro assets", () => {
    for (const path of [
      "apps/marketing/wrangler.jsonc",
      "apps/web/wrangler.jsonc",
    ]) {
      const source = read(path);
      expect(source).not.toContain("example.com");
      expect(source).not.toContain(".astro");
    }
    expect(read("apps/marketing/wrangler.jsonc")).toContain(
      new URL(site.urls.marketing).hostname,
    );
    expect(read("apps/web/wrangler.jsonc")).toContain(
      new URL(site.urls.app).hostname,
    );
    expect(read("apps/marketing/astro.config.mjs")).toContain(
      "@saas/config/site",
    );
  });

  it("serializes deploys with a full checkout and no reviewer", () => {
    const workflow = read(".github/workflows/deploy.yml");
    expect(workflow).toContain("fetch-depth: 0");
    expect(workflow).toContain("cancel-in-progress: false");
    expect(workflow).toContain("group: deploy-production");
    expect(workflow).toContain("workflow_dispatch");
    expect(workflow).not.toContain("environment:");
    const expected = [
      "changes",
      "check",
      "migrate",
      "api",
      "marketing",
      "web",
      "smoke",
    ];
    const jobs = [...workflow.matchAll(/^  ([a-z]+):$/gmu)]
      .map((match) => match[1])
      .filter((name) => expected.includes(name ?? ""));
    expect(jobs).toEqual([
      "changes",
      "check",
      "migrate",
      "api",
      "marketing",
      "web",
      "smoke",
    ]);
  });

  it("ships every operations runbook", () => {
    const dir = join(ROOT, "docs", "runbooks");
    const files = readdirSync(dir);
    for (const name of [
      "jobs.md",
      "cache.md",
      "monitoring.md",
      "restore.md",
      "incident.md",
      "provisioning.md",
      "deploy.md",
      "dns-cutover.md",
      "rollback.md",
    ]) {
      expect(files).toContain(name);
    }
    expect(read("docs/runbooks/cache.md")).toContain("Spec 7");
    expect(read("docs/runbooks/monitoring.md")).toContain("three minutes");
    expect(read("docs/runbooks/restore.md")).toContain("RTO");
  });

  it("has no cron Worker keep-warm (D136)", () => {
    const workerSources = ["apps/marketing/src", "apps/web/src"].flatMap(
      (dir) => {
        const full = join(ROOT, dir);
        return readdirSync(full)
          .filter((name) => statSync(join(full, name)).isFile())
          .map((name) => read(`${dir}/${name}`));
      },
    );
    expect(workerSources.join("\n")).not.toMatch(/\bscheduled\s*\(/u);
    expect(read(".github/workflows/deploy.yml")).not.toContain("13 minutes");
  });
});
