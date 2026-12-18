import { limits } from "@saas/config/limits";
import { site } from "@saas/config/site";
import { BadRequestError } from "@saas/errors";

import { marketingFormatters, marketingTranslator } from "./i18n";
import { assertBoundedText, assertMaxLength } from "./validation";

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
// oxlint-disable-next-line eslint/no-control-regex -- C0 controls and DEL must be stripped before URL scheme detection (root Rule 8)
const CONTROL_OR_WHITESPACE_PATTERN = /[\s\u0000-\u001f\u007f]+/gu;
const UNSAFE_URL_SCHEMES = ["javascript:", "data:", "vbscript:"] as const;
const LEGAL_SECTION_ANCHOR_PREFIX = "legal-section-";
const LEGAL_SECTION_HEADING_PREFIX = "legal-heading-";

/** Fixed heading ids stay namespaced away from section anchors and layout ids. */
export const LEGAL_RELATED_HEADING_ID = "legal-related-heading";
export const LEGAL_SUPPORT_HEADING_ID = "legal-support-heading";

/**
 * Maximum lengths reuse config-owned text/ops ceilings rather than inventing
 * template-specific numbers (D226, root Rule 8).
 */
const FIELD_LIMITS = {
  title: limits.text.pageTitle,
  summary: limits.text.bio,
  version: limits.text.buttonLabel,
  sectionId: limits.text.linkTitle,
  heading: limits.text.linkTitle,
  paragraph: limits.ops.errorMaxChars,
  bullet: limits.ops.errorMaxChars,
  linkLabel: limits.text.linkTitle,
  href: limits.ops.errorMaxChars,
} as const;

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
}

export interface SupportContactViewModel {
  readonly supportEmail: string;
  readonly supportEmailHref: string;
  readonly legalIdentity: VerifiedLegalIdentity | null;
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

/** Prefixed section ids cannot collide with layout ids such as `main-content`. */
export function legalSectionAnchorId(sectionId: string): string {
  return `${LEGAL_SECTION_ANCHOR_PREFIX}${sectionId}`;
}

export function legalSectionHeadingId(sectionId: string): string {
  return `${LEGAL_SECTION_HEADING_PREFIX}${sectionId}`;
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
  const normalized = href
    .replace(CONTROL_OR_WHITESPACE_PATTERN, "")
    .toLowerCase();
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
    assertBoundedText(
      link.label,
      FIELD_LIMITS.linkLabel,
      `${itemSubject}.label`,
    );
    assertBoundedText(link.href, FIELD_LIMITS.href, `${itemSubject}.href`);
    if (!isSafeHref(link.href)) {
      throw new BadRequestError(
        `${itemSubject}.href uses an unsafe URL scheme.`,
      );
    }
    if (requireUniqueHrefs) {
      const normalizedHref = link.href.trim();
      if (seenHrefs.has(normalizedHref)) {
        throw new BadRequestError(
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
  assertMaxLength(section.id, FIELD_LIMITS.sectionId, `${prefix}.id`);
  if (!SECTION_ID_PATTERN.test(section.id)) {
    throw new BadRequestError(
      `${prefix}.id must be a safe kebab-case identifier.`,
    );
  }
  if (seenIds.has(section.id)) {
    throw new BadRequestError(
      `${subject} contains duplicate section id "${section.id}".`,
    );
  }
  seenIds.add(section.id);
  assertBoundedText(section.heading, FIELD_LIMITS.heading, `${prefix}.heading`);
  if (section.paragraphs.length === 0) {
    throw new BadRequestError(
      `${prefix}.paragraphs must contain at least one paragraph.`,
    );
  }
  for (const [paragraphIndex, paragraph] of section.paragraphs.entries()) {
    assertBoundedText(
      paragraph,
      FIELD_LIMITS.paragraph,
      `${prefix}.paragraphs[${String(paragraphIndex)}]`,
    );
  }
  if (section.bullets !== undefined) {
    for (const [bulletIndex, bullet] of section.bullets.entries()) {
      assertBoundedText(
        bullet,
        FIELD_LIMITS.bullet,
        `${prefix}.bullets[${String(bulletIndex)}]`,
      );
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
    throw new BadRequestError(
      `${subject} sections must contain at least one section.`,
    );
  }
  const seenIds = new Set<string>();
  for (const [index, section] of sections.entries()) {
    validateSection(section, index, subject, seenIds);
  }
}

export function validateLegalDocument(document: LegalDocument): void {
  if (!isLegalDocumentKind(document.kind)) {
    throw new BadRequestError(
      `Legal document kind "${String(document.kind)}" is not supported.`,
    );
  }
  assertBoundedText(document.title, FIELD_LIMITS.title, "Legal document title");
  assertBoundedText(
    document.summary,
    FIELD_LIMITS.summary,
    "Legal document summary",
  );
  assertBoundedText(
    document.version,
    FIELD_LIMITS.version,
    "Legal document version",
  );
  if (!isValidIsoDate(document.effectiveDate)) {
    throw new BadRequestError(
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
  legalIdentity: LegalIdentityInput,
): SupportContactViewModel {
  return {
    supportEmail: site.supportEmail,
    supportEmailHref: `mailto:${site.supportEmail}`,
    legalIdentity: resolveVerifiedLegalIdentity(legalIdentity),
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
  legalIdentity: LegalIdentityInput = site.legalIdentity,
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
    contact: buildSupportContact(legalIdentity),
  };
}

export function buildContactViewModel(
  input: ContactPageInput,
  legalIdentity: LegalIdentityInput = site.legalIdentity,
): ContactViewModel {
  assertBoundedText(input.headline, FIELD_LIMITS.title, "Contact headline");
  assertBoundedText(input.summary, FIELD_LIMITS.summary, "Contact summary");
  validateSections(input.sections, "Contact");
  return {
    headline: input.headline,
    summary: input.summary,
    supportHeading: marketingTranslator.format("contact.supportHeading"),
    ...buildSupportContact(legalIdentity),
    sections: input.sections,
  };
}
