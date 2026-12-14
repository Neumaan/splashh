import { site } from "@saas/config/site";
import { describe, expect, it } from "vitest";

import {
  appHref,
  FOOTER_PRODUCT_ITEMS,
  FOOTER_SUPPORT_ITEMS,
  HEADER_ACTION_ITEMS,
  HEADER_NAV_ITEMS,
} from "../src/lib/navigation";
import { marketingTranslator } from "../src/lib/i18n";

/**
 * Behaviours under test (D207, D213, D219):
 *
 * 1. Header, responsive menu and footer share one registry whose links all
 *    resolve to real destinations: the marketing root, the app's sign-in and
 *    sign-up routes, or the configured support address.
 * 2. English-only means no language switcher entry exists in the shell.
 * 3. Every registry label resolves through the marketing catalog.
 */
const ALL_GROUPS = [
  HEADER_NAV_ITEMS,
  HEADER_ACTION_ITEMS,
  FOOTER_PRODUCT_ITEMS,
  FOOTER_SUPPORT_ITEMS,
];

describe("marketing navigation registry", () => {
  it("lists only implemented destinations", () => {
    expect(HEADER_NAV_ITEMS.map((item) => item.id)).toEqual(["home"]);
    expect(HEADER_ACTION_ITEMS.map((item) => item.id)).toEqual([
      "signIn",
      "getStarted",
    ]);
    expect(FOOTER_PRODUCT_ITEMS.map((item) => item.id)).toEqual([
      "home",
      "signIn",
      "getStarted",
    ]);
    expect(FOOTER_SUPPORT_ITEMS.map((item) => item.id)).toEqual(["contact"]);
  });

  it("resolves every href to a working destination", () => {
    for (const item of HEADER_NAV_ITEMS) {
      expect(item.href).toBe("/");
    }
    for (const item of [HEADER_ACTION_ITEMS, FOOTER_PRODUCT_ITEMS].flat()) {
      if (item.id === "home") {
        expect(item.href).toBe("/");
        continue;
      }
      expect(new URL(item.href).origin).toBe(site.urls.app);
    }
    expect(HEADER_ACTION_ITEMS[0]?.href).toBe(`${site.urls.app}/sign-in`);
    expect(HEADER_ACTION_ITEMS[1]?.href).toBe(`${site.urls.app}/sign-up`);
    expect(FOOTER_SUPPORT_ITEMS[0]?.href).toBe(`mailto:${site.supportEmail}`);
  });

  it("resolves app routes against the configured origin", () => {
    expect(appHref("/settings")).toBe(`${site.urls.app}/settings`);
    expect(appHref("sign-in")).toBe(`${site.urls.app}/sign-in`);
  });

  it("has no language switcher while English is the only language", () => {
    expect(site.languages.supported).toEqual(["en"]);
    for (const item of ALL_GROUPS.flat()) {
      expect(item.id).not.toMatch(/lang|locale/u);
      expect(item.href).not.toMatch(/lang=|locale=/u);
    }
  });

  it("formats every registry label from the catalog", () => {
    for (const item of ALL_GROUPS.flat()) {
      expect(marketingTranslator.hasKey(item.labelKey)).toBe(true);
      expect(marketingTranslator.format(item.labelKey)).not.toHaveLength(0);
    }
  });
});
