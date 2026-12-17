import { site } from "@saas/config/site";

import { marketingFormatters, marketingTranslator } from "./i18n";
import { assertNonEmpty } from "./validation";

/**
 * Legal and contact template contracts (T05.14, D219, D220, D224, D225, D226).
 *
 * Legal copy, versions, dates and contact section content are caller-supplied
 * once Spec 15/T15.06 approve them; this module validates them, formats dates
 * in `en-US` UTC and exposes the catalog-owned structural labels. Verified
 * operator identity renders only when both the flag and trimmed fields are
 * complete, so production stays address-free until O-S5-03 resolves.
 */

export const LEGAL_DOCUMENT_KINDS = [
  "terms",
  "privacy",
  "content",
  "cookie",
  "refund",
] as const;

export type LegalDocumentKind = (typeof LEGAL_DOCUMENT_KINDS)[number];

const LEGAL_DOCUMENT_KIND_SET: ReadonlySet<string> = new Set(
  LEGAL_DOCUMENT_KINDS,
);

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/u;
const SECTION_ID_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u;
const WHITESPACE_PATTERN = /\s+/gu;
const UNSAFE_URL_SCHEMES = ["javascript:", "data:", "vbscript:"] as const;

export interface LegalLink {
  readonly label: string;
  readonly href: string;
}

export interface LegalSection {
  readonly id: string;
  readonly heading: string;
  readonly paragraphs: readonly string[];
  readonly bullets?: readonly string[] | undefined;
  readonly links?: readonly LegalLink[] | undefined;
}

export interface LegalDocument {
  readonly kind: LegalDocumentKind;
  readonly title: string;
  readonly summary: string;
  readonly version: string;
  readonly effectiveDate: string;
  readonly sections: readonly LegalSection[];
  readonly relatedLinks?: readonly LegalLink[] | undefined;
}

export interface LegalIdentityInput {
  readonly verified: boolean;
  readonly legalName: string | null;
  readonly postalAddress: string | null;
}

export interface VerifiedLegalIdentity {
  readonly legalName: string;
  readonly postalAddress: string;
}

export interface ContactPageInput {
  readonly headline: string;
  readonly summary: string;
  readonly sections: readonly LegalSection[];
  readonly legalIdentity?: LegalIdentityInput | undefined;
}

export interface SupportContactViewModel {
  readonly supportEmail: string;
  readonly supportEmailHref: string;
  readonly legalIdentity: VerifiedLegalIdentity | null;
}

export interface LegalViewModelOptions {
  readonly legalIdentity?: LegalIdentityInput | undefined;
}

export interface LegalDocumentViewModel {
  readonly kind: LegalDocumentKind;
  readonly title: string;
  readonly summary: string;
  readonly version: string;
  readonly versionLabel: string;
  readonly effectiveLabel: string;
  readonly effectiveDate: string;
  readonly effectiveDateLabel: string;
  readonly tocHeading: string;
  readonly tocNavLabel: string;
  readonly relatedHeading: string;
  readonly relatedNavLabel: string;
  readonly supportHeading: string;
  readonly sections: readonly LegalSection[];
  readonly relatedLinks: readonly LegalLink[];
  readonly contact: SupportContactViewModel;
}

export interface ContactViewModel extends SupportContactViewModel {
  readonly headline: string;
  readonly summary: string;
  readonly supportHeading: string;
  readonly sections: readonly LegalSection[];
}

export function isLegalDocumentKind(value: string): value is LegalDocumentKind {
  return LEGAL_DOCUMENT_KIND_SET.has(value);
}

function isValidIsoDate(value: string): boolean {
  const match = ISO_DATE_PATTERN.exec(value);
  if (match === null) {
    return false;
  }
  const yearText = match[1];
  const monthText = match[2];
  const dayText = match[3];
  if (
    yearText === undefined ||
    monthText === undefined ||
    dayText === undefined
  ) {
    return false;
  }
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function isSafeHref(href: string): boolean {
  const normalized = href.trim().replace(WHITESPACE_PATTERN, "").toLowerCase();
  return !UNSAFE_URL_SCHEMES.some((scheme) => normalized.startsWith(scheme));
}

function validateLinkList(
  links: readonly LegalLink[],
  subject: string,
  requireUniqueHrefs: boolean,
): void {
  const seenHrefs = new Set<string>();
  for (const [index, link] of links.entries()) {
    const itemSubject = `${subject}[${String(index)}]`;
    assertNonEmpty(link.label, `${itemSubject}.label`);
    assertNonEmpty(link.href, `${itemSubject}.href`);
    if (!isSafeHref(link.href)) {
      throw new Error(`${itemSubject}.href uses an unsafe URL scheme.`);
    }
    if (requireUniqueHrefs) {
      const normalizedHref = link.href.trim();
      if (seenHrefs.has(normalizedHref)) {
        throw new Error(
          `${subject} contains duplicate href "${normalizedHref}".`,
        );
      }
      seenHrefs.add(normalizedHref);
    }
  }
}

function validateSection(
  section: LegalSection,
  index: number,
  subject: string,
  seenIds: Set<string>,
): void {
  const prefix = `${subject} sections[${String(index)}]`;
  if (!SECTION_ID_PATTERN.test(section.id)) {
    throw new Error(`${prefix}.id must be a safe kebab-case identifier.`);
  }
  if (seenIds.has(section.id)) {
    throw new Error(
      `${subject} contains duplicate section id "${section.id}".`,
    );
  }
  seenIds.add(section.id);
  assertNonEmpty(section.heading, `${prefix}.heading`);
  if (section.paragraphs.length === 0) {
    throw new Error(
      `${prefix}.paragraphs must contain at least one paragraph.`,
    );
  }
  for (const [paragraphIndex, paragraph] of section.paragraphs.entries()) {
    assertNonEmpty(
      paragraph,
      `${prefix}.paragraphs[${String(paragraphIndex)}]`,
    );
  }
  if (section.bullets !== undefined) {
    for (const [bulletIndex, bullet] of section.bullets.entries()) {
      assertNonEmpty(bullet, `${prefix}.bullets[${String(bulletIndex)}]`);
    }
  }
  if (section.links !== undefined) {
    validateLinkList(section.links, `${prefix}.links`, false);
  }
}

function validateSections(
  sections: readonly LegalSection[],
  subject: string,
): void {
  if (sections.length === 0) {
    throw new Error(`${subject} sections must contain at least one section.`);
  }
  const seenIds = new Set<string>();
  for (const [index, section] of sections.entries()) {
    validateSection(section, index, subject, seenIds);
  }
}

export function validateLegalDocument(document: LegalDocument): void {
  if (!isLegalDocumentKind(document.kind)) {
    throw new Error(
      `Legal document kind "${String(document.kind)}" is not supported.`,
    );
  }
  assertNonEmpty(document.title, "Legal document title");
  assertNonEmpty(document.summary, "Legal document summary");
  assertNonEmpty(document.version, "Legal document version");
  if (!isValidIsoDate(document.effectiveDate)) {
    throw new Error(
      "Legal document effectiveDate must be a valid YYYY-MM-DD calendar date.",
    );
  }
  validateSections(document.sections, "Legal document");
  if (document.relatedLinks !== undefined) {
    validateLinkList(
      document.relatedLinks,
      "Legal document relatedLinks",
      true,
    );
  }
}

export function resolveVerifiedLegalIdentity(
  identity: LegalIdentityInput,
): VerifiedLegalIdentity | null {
  if (!identity.verified) {
    return null;
  }
  const legalName = identity.legalName?.trim();
  const postalAddress = identity.postalAddress?.trim();
  if (
    legalName === undefined ||
    legalName.length === 0 ||
    postalAddress === undefined ||
    postalAddress.length === 0
  ) {
    return null;
  }
  return { legalName, postalAddress };
}

function buildSupportContact(
  legalIdentity: LegalIdentityInput | undefined,
): SupportContactViewModel {
  return {
    supportEmail: site.supportEmail,
    supportEmailHref: `mailto:${site.supportEmail}`,
    legalIdentity: resolveVerifiedLegalIdentity(
      legalIdentity ?? site.legalIdentity,
    ),
  };
}

function formatEffectiveDate(effectiveDate: string): string {
  return marketingFormatters.formatDate(effectiveDate, {
    timeZone: "UTC",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export function buildLegalDocumentViewModel(
  document: LegalDocument,
  options: LegalViewModelOptions = {},
): LegalDocumentViewModel {
  validateLegalDocument(document);
  const translator = marketingTranslator;
  return {
    kind: document.kind,
    title: document.title,
    summary: document.summary,
    version: document.version,
    versionLabel: translator.format("legal.versionLabel", {
      version: document.version,
    }),
    effectiveLabel: translator.format("legal.effectiveLabel"),
    effectiveDate: document.effectiveDate,
    effectiveDateLabel: formatEffectiveDate(document.effectiveDate),
    tocHeading: translator.format("legal.tocHeading"),
    tocNavLabel: translator.format("legal.tocNavLabel"),
    relatedHeading: translator.format("legal.relatedHeading"),
    relatedNavLabel: translator.format("legal.relatedNavLabel"),
    supportHeading: translator.format("legal.supportHeading"),
    sections: document.sections,
    relatedLinks: document.relatedLinks ?? [],
    contact: buildSupportContact(options.legalIdentity),
  };
}

export function buildContactViewModel(
  input: ContactPageInput,
): ContactViewModel {
  assertNonEmpty(input.headline, "Contact headline");
  assertNonEmpty(input.summary, "Contact summary");
  validateSections(input.sections, "Contact");
  return {
    headline: input.headline,
    summary: input.summary,
    supportHeading: marketingTranslator.format("contact.supportHeading"),
    ...buildSupportContact(input.legalIdentity),
    sections: input.sections,
  };
}
