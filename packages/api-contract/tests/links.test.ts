import { limits } from "@saas/config/limits";
import { describe, expect, it } from "vitest";

import {
  isEligibleLinkPreviewDestination,
  linkPreviewInputSchema,
  linkPreviewOutputSchema,
} from "../index";

/**
 * Link preview contract (T07.04): strict bounded input with automatic and
 * refresh modes, and a separate suggestion output that can be unavailable or
 * carry an asset-backed preview image.
 */
describe("links.preview contract", () => {
  const URL = "https://example.com/article";
  const ASSET_ID = "01950000-0000-7000-8000-000000000101";

  it("accepts automatic and refresh modes and bounds the URL from config", () => {
    expect(
      linkPreviewInputSchema.safeParse({ url: ` ${URL} `, mode: "automatic" }),
    ).toStrictEqual({
      success: true,
      data: { url: URL, mode: "automatic" },
    });
    expect(
      linkPreviewInputSchema.safeParse({ url: URL, mode: "refresh" }).success,
    ).toBe(true);
    expect(
      linkPreviewInputSchema.safeParse({
        url: "a".repeat(limits.content.destinationChars + 1),
        mode: "automatic",
      }).success,
    ).toBe(false);
    expect(
      linkPreviewInputSchema.safeParse({ url: URL, mode: "manual" }).success,
    ).toBe(false);
    expect(
      linkPreviewInputSchema.safeParse({
        url: URL,
        mode: "automatic",
        title: "override",
      }).success,
    ).toBe(false);
  });

  it("accepts only eligible HTTPS destinations with no credentials", () => {
    expect(isEligibleLinkPreviewDestination(` ${URL} `)).toBe(true);
    expect(isEligibleLinkPreviewDestination("https://example.com:443/a")).toBe(
      true,
    );
    expect(isEligibleLinkPreviewDestination("http://example.com/a")).toBe(
      false,
    );
    expect(
      isEligibleLinkPreviewDestination("https://user:pw@example.com/"),
    ).toBe(false);
    expect(isEligibleLinkPreviewDestination("https://example.com:8443/")).toBe(
      false,
    );
    expect(isEligibleLinkPreviewDestination("mailto:a@example.com")).toBe(
      false,
    );
    expect(isEligibleLinkPreviewDestination("")).toBe(false);
  });

  it("outputs a separate suggestion with optional image", () => {
    const expiresAt = "2026-12-22T11:00:00.000Z";
    expect(
      linkPreviewOutputSchema.safeParse({
        url: URL,
        status: "ready",
        title: "Example article",
        image: { assetId: ASSET_ID, url: "https://r2.test/preview", expiresAt },
      }).success,
    ).toBe(true);
    expect(
      linkPreviewOutputSchema.safeParse({
        url: URL,
        status: "unavailable",
        title: null,
        image: null,
      }).success,
    ).toBe(true);
    expect(
      linkPreviewOutputSchema.safeParse({
        url: URL,
        status: "ready",
        title: "a".repeat(limits.text.linkTitle + 1),
        image: null,
      }).success,
    ).toBe(false);
    expect(
      linkPreviewOutputSchema.safeParse({
        url: URL,
        status: "ready",
        title: "ok",
        image: null,
        html: "<script>",
      }).success,
    ).toBe(false);
  });
});
