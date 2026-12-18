import type {
  ContactPageInput,
  LegalDocument,
  LegalDocumentKind,
  LegalIdentityInput,
  LegalLink,
} from "../../../src/lib/legal";

/**
 * Test-only fixture copy for the T05.14 legal/contact template slice. None of
 * this copy or identity is approved production legal text; it exists only in
 * the isolated fixture application under `tests/fixtures/legal`.
 */

const TERMS_LINK: LegalLink = {
  label: "Terms fixture",
  href: "/terms/",
};

const PRIVACY_LINK: LegalLink = {
  label: "Privacy fixture notice",
  href: "/privacy/",
};

const COOKIE_LINK: LegalLink = {
  label: "Cookie fixture notice",
  href: "/cookie/",
};

const CONTACT_LINK: LegalLink = {
  label: "Contact fixture support page",
  href: "/contact/",
};

const TERMS_DOCUMENT: LegalDocument = {
  kind: "terms",
  title: "Terms of service fixture",
  summary: "Test-only fixture summary for the legal document template.",
  version: "2026.12-fixture",
  effectiveDate: "2026-12-01",
  sections: [
    {
      id: "using-the-service",
      heading: "Using the service fixture",
      paragraphs: [
        "Test-only fixture paragraph describing the first legal section.",
        "Test-only fixture paragraph describing a second paragraph in the same section.",
      ],
      bullets: [
        "Test-only fixture bullet one.",
        "Test-only fixture bullet two.",
      ],
      links: [PRIVACY_LINK],
    },
    {
      id: "account-and-content",
      heading: "Account and content fixture",
      paragraphs: ["Test-only fixture paragraph about accounts and content."],
      links: [CONTACT_LINK],
    },
    {
      id: "changes-and-notices",
      heading: "Changes and notices fixture",
      paragraphs: ["Test-only fixture paragraph about changes and notices."],
    },
    {
      id: "contact-and-notices",
      heading: "Contact and notices fixture",
      paragraphs: [
        "Test-only fixture paragraph about contact details for the fixture.",
      ],
    },
  ],
  relatedLinks: [PRIVACY_LINK, CONTACT_LINK, COOKIE_LINK],
};

const PRIVACY_DOCUMENT: LegalDocument = {
  kind: "privacy",
  title: "Privacy notice fixture",
  summary: "Test-only fixture summary for the privacy template.",
  version: "2026.11-fixture",
  effectiveDate: "2026-11-15",
  sections: [
    {
      id: "information-we-collect",
      heading: "Information we collect fixture",
      paragraphs: ["Test-only fixture paragraph about information categories."],
      bullets: [
        "Test-only fixture information bullet one.",
        "Test-only fixture information bullet two.",
      ],
      links: [TERMS_LINK],
    },
    {
      id: "how-information-is-used",
      heading: "How information is used fixture",
      paragraphs: [
        "Test-only fixture paragraph about how information is used.",
      ],
    },
    {
      id: "your-choices",
      heading: "Your choices fixture",
      paragraphs: ["Test-only fixture paragraph about privacy choices."],
      links: [COOKIE_LINK],
    },
  ],
  relatedLinks: [TERMS_LINK, COOKIE_LINK, CONTACT_LINK],
};

const CONTENT_DOCUMENT: LegalDocument = {
  kind: "content",
  title: "Content policy fixture",
  summary: "Test-only fixture summary for the content policy template.",
  version: "2026.10-fixture",
  effectiveDate: "2026-10-01",
  sections: [
    {
      id: "content-standards",
      heading: "Content standards fixture",
      paragraphs: ["Test-only fixture paragraph about content standards."],
      bullets: [
        "Test-only fixture standards bullet one.",
        "Test-only fixture standards bullet two.",
      ],
    },
    {
      id: "reporting-content",
      heading: "Reporting content fixture",
      paragraphs: ["Test-only fixture paragraph about reporting content."],
      links: [TERMS_LINK, CONTACT_LINK],
    },
  ],
  relatedLinks: [TERMS_LINK, PRIVACY_LINK],
};

const COOKIE_DOCUMENT: LegalDocument = {
  kind: "cookie",
  title: "Cookie notice fixture",
  summary: "Test-only fixture summary for the cookie notice template.",
  version: "2026.09-fixture",
  effectiveDate: "2026-09-20",
  sections: [
    {
      id: "storage-categories",
      heading: "Storage categories fixture",
      paragraphs: ["Test-only fixture paragraph about storage categories."],
      bullets: [
        "Test-only fixture storage bullet one.",
        "Test-only fixture storage bullet two.",
      ],
    },
    {
      id: "managing-preferences",
      heading: "Managing preferences fixture",
      paragraphs: ["Test-only fixture paragraph about managing preferences."],
      links: [PRIVACY_LINK],
    },
  ],
  relatedLinks: [PRIVACY_LINK, TERMS_LINK],
};

const REFUND_DOCUMENT: LegalDocument = {
  kind: "refund",
  title: "Refund policy fixture",
  summary: "Test-only fixture summary for the refund policy template.",
  version: "2026.08-fixture",
  effectiveDate: "2026-08-05",
  sections: [
    {
      id: "refund-eligibility",
      heading: "Refund eligibility fixture",
      paragraphs: ["Test-only fixture paragraph about refund eligibility."],
      bullets: [
        "Test-only fixture refund bullet one.",
        "Test-only fixture refund bullet two.",
      ],
    },
    {
      id: "requesting-a-refund",
      heading: "Requesting a refund fixture",
      paragraphs: ["Test-only fixture paragraph about requesting a refund."],
      links: [TERMS_LINK, CONTACT_LINK],
    },
  ],
  relatedLinks: [TERMS_LINK, CONTACT_LINK],
};

export const FIXTURE_DOCUMENTS: readonly LegalDocument[] = [
  TERMS_DOCUMENT,
  PRIVACY_DOCUMENT,
  CONTENT_DOCUMENT,
  COOKIE_DOCUMENT,
  REFUND_DOCUMENT,
];

export const FIXTURE_CONTACT: ContactPageInput = {
  headline: "Contact fixture support page",
  summary:
    "Test-only contact template summary for the legal and information fixture.",
  sections: [
    {
      id: "support-options",
      heading: "Support options fixture",
      paragraphs: [
        "Test-only contact fixture paragraph describing the support surface.",
      ],
      bullets: [
        "Test-only contact fixture bullet one.",
        "Test-only contact fixture bullet two.",
      ],
      links: [TERMS_LINK, PRIVACY_LINK],
    },
    {
      id: "response-details",
      heading: "Response details fixture",
      paragraphs: [
        "Test-only contact fixture paragraph about response timing.",
      ],
    },
  ],
};

export const FIXTURE_VERIFIED_IDENTITY: LegalIdentityInput = {
  verified: true,
  legalName: "Fixture Legal Entity LLC",
  postalAddress: "100 Fixture Avenue, Test City, Testland",
};

export const FIXTURE_VERIFIED_TITLE = "Terms of service fixture (verified)";

export function findFixtureDocument(kind: LegalDocumentKind): LegalDocument {
  const document = FIXTURE_DOCUMENTS.find((entry) => entry.kind === kind);
  if (document === undefined) {
    throw new Error(`Missing fixture legal document for kind "${kind}".`);
  }
  return document;
}
