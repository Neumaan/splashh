import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { limits } from "@saas/config/limits";
import { routes } from "@saas/config/routes";
import { site } from "@saas/config/site";
import { AppError, BadRequestError } from "@saas/errors";
import {
  assert,
  constantFrom,
  integer,
  property,
  string,
  stringMatching,
  tuple,
} from "fast-check";
import { describe, expect, it } from "vitest";

import {
  buildContactViewModel,
  buildLegalDocumentViewModel,
  isLegalDocumentKind,
  LEGAL_DOCUMENT_KINDS,
  LEGAL_RELATED_HEADING_ID,
  LEGAL_SUPPORT_HEADING_ID,
  legalSectionAnchorId,
  legalSectionHeadingId,
  resolveVerifiedLegalIdentity,
  validateLegalDocument,
  type ContactPageInput,
  type LegalDocument,
  type LegalDocumentKind,
  type LegalIdentityInput,
  type LegalSection,
} from "../src/lib/legal";
import {
  FOOTER_PRODUCT_ITEMS,
  FOOTER_SUPPORT_ITEMS,
  HEADER_NAV_ITEMS,
} from "../src/lib/navigation";

/**
 * Behaviours under test (T05.14, D219, D220, D224, D225, D226):
 *
 * 1. The legal document vocabulary covers Terms, Privacy, Content, Cookie and
 *    Refund and rejects unsupported or prototype-key values.
 * 2. Legal view models format the effective date in `en-US` UTC (`December 1,
 *    2026`) and expose catalog-owned structural labels, support email and
 *    verified legal identity.
 * 3. Validation rejects blank copy, impossible calendar dates, unsafe section
 *    ids, duplicate ids/hrefs and unsafe link schemes.
 * 4. The verified legal identity resolver returns values only when the
 *    operator verified record is complete, otherwise null.
 * 5. Contact view models validate caller-supplied copy, derive the configured
 *    support mailto link, and default to unverified production identity.
 * 6. The publication gate keeps production legal/contact routes, route keys
 *    and navigation links absent until approved content and identity arrive.
 */

const SAMPLE_SECTION: LegalSection = {
  id: "using-the-service",
  heading: "Using the service",
  paragraphs: [
    "Test-only section paragraph one.",
    "Test-only section paragraph two.",
  ],
  bullets: ["Test-only bullet one.", "Test-only bullet two."],
  links: [{ label: "Privacy notice", href: "/privacy/" }],
};

function buildDocument(overrides: Partial<LegalDocument> = {}): LegalDocument {
  return {
    kind: "terms",
    title: "Terms of service",
    summary: "Test-only summary for the legal template contract.",
    version: "2026-12-01",
    effectiveDate: "2026-12-01",
    sections: [
      SAMPLE_SECTION,
      {
        id: "contact-and-notices",
        heading: "Contact and notices",
        paragraphs: ["Test-only closing section paragraph."],
      },
    ],
    relatedLinks: [
      { label: "Privacy notice", href: "/privacy/" },
      { label: "Contact support", href: "/contact/" },
    ],
    ...overrides,
  };
}

function buildContactInput(
  overrides: Partial<ContactPageInput> = {},
): ContactPageInput {
  return {
    headline: "Get in touch",
    summary: "Test-only contact template summary.",
    sections: [
      {
        id: "support-hours",
        heading: "Support hours",
        paragraphs: ["Test-only contact section paragraph."],
        bullets: ["Test-only contact bullet."],
        links: [{ label: "Terms of service", href: "/terms/" }],
      },
    ],
    ...overrides,
  };
}

const VERIFIED_IDENTITY: LegalIdentityInput = {
  verified: true,
  legalName: "Fixture Legal Entity LLC",
  postalAddress: "100 Fixture Avenue, Test City",
};

describe("legal document vocabulary", () => {
  it("exposes the required legal document kinds in order", () => {
    expect(LEGAL_DOCUMENT_KINDS).toEqual([
      "terms",
      "privacy",
      "content",
      "cookie",
      "refund",
    ]);
  });

  it.each(["terms", "privacy", "content", "cookie", "refund"])(
    "accepts supported legal document kind %s",
    (kind) => {
      expect(isLegalDocumentKind(kind)).toBe(true);
    },
  );

  it.each([
    "contact",
    "blog",
    "pricing",
    "",
    "constructor",
    "__proto__",
    "toString",
  ])("rejects unsupported legal document kind %s", (kind) => {
    expect(isLegalDocumentKind(kind)).toBe(false);
  });
});

describe("legal document view model", () => {
  it("formats the effective date and catalog structural labels", () => {
    const viewModel = buildLegalDocumentViewModel(buildDocument());

    expect(viewModel.kind).toBe("terms");
    expect(viewModel.title).toBe("Terms of service");
    expect(viewModel.summary).toBe(
      "Test-only summary for the legal template contract.",
    );
    expect(viewModel.version).toBe("2026-12-01");
    expect(viewModel.versionLabel).toBe("Version 2026-12-01");
    expect(viewModel.effectiveLabel).toBe("Effective");
    expect(viewModel.effectiveDate).toBe("2026-12-01");
    expect(viewModel.effectiveDateLabel).toBe("December 1, 2026");
    expect(viewModel.tocHeading).toBe("On this page");
    expect(viewModel.tocNavLabel).toBe("Table of contents");
    expect(viewModel.relatedHeading).toBe("Related legal documents");
    expect(viewModel.relatedNavLabel).toBe("Related legal documents");
    expect(viewModel.supportHeading).toBe("Questions about this document");
    expect(viewModel.sections).toHaveLength(2);
    expect(viewModel.relatedLinks).toStrictEqual([
      { label: "Privacy notice", href: "/privacy/" },
      { label: "Contact support", href: "/contact/" },
    ]);
    expect(viewModel.contact).toStrictEqual({
      supportEmail: site.supportEmail,
      supportEmailHref: `mailto:${site.supportEmail}`,
      legalIdentity: null,
    });
  });

  it("formats leap-day dates and alternate document kinds", () => {
    const viewModel = buildLegalDocumentViewModel(
      buildDocument({
        kind: "cookie",
        effectiveDate: "2024-02-29",
        version: "3.0",
      }),
    );

    expect(viewModel.kind).toBe("cookie");
    expect(viewModel.effectiveDateLabel).toBe("February 29, 2024");
    expect(viewModel.versionLabel).toBe("Version 3.0");
  });

  it("omits unverified or incomplete identity and renders a verified identity supplied by a test", () => {
    const unverified = buildLegalDocumentViewModel(buildDocument(), {
      verified: false,
      legalName: "Fixture Legal Entity LLC",
      postalAddress: "100 Fixture Avenue, Test City",
    });
    expect(unverified.contact.legalIdentity).toBeNull();

    const incomplete = buildLegalDocumentViewModel(buildDocument(), {
      verified: true,
      legalName: "   ",
      postalAddress: "100 Fixture Avenue, Test City",
    });
    expect(incomplete.contact.legalIdentity).toBeNull();

    const verified = buildLegalDocumentViewModel(
      buildDocument(),
      VERIFIED_IDENTITY,
    );
    expect(verified.contact.legalIdentity).toStrictEqual({
      legalName: "Fixture Legal Entity LLC",
      postalAddress: "100 Fixture Avenue, Test City",
    });
    expect(verified.contact.supportEmail).toBe(site.supportEmail);
    expect(verified.contact.supportEmailHref).toBe(
      `mailto:${site.supportEmail}`,
    );
  });
});

describe("legal document validation", () => {
  it("accepts a complete multi-section document with bullets, links and related links", () => {
    expect(() => validateLegalDocument(buildDocument())).not.toThrow();
  });

  it("rejects unsupported kinds, empty required copy and empty sections", () => {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- deliberately invalid runtime kind to verify defensive validation
    const invalidKind = "blog" as unknown as LegalDocumentKind;
    expect(() =>
      validateLegalDocument({
        ...buildDocument(),
        kind: invalidKind,
      }),
    ).toThrow(/kind/iu);
    expect(() => validateLegalDocument(buildDocument({ title: "  " }))).toThrow(
      /title/iu,
    );
    expect(() => validateLegalDocument(buildDocument({ summary: "" }))).toThrow(
      /summary/iu,
    );
    expect(() =>
      validateLegalDocument(buildDocument({ version: "   " })),
    ).toThrow(/version/iu);
    expect(() =>
      validateLegalDocument(buildDocument({ sections: [] })),
    ).toThrow(/sections/iu);
  });

  it("rejects impossible or malformed effective dates", () => {
    for (const effectiveDate of [
      "2026-02-30",
      "2025-02-29",
      "2026-13-01",
      "2026-00-10",
      "2026-1-1",
      "not-a-date",
      "",
    ]) {
      expect(
        () => validateLegalDocument(buildDocument({ effectiveDate })),
        effectiveDate,
      ).toThrow(/effectiveDate/iu);
    }
  });

  it("rejects unsafe, malformed and duplicate section ids", () => {
    for (const id of [
      "",
      "1section",
      "Section One",
      "section_one",
      "__proto__",
    ]) {
      const document = buildDocument({
        sections: [{ ...SAMPLE_SECTION, id }],
      });
      expect(() => validateLegalDocument(document), id).toThrow(/id|section/iu);
    }

    const duplicate = buildDocument({
      sections: [
        { ...SAMPLE_SECTION, id: "shared" },
        {
          id: "shared",
          heading: "Second section",
          paragraphs: ["Test-only paragraph."],
        },
      ],
    });
    expect(() => validateLegalDocument(duplicate)).toThrow(/duplicate/iu);
  });

  it("rejects blank section heading, paragraphs, bullets and link labels", () => {
    const blankHeading = buildDocument({
      sections: [{ ...SAMPLE_SECTION, heading: "   " }],
    });
    expect(() => validateLegalDocument(blankHeading)).toThrow(/heading/iu);

    const noParagraphs = buildDocument({
      sections: [{ ...SAMPLE_SECTION, paragraphs: [] }],
    });
    expect(() => validateLegalDocument(noParagraphs)).toThrow(/paragraph/iu);

    const blankParagraph = buildDocument({
      sections: [{ ...SAMPLE_SECTION, paragraphs: ["  "] }],
    });
    expect(() => validateLegalDocument(blankParagraph)).toThrow(/paragraph/iu);

    const blankBullet = buildDocument({
      sections: [{ ...SAMPLE_SECTION, bullets: ["Valid", " "] }],
    });
    expect(() => validateLegalDocument(blankBullet)).toThrow(/bullet/iu);

    const blankLinkLabel = buildDocument({
      sections: [
        {
          ...SAMPLE_SECTION,
          links: [{ label: " ", href: "/privacy/" }],
        },
      ],
    });
    expect(() => validateLegalDocument(blankLinkLabel)).toThrow(/label/iu);
  });

  it("rejects empty link hrefs and unsafe URL schemes in section and related links", () => {
    const blankHref = buildDocument({
      sections: [
        {
          ...SAMPLE_SECTION,
          links: [{ label: "Privacy notice", href: "   " }],
        },
      ],
    });
    expect(() => validateLegalDocument(blankHref)).toThrow(/href/iu);

    for (const href of [
      "javascript:alert(1)",
      " JavaScript:alert(1)",
      "java\tscript:alert(1)",
      "java\nscript:alert(1)",
      "\u0001javascript:alert(1)",
      "\u0000javascript:alert(1)",
      "\u0000\u0007JaVaScRiPt:alert(1)",
      "java\u007fscript:alert(1)",
      "\u001fdata:text/html,example",
      "vbscript:msgbox(1)",
    ]) {
      const sectionDocument = buildDocument({
        sections: [
          {
            ...SAMPLE_SECTION,
            links: [{ label: "Unsafe", href }],
          },
        ],
      });
      expect(() => validateLegalDocument(sectionDocument), href).toThrow(
        /unsafe|scheme/iu,
      );

      const relatedDocument = buildDocument({
        relatedLinks: [{ label: "Unsafe", href }],
      });
      expect(() => validateLegalDocument(relatedDocument), href).toThrow(
        /unsafe|scheme/iu,
      );
    }
  });

  it("rejects blank and duplicate related legal links", () => {
    const blankRelated = buildDocument({
      relatedLinks: [{ label: "Privacy notice", href: "" }],
    });
    expect(() => validateLegalDocument(blankRelated)).toThrow(/href/iu);

    const duplicateRelated = buildDocument({
      relatedLinks: [
        { label: "Privacy notice", href: "/privacy/" },
        { label: "Privacy", href: "/privacy/" },
      ],
    });
    expect(() => validateLegalDocument(duplicateRelated)).toThrow(
      /duplicate/iu,
    );
  });
  it("defaults omitted related links to an empty list and rejects blank related labels", () => {
    const viewModel = buildLegalDocumentViewModel(
      buildDocument({ relatedLinks: undefined }),
    );
    expect(viewModel.relatedLinks).toStrictEqual([]);

    expect(() =>
      validateLegalDocument(
        buildDocument({ relatedLinks: [{ label: " ", href: "/privacy/" }] }),
      ),
    ).toThrow(/label/iu);
  });

  it("validates documents before building a view model", () => {
    expect(() =>
      buildLegalDocumentViewModel(
        buildDocument({ effectiveDate: "2026-02-30" }),
      ),
    ).toThrow(/effectiveDate/iu);
  });

  it("rejects over-length title, summary, version, related links and section fields using config limits", () => {
    const overTitle = "a".repeat(limits.text.pageTitle + 1);
    expect(() =>
      validateLegalDocument(buildDocument({ title: overTitle })),
    ).toThrow(/title/iu);
    const overSummary = "a".repeat(limits.text.bio + 1);
    expect(() =>
      validateLegalDocument(buildDocument({ summary: overSummary })),
    ).toThrow(/summary/iu);
    const overVersion = "a".repeat(limits.text.buttonLabel + 1);
    expect(() =>
      validateLegalDocument(buildDocument({ version: overVersion })),
    ).toThrow(/version/iu);

    const overSectionId = "a".repeat(limits.text.linkTitle + 1);
    expect(() =>
      validateLegalDocument(
        buildDocument({
          sections: [{ ...SAMPLE_SECTION, id: overSectionId }],
        }),
      ),
    ).toThrow(/id/iu);
    const overHeading = "a".repeat(limits.text.linkTitle + 1);
    expect(() =>
      validateLegalDocument(
        buildDocument({
          sections: [{ ...SAMPLE_SECTION, heading: overHeading }],
        }),
      ),
    ).toThrow(/heading/iu);
    const overParagraph = "a".repeat(limits.ops.errorMaxChars + 1);
    expect(() =>
      validateLegalDocument(
        buildDocument({
          sections: [{ ...SAMPLE_SECTION, paragraphs: [overParagraph] }],
        }),
      ),
    ).toThrow(/paragraph/iu);
    const overBullet = "a".repeat(limits.ops.errorMaxChars + 1);
    expect(() =>
      validateLegalDocument(
        buildDocument({
          sections: [{ ...SAMPLE_SECTION, bullets: [overBullet] }],
        }),
      ),
    ).toThrow(/bullet/iu);
    const overLabel = "a".repeat(limits.text.linkTitle + 1);
    expect(() =>
      validateLegalDocument(
        buildDocument({
          sections: [
            {
              ...SAMPLE_SECTION,
              links: [{ label: overLabel, href: "/privacy/" }],
            },
          ],
        }),
      ),
    ).toThrow(/label/iu);
    const overHref = `/${"a".repeat(limits.ops.errorMaxChars)}`;
    expect(() =>
      validateLegalDocument(
        buildDocument({
          sections: [
            {
              ...SAMPLE_SECTION,
              links: [{ label: "Privacy notice", href: overHref }],
            },
          ],
        }),
      ),
    ).toThrow(/href/iu);
    expect(() =>
      validateLegalDocument(
        buildDocument({
          relatedLinks: [{ label: overLabel, href: "/privacy/" }],
        }),
      ),
    ).toThrow(/label/iu);
    expect(() =>
      validateLegalDocument(
        buildDocument({
          relatedLinks: [{ label: "Privacy notice", href: overHref }],
        }),
      ),
    ).toThrow(/href/iu);
  });

  it("throws shared BadRequestError and AppError subclasses for validation failures", () => {
    let caught: unknown;
    try {
      validateLegalDocument(buildDocument({ title: "  " }));
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(BadRequestError);
    expect(caught).toBeInstanceOf(AppError);
    expect(caught).toMatchObject({ code: "VALIDATION_FAILED" });

    let unsafeCaught: unknown;
    try {
      validateLegalDocument(
        buildDocument({
          relatedLinks: [
            { label: "Unsafe", href: "\u0001javascript:alert(1)" },
          ],
        }),
      );
    } catch (error) {
      unsafeCaught = error;
    }
    expect(unsafeCaught).toBeInstanceOf(BadRequestError);
    expect(unsafeCaught).toBeInstanceOf(AppError);
  });
});

describe("collision-safe generated ids", () => {
  it("prefixes section anchors and headings so caller ids cannot collide with layout or fixed ids", () => {
    expect(legalSectionAnchorId("main-content")).toBe(
      "legal-section-main-content",
    );
    expect(legalSectionHeadingId("main-content")).toBe(
      "legal-heading-main-content",
    );
    expect(legalSectionAnchorId("support-contact-heading")).toBe(
      "legal-section-support-contact-heading",
    );
    expect(legalSectionHeadingId("support-contact-heading")).toBe(
      "legal-heading-support-contact-heading",
    );

    const generated = new Set([
      legalSectionAnchorId("main-content"),
      legalSectionHeadingId("main-content"),
      legalSectionAnchorId("support-contact-heading"),
      legalSectionHeadingId("support-contact-heading"),
      LEGAL_RELATED_HEADING_ID,
      LEGAL_SUPPORT_HEADING_ID,
      "main-content",
      "support-contact-heading",
    ]);
    expect(generated.size).toBe(8);
  });
});

describe("verified legal identity resolver", () => {
  it("returns null for unverified, missing or blank identity fields", () => {
    expect(
      resolveVerifiedLegalIdentity({
        verified: false,
        legalName: "Fixture Legal Entity LLC",
        postalAddress: "100 Fixture Avenue, Test City",
      }),
    ).toBeNull();
    expect(
      resolveVerifiedLegalIdentity({
        verified: true,
        legalName: null,
        postalAddress: "100 Fixture Avenue, Test City",
      }),
    ).toBeNull();
    expect(
      resolveVerifiedLegalIdentity({
        verified: true,
        legalName: "Fixture Legal Entity LLC",
        postalAddress: null,
      }),
    ).toBeNull();
    expect(
      resolveVerifiedLegalIdentity({
        verified: true,
        legalName: "  ",
        postalAddress: "100 Fixture Avenue, Test City",
      }),
    ).toBeNull();
    expect(
      resolveVerifiedLegalIdentity({
        verified: true,
        legalName: "Fixture Legal Entity LLC",
        postalAddress: "   ",
      }),
    ).toBeNull();
  });

  it("returns trimmed verified identity values", () => {
    expect(
      resolveVerifiedLegalIdentity({
        verified: true,
        legalName: "  Fixture Legal Entity LLC  ",
        postalAddress: "  100 Fixture Avenue, Test City ",
      }),
    ).toStrictEqual({
      legalName: "Fixture Legal Entity LLC",
      postalAddress: "100 Fixture Avenue, Test City",
    });
  });

  it("keeps the production config unverified", () => {
    expect(resolveVerifiedLegalIdentity(site.legalIdentity)).toBeNull();
    expect(site.legalIdentity.verified).toBe(false);
    expect(site.legalIdentity.legalName).toBeNull();
    expect(site.legalIdentity.postalAddress).toBeNull();
  });
});

describe("contact view model", () => {
  it("derives the configured support mailto link and omits unverified identity", () => {
    const viewModel = buildContactViewModel(buildContactInput());

    expect(viewModel.headline).toBe("Get in touch");
    expect(viewModel.summary).toBe("Test-only contact template summary.");
    expect(viewModel.supportHeading).toBe("Contact support");
    expect(viewModel.supportEmail).toBe(site.supportEmail);
    expect(viewModel.supportEmailHref).toBe(`mailto:${site.supportEmail}`);
    expect(viewModel.legalIdentity).toBeNull();
    expect(viewModel.sections).toHaveLength(1);
  });

  it("renders a verified identity supplied directly by a test", () => {
    const viewModel = buildContactViewModel(
      buildContactInput(),
      VERIFIED_IDENTITY,
    );

    expect(viewModel.legalIdentity).toStrictEqual({
      legalName: "Fixture Legal Entity LLC",
      postalAddress: "100 Fixture Avenue, Test City",
    });
  });

  it("rejects over-length contact headline and summary using config limits", () => {
    expect(() =>
      buildContactViewModel(
        buildContactInput({
          headline: "a".repeat(limits.text.pageTitle + 1),
        }),
      ),
    ).toThrow(/headline/iu);
    expect(() =>
      buildContactViewModel(
        buildContactInput({
          summary: "a".repeat(limits.text.bio + 1),
        }),
      ),
    ).toThrow(/summary/iu);
  });

  it("rejects blank contact copy, empty sections, duplicate ids and blank section fields", () => {
    expect(() =>
      buildContactViewModel(buildContactInput({ headline: "  " })),
    ).toThrow(/headline/iu);
    expect(() =>
      buildContactViewModel(buildContactInput({ summary: "" })),
    ).toThrow(/summary/iu);
    expect(() =>
      buildContactViewModel(buildContactInput({ sections: [] })),
    ).toThrow(/section/iu);

    const duplicate = buildContactInput({
      sections: [
        {
          id: "shared",
          heading: "First",
          paragraphs: ["First paragraph."],
        },
        {
          id: "shared",
          heading: "Second",
          paragraphs: ["Second paragraph."],
        },
      ],
    });
    expect(() => buildContactViewModel(duplicate)).toThrow(/duplicate/iu);

    const blankHeading = buildContactInput({
      sections: [{ id: "support", heading: " ", paragraphs: ["Body."] }],
    });
    expect(() => buildContactViewModel(blankHeading)).toThrow(/heading/iu);

    const blankLink = buildContactInput({
      sections: [
        {
          id: "support",
          heading: "Support",
          paragraphs: ["Body."],
          links: [{ label: "Terms", href: "javascript:alert(1)" }],
        },
      ],
    });
    expect(() => buildContactViewModel(blankLink)).toThrow(/unsafe|scheme/iu);
  });
});

describe("legal model invariants (fast-check)", () => {
  it("rejects every blank title, summary or version", () => {
    assert(
      property(stringMatching(/^\s*$/u), (blank) => {
        expect(() =>
          validateLegalDocument(buildDocument({ title: blank })),
        ).toThrow(/title/iu);
        expect(() =>
          validateLegalDocument(buildDocument({ summary: blank })),
        ).toThrow(/summary/iu);
        expect(() =>
          validateLegalDocument(buildDocument({ version: blank })),
        ).toThrow(/version/iu);
      }),
    );
  });

  it("rejects every blank section heading, paragraph, bullet or link label", () => {
    assert(
      property(stringMatching(/^\s*$/u), (blank) => {
        expect(() =>
          validateLegalDocument(
            buildDocument({
              sections: [{ ...SAMPLE_SECTION, heading: blank }],
            }),
          ),
        ).toThrow(/heading/iu);
        expect(() =>
          validateLegalDocument(
            buildDocument({
              sections: [{ ...SAMPLE_SECTION, paragraphs: [blank] }],
            }),
          ),
        ).toThrow(/paragraph/iu);
        expect(() =>
          validateLegalDocument(
            buildDocument({
              sections: [{ ...SAMPLE_SECTION, bullets: [blank] }],
            }),
          ),
        ).toThrow(/bullet/iu);
        expect(() =>
          validateLegalDocument(
            buildDocument({
              sections: [
                {
                  ...SAMPLE_SECTION,
                  links: [{ label: blank, href: "/privacy/" }],
                },
              ],
            }),
          ),
        ).toThrow(/label/iu);
      }),
    );
  });

  it("rejects every unsafe URL scheme with arbitrary trailing content", () => {
    assert(
      property(
        tuple(
          constantFrom("javascript:", "JavaScript:", "data:", "vbscript:"),
          string({ minLength: 1, maxLength: 32 }),
        ),
        ([scheme, payload]) => {
          expect(() =>
            validateLegalDocument(
              buildDocument({
                relatedLinks: [
                  { label: "Unsafe", href: `${scheme}${payload}` },
                ],
              }),
            ),
          ).toThrow(/unsafe|scheme/iu);
        },
      ),
    );
  });

  it("accepts every valid calendar day in a non-leap and leap month", () => {
    assert(
      property(
        integer({ min: 2024, max: 2026 }),
        constantFrom(1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12),
        constantFrom(1, 15, 28),
        (year, month, day) => {
          const effectiveDate = `${String(year)}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
          expect(() =>
            validateLegalDocument(buildDocument({ effectiveDate })),
          ).not.toThrow();
        },
      ),
    );
  });
});

describe("T05.14 publication gate", () => {
  it("keeps production legal and contact routes, route keys and navigation links absent", () => {
    const productionPaths = [
      "terms.astro",
      "terms",
      "privacy.astro",
      "privacy",
      "content.astro",
      "content",
      "cookie.astro",
      "cookie",
      "refund.astro",
      "refund",
      "contact.astro",
      "contact",
    ];

    for (const path of productionPaths) {
      expect(
        existsSync(
          fileURLToPath(new URL(`../src/pages/${path}`, import.meta.url)),
        ),
        path,
      ).toBe(false);
    }

    expect(Object.keys(routes.marketing)).toEqual([
      "home",
      "profilePattern",
      "profile",
      "report",
    ]);
    const navItems = [
      ...HEADER_NAV_ITEMS,
      ...FOOTER_PRODUCT_ITEMS,
      ...FOOTER_SUPPORT_ITEMS,
    ];
    expect(
      navItems.some((item) =>
        /\b(terms|privacy|content|cookie|refund|contact)\b/u.test(item.href),
      ),
    ).toBe(false);
    expect(
      FOOTER_SUPPORT_ITEMS.some(
        (item) => item.href === `mailto:${site.supportEmail}`,
      ),
    ).toBe(true);
  });
});
