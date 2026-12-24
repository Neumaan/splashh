/**
 * Short-link visitor source and bot policy (T07.03, T14.04 confirmed design).
 * Classification reads `src`, `utm_source`, an external arrival referrer and
 * then the in-app browser user-agent fallback, in that priority order. Only
 * these normalized categories are stored in memory, Upstash and Postgres;
 * raw signals and visitor identifiers never leave the request.
 */
export const shortLinkSourceCategories = [
  "direct",
  "other",
  "qr",
  "instagram",
  "youtube",
  "tiktok",
  "linkedin",
  "x",
  "facebook",
  "threads",
  "github",
  "email",
] as const;

export type ShortLinkSourceCategory =
  (typeof shortLinkSourceCategories)[number];

export interface ShortLinkSourcePolicy {
  readonly tokenCategories: Readonly<Record<string, ShortLinkSourceCategory>>;
  readonly referrerHostCategories: Readonly<
    Record<string, ShortLinkSourceCategory>
  >;
  readonly inAppUserAgentTokens: Readonly<
    Record<string, ShortLinkSourceCategory>
  >;
  readonly botUserAgentTokens: readonly string[];
}

export const shortLinkSourcePolicy = {
  // `src` and `utm_source` accept the same configured tokens (QR attribution
  // uses `src=qr` per T07.07).
  tokenCategories: {
    qr: "qr",
    instagram: "instagram",
    ig: "instagram",
    tiktok: "tiktok",
    youtube: "youtube",
    yt: "youtube",
    linkedin: "linkedin",
    x: "x",
    twitter: "x",
    facebook: "facebook",
    fb: "facebook",
    threads: "threads",
    github: "github",
    email: "email",
    newsletter: "email",
  },
  referrerHostCategories: {
    "instagram.com": "instagram",
    "l.instagram.com": "instagram",
    "lm.instagram.com": "instagram",
    "tiktok.com": "tiktok",
    "youtube.com": "youtube",
    "youtu.be": "youtube",
    "linkedin.com": "linkedin",
    "lnkd.in": "linkedin",
    "x.com": "x",
    "t.co": "x",
    "twitter.com": "x",
    "facebook.com": "facebook",
    "l.facebook.com": "facebook",
    "fb.com": "facebook",
    "threads.net": "threads",
    "threads.com": "threads",
    "github.com": "github",
  },
  inAppUserAgentTokens: {
    instagram: "instagram",
    tiktok: "tiktok",
    fban: "facebook",
    fbav: "facebook",
    youtube: "youtube",
    linkedinapp: "linkedin",
  },
  botUserAgentTokens: [
    "bot",
    "crawler",
    "spider",
    "slurp",
    "bingpreview",
    "facebookexternalhit",
    "embedly",
    "headlesschrome",
    "curl/",
    "wget/",
    "python-requests",
    "go-http-client",
    "uptimerobot",
    "monitor",
  ],
} as const satisfies ShortLinkSourcePolicy;
