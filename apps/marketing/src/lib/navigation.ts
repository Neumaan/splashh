import { routes } from "@saas/config/routes";
import { site } from "@saas/config/site";

import type { MarketingMessageKey } from "./i18n";

/**
 * One registry drives the desktop header, the responsive menu and the footer.
 * Only destinations that exist today appear: Home, the app's sign-in and
 * sign-up routes, and the configured support address. Features, pricing, blog
 * and legal pages join when their owned tickets add real routes and approved
 * content (D219, T05.10-T05.14).
 */
export interface MarketingNavItem {
  readonly id: "home" | "signIn" | "getStarted" | "contact";
  readonly labelKey: MarketingMessageKey;
  readonly href: string;
}

/** Resolves an app-relative route against the configured dashboard origin. */
export function appHref(path: string): string {
  return new URL(path, site.urls.app).href;
}

const HOME_ITEM: MarketingNavItem = {
  id: "home",
  labelKey: "nav.home",
  href: routes.marketing.home(),
};

const SIGN_IN_ITEM: MarketingNavItem = {
  id: "signIn",
  labelKey: "nav.signIn",
  href: appHref(routes.app.signIn()),
};

const GET_STARTED_ITEM: MarketingNavItem = {
  id: "getStarted",
  labelKey: "nav.getStarted",
  href: appHref(routes.app.signUp()),
};

const CONTACT_ITEM: MarketingNavItem = {
  id: "contact",
  labelKey: "nav.contact",
  href: `mailto:${site.supportEmail}`,
};

export const HEADER_NAV_ITEMS: readonly MarketingNavItem[] = [HOME_ITEM];
export const HEADER_ACTION_ITEMS: readonly MarketingNavItem[] = [
  SIGN_IN_ITEM,
  GET_STARTED_ITEM,
];
export const FOOTER_PRODUCT_ITEMS: readonly MarketingNavItem[] = [
  HOME_ITEM,
  SIGN_IN_ITEM,
  GET_STARTED_ITEM,
];
export const FOOTER_SUPPORT_ITEMS: readonly MarketingNavItem[] = [CONTACT_ITEM];
