import type { Role } from "@saas/api-contract";
import { routes } from "@saas/config/routes";
import { House, Stack, User, type Icon } from "@saas/ui/icons";

import type { WebMessageKey } from "./i18n";

/**
 * The one navigation registry that drives the desktop sidebar and the mobile
 * drawer (D213). An item appears only when its screen exists and the session's
 * role is permitted; empty groups disappear in `SidebarNav`.
 */
export interface AppNavItem {
  readonly id: string;
  readonly href: string;
  readonly labelKey: WebMessageKey;
  readonly icon: Icon;
  readonly roles: readonly Role[];
}

export interface AppNavGroup {
  readonly id: "primary";
  readonly labelKey: WebMessageKey | null;
  readonly items: readonly AppNavItem[];
}

const ALL_ROLES: readonly Role[] = ["creator", "admin"];

export const APP_NAV_GROUPS: readonly AppNavGroup[] = [
  {
    id: "primary",
    labelKey: null,
    items: [
      {
        id: "home",
        href: routes.app.home(),
        labelKey: "nav.home",
        icon: House,
        roles: ALL_ROLES,
      },
      {
        id: "pages",
        href: routes.app.pages(),
        labelKey: "nav.pages",
        icon: Stack,
        roles: ALL_ROLES,
      },
      {
        id: "media",
        href: routes.app.media(),
        labelKey: "nav.media",
        icon: Stack,
        roles: ALL_ROLES,
      },
    ],
  },
];

/** Account items stay pinned at the bottom of the sidebar (D213). */
export const APP_ACCOUNT_ITEMS: readonly AppNavItem[] = [
  {
    id: "settings",
    href: routes.app.settings(),
    labelKey: "nav.settings",
    icon: User,
    roles: ALL_ROLES,
  },
];

export function canShowNavItem(item: AppNavItem, role: Role): boolean {
  return item.roles.includes(role);
}

export function filterNavItems(
  items: readonly AppNavItem[],
  role: Role,
): readonly AppNavItem[] {
  return items.filter((item) => canShowNavItem(item, role));
}

/**
 * Drops groups whose visible items are empty and any empty account section.
 * The production registry only names implemented screens, so this is the
 * guard that keeps a future route from becoming an empty heading.
 */
export function visibleNavGroups(
  role: Role,
  groups: readonly AppNavGroup[] = APP_NAV_GROUPS,
): readonly AppNavGroup[] {
  return groups
    .map((group) => ({
      ...group,
      items: filterNavItems(group.items, role),
    }))
    .filter((group) => group.items.length > 0);
}

/**
 * Exact match for the home item and prefix match for nested screens. The home
 * route is `/`, so a naive prefix match would mark it active everywhere.
 */
export function isNavItemActive(item: AppNavItem, pathname: string): boolean {
  if (item.href === routes.app.home()) {
    return pathname === routes.app.home();
  }
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}
