import { describe, expect, it } from "vitest";

import { isPreviewHost } from "../index";

describe("isPreviewHost", () => {
  it.each([
    "app.workers.dev",
    "a.b.workers.dev",
    "APP.WORKERS.DEV",
    "app.workers.dev.",
    "app.onrender.com",
    "a.b.onrender.com",
  ])("accepts %s", (hostname) => {
    expect(isPreviewHost(hostname)).toBe(true);
  });

  it.each([
    "workers.dev",
    "onrender.com",
    "evilworkers.dev",
    "evil-onrender.com",
    "workers.dev.example.com",
    "app.workers.dev.example.com",
    "app.onrender.com.example.com",
    "example.com",
    "",
    " app.workers.dev",
    "app.workers.dev..",
  ])("rejects %s", (hostname) => {
    expect(isPreviewHost(hostname)).toBe(false);
  });
});
