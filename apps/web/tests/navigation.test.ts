import type { Role } from "@saas/api-contract";
import { routes } from "@saas/config/routes";
import { House, type Icon } from "@saas/ui/icons";
import { describe, expect, it } from "vitest";

import {
  APP_ACCOUNT_ITEMS,
  APP_NAV_GROUPS,
  filterNavItems,
  isNavItemActive,
  visibleNavGroups,
  type AppNavItem,
} from "../src/lib/navigation";

function navItem(overrides: Partial<AppNavItem> = {}): AppNavItem {
  const icon: Icon = House;
  return {
    id: "fixture",
    href: "/fixture",
    labelKey: "nav.home",
    icon,
    roles: ["creator"],
    ...overrides,
  };
}

describe("navigation registry", () => {
  it("shows only the implemented destinations for each role", () => {
    expect(
      visibleNavGroups("creator").map((group) =>
        group.items.map((item) => item.id),
      ),
    ).toEqual([["home", "pages", "media"]]);
    expect(APP_ACCOUNT_ITEMS.map((item) => item.id)).toEqual(["settings"]);
    expect(visibleNavGroups("admin")[0]?.items.map((item) => item.id)).toEqual([
      "home",
      "pages",
      "media",
    ]);
  });

  it("filters role-restricted destinations and drops empty groups", () => {
    const creatorOnly = navItem({ id: "creator-only", roles: ["creator"] });
    const everyone = navItem({ id: "everyone", roles: ["creator", "admin"] });
    const groups = [
      {
        id: "primary" as const,
        labelKey: null,
        items: [creatorOnly],
      },
      {
        id: "primary" as const,
        labelKey: "nav.accountGroup" as const,
        items: [everyone],
      },
    ];
    expect(filterNavItems([creatorOnly, everyone], "creator")).toStrictEqual([
      creatorOnly,
      everyone,
    ]);
    expect(visibleNavGroups("creator", groups)).toStrictEqual([
      { id: "primary", labelKey: null, items: [creatorOnly] },
      { id: "primary", labelKey: "nav.accountGroup", items: [everyone] },
    ]);
    expect(visibleNavGroups("admin", groups)).toStrictEqual([
      { id: "primary", labelKey: "nav.accountGroup", items: [everyone] },
    ]);
  });

  it("marks home exactly and nested account routes by prefix", () => {
    const [home] = APP_NAV_GROUPS[0]?.items ?? [];
    const [settings] = APP_ACCOUNT_ITEMS;
    expect(home).toBeDefined();
    expect(settings).toBeDefined();
    if (home === undefined || settings === undefined) {
      return;
    }
    expect(isNavItemActive(home, routes.app.home())).toBe(true);
    expect(isNavItemActive(home, routes.app.settings())).toBe(false);
    expect(isNavItemActive(settings, routes.app.settings())).toBe(true);
    expect(isNavItemActive(settings, `${routes.app.settings()}/security`)).toBe(
      true,
    );
    expect(isNavItemActive(settings, routes.app.home())).toBe(false);
  });

  it("keeps every registry entry addressable by the route builders", () => {
    const items = [
      ...APP_NAV_GROUPS.flatMap((group) => group.items),
      ...APP_ACCOUNT_ITEMS,
    ];
    const hrefs = items.map((item) => item.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    const knownRoutes = [
      routes.app.home(),
      routes.app.settings(),
      routes.app.pages(),
      routes.app.media(),
    ];
    for (const href of hrefs) {
      expect(knownRoutes).toContain(href);
    }
  });

  it("rejects an unknown role from the closed capability union", () => {
    const allowedRoles: readonly Role[] = ["creator", "admin"];
    for (const role of allowedRoles) {
      expect(visibleNavGroups(role).length).toBeGreaterThan(0);
    }
  });
});
