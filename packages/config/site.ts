import type { Site } from "./lib/types";

/**
 * Product identity and stable URLs (D95, D108, D117, D156-D158).
 * The single PRODUCT_NAME feeds the interface, both email senders and the
 * metadata consumers, so a rename is this one line and a config PR (D80).
 */
const PRODUCT_NAME = "Splashh";
const MOVED_PERMANENTLY = 301;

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
  },
} as const satisfies Site;
