import type { Site, SiteAssets, SiteLegalIdentity } from "./lib/types";

export type { Site, SiteAssets, SitePwa, SitePwaIcon } from "./lib/types";

/**
 * Product identity and stable URLs (D95, D108, D117, D156-D158).
 * The single PRODUCT_NAME feeds the interface, both email senders and the
 * metadata consumers, so a rename is this one line and a config PR (D80).
 */
const PRODUCT_NAME = "Splashh";
const MOVED_PERMANENTLY = 301;

// `site` is `as const` for literal key/route inference. These widen only the
// reviewed-asset and verified-identity branches, which consumers must test for
// null instead of narrowing to a stand-in value.
const defineAssets = (assets: SiteAssets): SiteAssets => assets;
const defineLegalIdentity = (identity: SiteLegalIdentity): SiteLegalIdentity =>
  identity;

export const site = {
  name: PRODUCT_NAME,
  /** Appears in `pg_stat_activity`, so a stray client is attributable (D128). */
  appName: "splashh-api",
  urls: {
    marketing: "https://splashh.me",
    app: "https://app.splashh.me",
    api: "https://api.splashh.me",
    www: "https://www.splashh.me",
    status: "https://status.splashh.me",
  },
  wwwRedirect: {
    from: "https://www.splashh.me",
    to: "https://splashh.me",
    status: MOVED_PERMANENTLY,
  },
  supportEmail: "support@splashh.me",
  socialLinks: [],
  tagline: "Everything you are, in one place.",
  // O-S5-02: no artwork may be invented to satisfy the shell. Each reference
  // becomes real only when the reviewed asset lands.
  assets: defineAssets({
    wordmark: null,
    symbol: null,
    defaultOgImage: null,
    favicon: null,
    appleTouchIcon: null,
    pwaIcons: [],
  }),
  // D214/D215, D226: paths, install metadata, cache/update names and the
  // token mapping for manifest colors live here; no component hardcodes them.
  pwa: {
    manifestPath: "/manifest.webmanifest",
    serviceWorkerPath: "/sw.js",
    offlineFallbackPath: "/offline.html",
    scope: "/",
    startUrl: "/",
    display: "standalone",
    cacheNamePrefix: "splashh-public-shell",
    updateChannelName: "splashh-pwa-update",
    clientLockPrefix: "splashh-pwa-client",
    themeColorToken: "--color-forest",
    backgroundColorToken: "--color-bg",
  },
  // O-S5-03: the M8 footer and applicable email surfaces render these only
  // after the operator verifies the real legal identity.
  legalIdentity: defineLegalIdentity({
    verified: false,
    legalName: null,
    postalAddress: null,
  }),
  emailSenders: {
    transactional: PRODUCT_NAME,
    marketing: PRODUCT_NAME,
  },
  languages: {
    default: "en",
    supported: ["en"],
    formattingLocale: "en-US",
    direction: "ltr",
  },
  theme: {
    modes: ["system", "light", "dark"],
    defaultMode: "system",
    cookieName: "splashh_theme",
    cookieDomain: ".splashh.me",
    cookieMaxAgeDays: 365,
  },
  fonts: {
    heading: "Bricolage Grotesque",
    body: "DM Sans",
  },
  endpoints: {
    r2Endpoint: (accountId: string) =>
      `https://${accountId}.r2.cloudflarestorage.com`,
    posthog: "https://us.i.posthog.com",
    webRisk: "https://webrisk.googleapis.com",
  },
} as const satisfies Site;
