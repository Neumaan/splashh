import { site } from "@saas/config/site";

/**
 * Marketing metadata is a pure projection of page input plus config (D219,
 * D220, D226). Missing approved assets and unverified legal identity are
 * represented by absent tags, never invented fallback values.
 */

export type MarketingImageAsset = NonNullable<
  typeof site.assets.defaultOgImage
>;

export type MarketingPageType = "website" | "article";

export interface MarketingArticleSeoInput {
  readonly publishedAt?: Date | undefined;
  readonly updatedAt?: Date | undefined;
  readonly category?: string | undefined;
  readonly topics?: readonly string[] | undefined;
  readonly author?: string | undefined;
}

interface MarketingArticleSeo {
  readonly publishedTime: string | null;
  readonly modifiedTime: string | null;
  readonly section: string | null;
  readonly tags: readonly string[];
  readonly author: string | null;
}

export interface MarketingRssLink {
  readonly href: string;
  readonly title: string;
}

export interface MarketingSeoInput {
  readonly title: string;
  readonly description: string;
  readonly pathname: string;
  /** `undefined` uses the configured default social card; `null` omits it. */
  readonly image?: MarketingImageAsset | null | undefined;
  readonly noindex?: boolean | undefined;
  readonly type?: MarketingPageType | undefined;
  readonly article?: MarketingArticleSeoInput | undefined;
}

export interface MarketingSeoOptions {
  readonly urls: {
    readonly marketing: string;
  };
  readonly assets: typeof site.assets;
  readonly legalIdentity: typeof site.legalIdentity;
  readonly socialLinks: readonly {
    readonly label: string;
    readonly url: string;
  }[];
}

export interface OrganizationSchema {
  readonly "@context": "https://schema.org";
  readonly "@type": "Organization";
  readonly name: string;
  readonly url: string;
  readonly address: string;
  readonly sameAs?: readonly string[];
}

interface HreflangLink {
  readonly hreflang: string;
  readonly href: string;
}

export interface MarketingSeo {
  readonly title: string;
  readonly description: string;
  readonly canonical: string | null;
  readonly noindex: boolean;
  readonly type: MarketingPageType;
  readonly image: MarketingImageAsset | null;
  readonly imageUrl: string | null;
  readonly twitterCard: "summary" | "summary_large_image";
  readonly favicon: string | null;
  readonly appleTouchIcon: string | null;
  readonly organizationSchema: OrganizationSchema | null;
  readonly jsonLd: string | null;
  readonly hreflang: readonly HreflangLink[];
  readonly article: MarketingArticleSeo | null;
}

const SLASHES_AT_END = /\/+$/u;

/**
 * Query and hash never form part of the canonical URL. The build emits paths
 * without trailing slashes, so `/pricing/` canonicalizes to `/pricing`.
 */
export function normalizeMarketingPath(pathname: string): string {
  const stripped = pathname.replace(SLASHES_AT_END, "");
  if (stripped.length === 0) {
    return "/";
  }
  return stripped.startsWith("/") ? stripped : `/${stripped}`;
}

function resolveMarketingUrl(pathname: string, base: string): string {
  return new URL(normalizeMarketingPath(pathname), base).href;
}

/**
 * D220: organization structured data appears only after the operator has
 * verified both the legal name and postal address. An incomplete verified
 * record is treated as unverified rather than published half-true.
 */
export function buildOrganizationSchema(
  options: MarketingSeoOptions,
): OrganizationSchema | null {
  const { legalIdentity } = options;
  if (!legalIdentity.verified) {
    return null;
  }
  const legalName = legalIdentity.legalName?.trim();
  const postalAddress = legalIdentity.postalAddress?.trim();
  if (
    legalName === undefined ||
    legalName.length === 0 ||
    postalAddress === undefined ||
    postalAddress.length === 0
  ) {
    return null;
  }

  const schema: OrganizationSchema = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: legalName,
    url: options.urls.marketing,
    address: postalAddress,
  };
  if (options.socialLinks.length === 0) {
    return schema;
  }
  return {
    ...schema,
    sameAs: options.socialLinks.map((link) => link.url),
  };
}

/** Escapes `<` so catalog/config text can never close the JSON-LD script. */
export function toJsonLd(schema: OrganizationSchema): string {
  return JSON.stringify(schema).replace(/</gu, "\\u003c");
}

function normalizeOptionalText(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed !== undefined && trimmed.length > 0 ? trimmed : null;
}

function toIsoDate(value: Date | undefined): string | null {
  if (value === undefined || Number.isNaN(value.getTime())) {
    return null;
  }
  return value.toISOString();
}

function buildArticleSeo(
  input: MarketingArticleSeoInput | undefined,
): MarketingArticleSeo | null {
  if (input === undefined) {
    return null;
  }
  return {
    publishedTime: toIsoDate(input.publishedAt),
    modifiedTime: toIsoDate(input.updatedAt),
    section: normalizeOptionalText(input.category),
    tags: (input.topics ?? [])
      .map((topic) => topic.trim())
      .filter((topic) => topic.length > 0),
    author: normalizeOptionalText(input.author),
  };
}

export function buildMarketingSeo(
  input: MarketingSeoInput,
  options: MarketingSeoOptions = site,
): MarketingSeo {
  const noindex = input.noindex ?? false;
  const image =
    input.image === undefined ? options.assets.defaultOgImage : input.image;
  const canonical = noindex
    ? null
    : resolveMarketingUrl(input.pathname, options.urls.marketing);
  const organizationSchema = buildOrganizationSchema(options);

  return {
    title: input.title,
    description: input.description,
    canonical,
    noindex,
    type: input.type ?? "website",
    image,
    imageUrl:
      image === null ? null : new URL(image.src, options.urls.marketing).href,
    twitterCard: image === null ? "summary" : "summary_large_image",
    favicon: options.assets.favicon,
    appleTouchIcon: options.assets.appleTouchIcon,
    organizationSchema,
    jsonLd: organizationSchema === null ? null : toJsonLd(organizationSchema),
    hreflang: buildHreflang(),
    article: buildArticleSeo(input.article),
  };
}

/**
 * D207 ships English only and marketing URLs stay unprefixed, so there is no
 * alternate URL to declare until a multilingual URL strategy is approved.
 */
function buildHreflang(): readonly HreflangLink[] {
  return [];
}
