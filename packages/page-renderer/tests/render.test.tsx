// @vitest-environment node
import type {
  BlockPublish,
  LinkIcon,
  PageDocumentV1Publish,
} from "@saas/api-contract";
import { linkIconKeys } from "@saas/config/link-visuals";
import { curatedLinkIcons } from "@saas/ui/icons";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PageRenderer, type RenderablePageDocument } from "../index";
import {
  AVATAR_ASSET,
  MEDIA_PRESENTATION,
  PUBLISHED_DOCUMENT,
  RENDERER_LABELS,
  RENDER_NOW,
  SAFE_DRAFT_DOCUMENT,
  THUMBNAIL_ASSET,
} from "./fixtures.ts";

/**
 * Behaviours under test — markup rendering (D230, D234, D236, T06.04):
 *
 * - The profile display name is the `h1` and a Header block is an `h2`;
 *   a draft without a display name renders no `h1`.
 * - Each of the eight M1 block types renders its distinctive markup inside
 *   the single `<ol>`.
 * - Inert links render anchors without `href`; enabled links render real
 *   anchors.
 * - Video and music render a local poster stand-in and a persistent
 *   provider link, never an iframe.
 * - Equal data, time and viewport produce equal markup; the width only
 *   changes the width class on the page wrapper.
 */

function renderMarkup(
  document: RenderablePageDocument,
  overrides: Partial<Parameters<typeof PageRenderer>[0]> = {},
): string {
  return renderToStaticMarkup(
    <PageRenderer
      document={document}
      now={RENDER_NOW}
      labels={RENDERER_LABELS}
      {...overrides}
    />,
  );
}

describe("PageRenderer — structure", () => {
  it("renders the profile h1 and the blocks in one ordered list", () => {
    const markup = renderMarkup(PUBLISHED_DOCUMENT, {
      media: MEDIA_PRESENTATION,
    });
    expect(markup).toContain('<h1 class="spr-profile-name">Asha Brown</h1>');
    expect(markup).toContain('<p class="spr-profile-bio">Sound designer.</p>');
    expect(markup).toContain('<ol class="spr-blocks">');
    expect(markup).toContain(
      '<li class="spr-block spr-block-link spr-align-center"',
    );
    expect(markup).toContain(
      '<li class="spr-block spr-block-header spr-align-left"',
    );
    expect(markup).toContain(
      '<li class="spr-block spr-block-image spr-align-right"',
    );
  });

  it("renders each of the eight block types (D229)", () => {
    const markup = renderMarkup(PUBLISHED_DOCUMENT, {
      media: MEDIA_PRESENTATION,
    });
    expect(markup).toContain('<a class="spr-link"');
    expect(markup).toContain('<h2 class="spr-header">Selected work</h2>');
    expect(markup).toContain('<p class="spr-paragraph">');
    expect(markup).toContain('class="spr-divider"');
    expect(markup).toContain('<img class="spr-image-img');
    expect(markup).toContain('<figcaption class="spr-image-caption">');
    expect(markup).toContain('<ul class="spr-socials">');
    expect(markup).toContain('class="spr-embed spr-embed-video"');
    expect(markup).toContain('class="spr-embed spr-embed-music"');
  });

  it("renders structured text runs, inline links and nested lists", () => {
    const markup = renderMarkup(PUBLISHED_DOCUMENT, { links: "enabled" });
    expect(markup).toContain("<strong");
    expect(markup).toContain('<em class="spr-run"> across seasons.</em>');
    expect(markup).toContain("field notes");
    expect(markup).toContain(
      '<ol class="spr-list spr-list-level-1 spr-list-ordered"',
    );
    expect(markup).toContain(
      '<ul class="spr-list spr-list-level-2 spr-list-unordered"',
    );
    expect(markup).toContain(
      '<ol class="spr-list spr-list-level-3 spr-list-ordered"',
    );
  });

  it("renders a draft with validated content only", () => {
    const markup = renderMarkup(SAFE_DRAFT_DOCUMENT);
    expect(markup).toContain('<h1 class="spr-profile-name">Asha Brown</h1>');
    expect(markup).toContain("Validated draft text.");
    expect(markup).not.toContain("Latest album");
    const documentWithoutName = {
      ...SAFE_DRAFT_DOCUMENT,
      profile: undefined,
    };
    expect(renderMarkup(documentWithoutName)).not.toContain("<h1");
  });
});

describe("PageRenderer — link modes (D230)", () => {
  it("renders anchors without href when links are inert", () => {
    const markup = renderMarkup(PUBLISHED_DOCUMENT, {
      media: MEDIA_PRESENTATION,
    });
    expect(markup).not.toContain("href=");
    expect(markup).toContain('<a class="spr-link"');
    expect(markup).toContain("Latest album");
  });

  it("renders real anchors when links are enabled", () => {
    const markup = renderMarkup(PUBLISHED_DOCUMENT, {
      links: "enabled",
      media: MEDIA_PRESENTATION,
    });
    expect(markup).toContain('href="https://asha.example/album"');
    expect(markup).toContain('href="https://asha.example/field-notes"');
    expect(markup).toContain('href="https://asha.example/lapel"');
    expect(markup).toContain('href="https://instagram.com/asha"');
    expect(markup).toContain('href="mailto:hello@asha.example"');
    expect(markup).toContain('href="tel:+12345678901"');
    expect(markup).toContain(
      'href="https://www.youtube.com/watch?v=01980200abc"',
    );
    expect(markup).toContain(
      'href="https://open.spotify.com/track/0198020012345678901234"',
    );
  });
});

describe("PageRenderer — provider embeds (D20, D236)", () => {
  it("renders accessible placeholders with canonical provider links and no iframes", () => {
    const markup = renderMarkup(PUBLISHED_DOCUMENT, {
      media: MEDIA_PRESENTATION,
    });
    expect(markup).toContain(
      '<div class="spr-embed spr-embed-video" role="group" aria-label="YouTube video" data-provider="youtube">',
    );
    expect(markup).toContain(
      '<p class="spr-embed-placeholder">YouTube video</p>',
    );
    expect(markup).toContain(
      '<div class="spr-embed spr-embed-music" role="group" aria-label="Spotify track" data-provider="spotify">',
    );
    expect(markup).toContain(
      '<p class="spr-embed-placeholder">Spotify track</p>',
    );
    expect(markup).toContain("https://www.youtube.com/watch?v=01980200abc");
    expect(markup).toContain(
      "https://open.spotify.com/track/0198020012345678901234",
    );
    expect(markup).not.toContain("<iframe");
    expect(markup).not.toContain("youtube.com/embed");
    expect(markup).not.toContain("open.spotify.com/embed");
  });

  it("strips tracking and playlist context from the persistent provider link", () => {
    const document: PageDocumentV1Publish = {
      schemaVersion: 1,
      profile: { displayName: "Asha Brown" },
      blocks: [
        {
          id: "01980200-0000-7000-8000-000000000021",
          placement: {},
          visibility: { hidden: false, pinned: false },
          type: "video",
          data: {
            url: "https://www.youtube.com/watch?v=01980200abc&list=PL123&si=tracking",
          },
        },
        {
          id: "01980200-0000-7000-8000-000000000022",
          placement: {},
          visibility: { hidden: false, pinned: false },
          type: "music",
          data: {
            url: "https://music.apple.com/us/album/some-album/1440857781?i=1440857782&uo=4",
          },
        },
      ],
    };
    const markup = renderMarkup(document, { links: "enabled" });
    expect(markup).toContain(
      'href="https://www.youtube.com/watch?v=01980200abc"',
    );
    expect(markup).toContain(
      'href="https://music.apple.com/us/album/some-album/1440857781?i=1440857782"',
    );
    expect(markup).not.toContain("list=PL123");
    expect(markup).not.toContain("si=tracking");
    expect(markup).not.toContain("uo=4");
    expect(markup).toContain("Apple Music track");
    expect(markup).not.toContain("<iframe");
  });

  it("keeps the provider link inert in preview mode", () => {
    const markup = renderMarkup(PUBLISHED_DOCUMENT);
    expect(markup).toContain('<a class="spr-embed-link">');
    expect(markup).not.toContain("href=");
    expect(markup).not.toContain('target="_blank"');
    expect(markup).not.toContain("rel=");
  });
});

describe("PageRenderer — media presentation (D238)", () => {
  it("uses the host media seam for image sources", () => {
    const markup = renderMarkup(PUBLISHED_DOCUMENT, {
      media: MEDIA_PRESENTATION,
    });
    expect(markup).toContain('src="https://media.example/lapel-960.webp"');
    expect(markup).toContain(
      'srcSet="https://media.example/lapel-320.webp 320w',
    );
    expect(markup).toContain('sizes="(max-width: 480px) 320px, 960px"');
    expect(markup).toContain('width="960"');
    expect(markup).toContain('height="640"');
    expect(markup).toContain(
      'alt="A lapel microphone clipped to a canvas jacket"',
    );
  });

  it("renders the local fallback without a media seam", () => {
    const markup = renderMarkup(PUBLISHED_DOCUMENT);
    expect(markup).toContain('class="spr-image-fallback');
    expect(markup).toContain('role="img"');
    expect(markup).toContain(
      'aria-label="A lapel microphone clipped to a canvas jacket"',
    );
    expect(markup).not.toContain("media.example");
  });
});

function imageDocument(destination?: string): PageDocumentV1Publish {
  return {
    schemaVersion: 1,
    profile: { displayName: "Asha Brown" },
    blocks: [
      {
        id: "01980200-0000-7000-8000-0000000000a5",
        placement: {},
        visibility: { hidden: false, pinned: false },
        type: "image",
        data: {
          assetId: "01980200-0000-7000-8000-0000000000ff",
          alt: "A lapel microphone clipped to a canvas jacket",
          ...(destination === undefined ? {} : { destination }),
        },
      },
    ],
  };
}

describe("PageRenderer — link block (D235, T06.05)", () => {
  interface LinkOverrides {
    readonly icon?: LinkIcon;
    readonly thumbnailAssetId?: string;
    readonly destination?: string;
    readonly highlight?: boolean;
    readonly openInNewTab?: boolean;
  }

  function linkDocument(overrides: LinkOverrides = {}): PageDocumentV1Publish {
    return {
      schemaVersion: 1,
      profile: { displayName: "Asha Brown" },
      blocks: [
        {
          id: "01980200-0000-7000-8000-000000000010",
          placement: { alignment: "center" },
          visibility: { hidden: false, pinned: false },
          type: "link",
          data: {
            title: "Newsletter",
            destination:
              overrides.destination ?? "https://asha.example/newsletter",
            ...(overrides.icon === undefined ? {} : { icon: overrides.icon }),
            ...(overrides.thumbnailAssetId === undefined
              ? {}
              : { thumbnailAssetId: overrides.thumbnailAssetId }),
            highlight: overrides.highlight ?? false,
            openInNewTab: overrides.openInNewTab ?? false,
          },
        },
      ],
    };
  }

  it("maps every curated icon key to a defined Phosphor icon", () => {
    expect(Object.keys(curatedLinkIcons).toSorted()).toEqual(
      [...linkIconKeys].toSorted(),
    );
    for (const key of linkIconKeys) {
      expect(curatedLinkIcons[key]).toBeDefined();
    }
  });

  it("renders a decorative icon visual beside visible link text", () => {
    const markup = renderMarkup(
      linkDocument({ icon: "envelope", destination: "mailto:hi@asha.example" }),
      { links: "enabled" },
    );
    expect(markup).toContain("spr-link-has-visual");
    expect(markup).toContain(
      '<span class="spr-link-visual" aria-hidden="true"><svg',
    );
    expect(markup).toContain('<span class="spr-link-title">Newsletter</span>');
    expect(markup).not.toContain("spr-link-thumb");
    expect(markup).toContain('href="mailto:hi@asha.example"');
  });

  it("renders a ready thumbnail through the media seam and a local fallback without it", () => {
    const document = linkDocument({ thumbnailAssetId: THUMBNAIL_ASSET });
    const withMedia = renderMarkup(document, {
      media: MEDIA_PRESENTATION,
      links: "enabled",
    });
    expect(withMedia).toContain(
      '<span class="spr-link-visual" aria-hidden="true">',
    );
    expect(withMedia).toContain('<img class="spr-link-thumb"');
    expect(withMedia).toContain('src="https://media.example/thumb-96.webp"');
    expect(withMedia).toContain('alt=""');
    expect(withMedia).not.toContain("spr-link-thumb-fallback");
    expect(withMedia).not.toContain("<svg");

    const withoutMedia = renderMarkup(document);
    expect(withoutMedia).toContain(
      '<span class="spr-link-visual spr-link-thumb-fallback" aria-hidden="true"></span>',
    );
    expect(withoutMedia).not.toContain("media.example");
  });

  it("applies the highlight modifier and keeps new-tab off by default", () => {
    const plain = renderMarkup(linkDocument(), { links: "enabled" });
    expect(plain).toContain('<a class="spr-link"');
    expect(plain).not.toContain("spr-link-highlight");
    expect(plain).not.toContain('target="_blank"');
    expect(plain).not.toContain("Opens in a new tab");

    const highlighted = renderMarkup(linkDocument({ highlight: true }), {
      links: "enabled",
    });
    expect(highlighted).toContain("spr-link spr-link-highlight");
  });

  it("opens a web link in a new tab with rel and an accessible indication", () => {
    const markup = renderMarkup(linkDocument({ openInNewTab: true }), {
      links: "enabled",
    });
    expect(markup).toContain('href="https://asha.example/newsletter"');
    expect(markup).toContain('target="_blank"');
    expect(markup).toContain('rel="noopener noreferrer"');
    expect(markup).toContain('class="spr-link-new-tab"');
    expect(markup).toContain(
      '<span class="spr-visually-hidden">Opens in a new tab</span>',
    );
  });

  it("keeps inert preview visuals while disabling navigation and target", () => {
    const markup = renderMarkup(
      linkDocument({
        icon: "calendar",
        highlight: true,
        openInNewTab: true,
      }),
      { media: MEDIA_PRESENTATION },
    );
    expect(markup).toContain("spr-link spr-link-highlight spr-link-has-visual");
    expect(markup).toContain("spr-link-visual");
    expect(markup).toContain("Newsletter");
    expect(markup).toContain('<span class="spr-link-new-tab">');
    expect(markup).not.toContain("href=");
    expect(markup).not.toContain('target="_blank"');
    expect(markup).not.toContain("rel=");
  });

  it("links an image block only when a destination is present", () => {
    const unlinked = renderMarkup(imageDocument(), {
      media: MEDIA_PRESENTATION,
      links: "enabled",
    });
    expect(unlinked).not.toContain("spr-image-link");

    const linked = imageDocument("mailto:hello@asha.example");
    const enabled = renderMarkup(linked, {
      media: MEDIA_PRESENTATION,
      links: "enabled",
    });
    expect(enabled).toContain('<a class="spr-image-link"');
    expect(enabled).toContain('href="mailto:hello@asha.example"');

    const inert = renderMarkup(linked, { media: MEDIA_PRESENTATION });
    expect(inert).toContain('<a class="spr-image-link"');
    expect(inert).not.toContain("href=");
  });
});

function documentWith(block: BlockPublish): RenderablePageDocument {
  return { ...PUBLISHED_DOCUMENT, blocks: [block] };
}

describe("PageRenderer — content blocks (D234, D235, D238)", () => {
  const baseEnvelope = {
    id: "01980200-0000-7000-8000-0000000000aa",
    placement: { alignment: "center" as const },
    visibility: { hidden: false, pinned: false },
  };

  it("renders Header as an h2 that inherits the block alignment", () => {
    const markup = renderMarkup(
      documentWith({
        ...baseEnvelope,
        placement: { alignment: "right" },
        type: "header",
        data: { text: "Section" },
      }),
    );
    expect(markup).toContain(
      '<li class="spr-block spr-block-header spr-align-right"',
    );
    expect(markup).toContain('<h2 class="spr-header">Section</h2>');
  });

  it("renders Divider as a base horizontal rule", () => {
    const markup = renderMarkup(
      documentWith({
        ...baseEnvelope,
        type: "divider",
        data: {},
      }),
    );
    expect(markup).toContain('<hr class="spr-divider"/>');
  });

  it("renders decorative images with empty alt and no fallback announcement", () => {
    const markup = renderMarkup(
      documentWith({
        ...baseEnvelope,
        type: "image",
        data: {
          assetId: "01980200-0000-7000-8000-0000000000ff",
          role: "decorative",
          alt: "",
        },
      }),
      { media: MEDIA_PRESENTATION },
    );
    expect(markup).toContain('alt=""');
    expect(markup).not.toContain("A lapel microphone");

    const fallbackMarkup = renderMarkup(
      documentWith({
        ...baseEnvelope,
        type: "image",
        data: {
          assetId: "01980200-0000-7000-8000-0000000000ff",
          role: "decorative",
          alt: "",
        },
      }),
    );
    expect(fallbackMarkup).toContain('class="spr-image-fallback"');
    expect(fallbackMarkup).toContain('aria-hidden="true"');
    expect(fallbackMarkup).not.toContain('role="img"');
  });

  it("applies the placement crop ratio and focal point to the image", () => {
    const markup = renderMarkup(
      documentWith({
        ...baseEnvelope,
        type: "image",
        data: {
          assetId: "01980200-0000-7000-8000-0000000000ff",
          role: "meaningful",
          alt: "A lapel microphone",
          crop: { ratio: "16:9", focalPoint: { x: 0.25, y: 0.75 } },
        },
      }),
      { media: MEDIA_PRESENTATION },
    );
    expect(markup).toContain("spr-image-crop-landscape");
    expect(markup).toContain("object-position:25% 75%");
  });

  it("wraps a linked image in an inert or enabled anchor", () => {
    const linked = documentWith({
      ...baseEnvelope,
      type: "image",
      data: {
        assetId: "01980200-0000-7000-8000-0000000000ff",
        role: "meaningful",
        alt: "A lapel microphone",
        destination: "https://asha.example/lapel",
      },
    });
    expect(renderMarkup(linked, { media: MEDIA_PRESENTATION })).not.toContain(
      "href=",
    );
    expect(
      renderMarkup(linked, { media: MEDIA_PRESENTATION, links: "enabled" }),
    ).toContain('href="https://asha.example/lapel"');
  });

  it("renders social icons with icons, accessible names and independent order", () => {
    const markup = renderMarkup(PUBLISHED_DOCUMENT, {
      media: MEDIA_PRESENTATION,
      links: "enabled",
    });
    expect(markup).toContain('aria-label="Instagram"');
    expect(markup).toContain("spr-social-label");
    expect(markup).toContain("Instagram");
    expect(markup).toContain("Phone");
    expect(markup).toContain('href="tel:+12345678901"');
    expect(markup).toContain('href="https://github.com/asha"');
    expect(markup).toContain("<svg");
    expect(markup.indexOf("Instagram")).toBeLessThan(markup.indexOf("Phone"));
  });
});

function profileDocument(
  profile: PageDocumentV1Publish["profile"],
): PageDocumentV1Publish {
  return { schemaVersion: 1, profile, blocks: [] };
}

describe("PageRenderer — public page profile (D234, D235, D238, T06.13)", () => {
  it("renders an avatar through the media seam with no redundant alternative text", () => {
    const markup = renderMarkup(
      profileDocument({
        displayName: "Asha Brown",
        avatarAssetId: AVATAR_ASSET,
      }),
      { media: MEDIA_PRESENTATION },
    );
    expect(markup).toContain('<img class="spr-profile-avatar-img"');
    expect(markup).toContain('src="https://media.example/avatar-384.webp"');
    expect(markup).toContain('alt=""');
    expect(markup).toContain('aria-hidden="true"');
    expect(markup).not.toContain("spr-profile-initials");
    expect(markup).not.toContain('alt="Asha Brown"');
  });

  it("shows initials when the avatar is absent or cannot be resolved", () => {
    const withoutAvatar = renderMarkup(
      profileDocument({ displayName: "Asha Brown" }),
      { media: MEDIA_PRESENTATION },
    );
    expect(withoutAvatar).toContain(
      '<span class="spr-profile-avatar spr-profile-initials" aria-hidden="true">AB</span>',
    );
    expect(withoutAvatar).not.toContain("spr-profile-avatar-img");

    const unresolved = renderMarkup(
      profileDocument({
        displayName: "Asha Brown",
        avatarAssetId: "01980200-0000-7000-8000-0000000000ff",
      }),
    );
    expect(unresolved).toContain("spr-profile-initials");
    expect(unresolved).not.toContain("<img");
  });

  it("derives one and two initials grapheme-safely and omits them without a name", () => {
    const single = renderMarkup(profileDocument({ displayName: "Asha" }));
    expect(single).toContain(
      '<span class="spr-profile-avatar spr-profile-initials" aria-hidden="true">A</span>',
    );

    const grapheme = renderMarkup(
      profileDocument({ displayName: "👨‍👩‍👧‍👦 Family" }),
    );
    expect(grapheme).toContain(
      '<span class="spr-profile-avatar spr-profile-initials" aria-hidden="true">👨‍👩‍👧‍👦F</span>',
    );

    const nameless = renderMarkup({
      schemaVersion: 1,
      profile: { bio: "Sound designer." },
      blocks: [],
    });
    expect(nameless).not.toContain("spr-profile-initials");
    expect(nameless).not.toContain("<h1");
  });

  it("renders the bio as escaped plain text, never markup", () => {
    const bio =
      'I write <b>plain</b> text & "quotes" <script>alert(1)</script>';
    const markup = renderMarkup(profileDocument({ displayName: "Asha", bio }));
    expect(markup).toContain('<p class="spr-profile-bio">');
    expect(markup).toContain(
      "I write &lt;b&gt;plain&lt;/b&gt; text &amp; &quot;quotes&quot; &lt;script&gt;alert(1)&lt;/script&gt;",
    );
    expect(markup).not.toContain("<b>plain</b>");
    expect(markup).not.toContain("<script");
  });

  it("renders independent ordered profile links inert or enabled with labels and icons", () => {
    const profileDocumentWithLinks = profileDocument({
      displayName: "Asha Brown",
      links: [
        { network: "github", url: "https://github.com/asha" },
        { network: "email", url: "mailto:hello@asha.example" },
        { network: "phone", url: "tel:+12345678901" },
      ],
    });
    const enabled = renderMarkup(profileDocumentWithLinks, {
      links: "enabled",
    });
    expect(enabled).toContain('<ul class="spr-profile-links">');
    expect(enabled).toContain('href="https://github.com/asha"');
    expect(enabled).toContain('href="mailto:hello@asha.example"');
    expect(enabled).toContain('href="tel:+12345678901"');
    expect(enabled).toContain('aria-label="GitHub"');
    expect(enabled).toContain('aria-label="Email"');
    expect(enabled).toContain('aria-label="Phone"');
    expect(enabled).toContain(
      '<span class="spr-profile-link-label">GitHub</span>',
    );
    expect(enabled).toContain("<svg");
    expect(enabled.indexOf("GitHub")).toBeLessThan(enabled.indexOf("Email"));
    expect(enabled.indexOf("Email")).toBeLessThan(enabled.indexOf("Phone"));

    const inert = renderMarkup(profileDocumentWithLinks);
    expect(inert).toContain('<ul class="spr-profile-links">');
    expect(inert).not.toContain("href=");
  });

  it("omits unfinished profile links from draft renders", () => {
    const markup = renderMarkup(
      {
        schemaVersion: 1,
        profile: {
          displayName: "Asha",
          links: [
            { network: "github" },
            { url: "https://github.com/asha" },
            { network: "website", url: "https://asha.example" },
          ],
        },
        blocks: [],
      },
      { links: "enabled" },
    );
    expect(markup).toContain('<ul class="spr-profile-links">');
    expect(markup).toContain("https://asha.example");
    expect(markup).not.toContain("https://github.com/asha");
    expect(markup.match(/spr-profile-link-item/gu)).toHaveLength(1);
  });

  it("renders a profile-only page with zero blocks", () => {
    const markup = renderMarkup(
      profileDocument({
        displayName: "Asha Brown",
        avatarAssetId: AVATAR_ASSET,
        links: [{ network: "website", url: "https://asha.example" }],
      }),
      { media: MEDIA_PRESENTATION, links: "enabled" },
    );
    expect(markup).toContain('<h1 class="spr-profile-name">Asha Brown</h1>');
    expect(markup).toContain('<ol class="spr-blocks"></ol>');
    expect(markup).toContain('href="https://asha.example"');
  });

  it("renders a preview selection control only when the host opts in", () => {
    const page = profileDocument({
      displayName: "Asha Brown",
      links: [{ network: "website", url: "https://asha.example" }],
    });
    const plain = renderMarkup(page);
    expect(plain).not.toContain("spr-profile-select");

    const selectable = renderMarkup(page, {
      profileSelection: { label: "Select public profile", onSelect: () => {} },
    });
    expect(selectable).toContain('<button type="button"');
    expect(selectable).toContain('class="spr-profile-select"');
    expect(selectable).toContain('aria-label="Select public profile"');
  });
});

describe("PageRenderer — viewport and determinism (D230)", () => {
  it("produces equal markup for equal data, time and viewport", () => {
    const first = renderMarkup(PUBLISHED_DOCUMENT, {
      media: MEDIA_PRESENTATION,
    });
    const second = renderMarkup(PUBLISHED_DOCUMENT, {
      media: MEDIA_PRESENTATION,
    });
    expect(first).toBe(second);
  });

  it("changes only the width class between phone and desktop", () => {
    const phone = renderMarkup(PUBLISHED_DOCUMENT, {
      width: "phone",
      media: MEDIA_PRESENTATION,
    });
    const desktop = renderMarkup(PUBLISHED_DOCUMENT, {
      width: "desktop",
      media: MEDIA_PRESENTATION,
    });
    expect(phone).toContain("spr-width-phone");
    expect(desktop).toContain("spr-width-desktop");
    expect(phone.replace("spr-width-phone", "spr-width-desktop")).toBe(desktop);
  });

  it("defaults to a fluid width and inert links", () => {
    const markup = renderMarkup(PUBLISHED_DOCUMENT);
    expect(markup).toContain("spr-width-fluid");
    expect(markup).not.toContain("href=");
  });

  it("changes with time when a window opens (D237)", () => {
    const before = renderMarkup(PUBLISHED_DOCUMENT, {
      now: new Date("2026-12-15T00:00:00Z"),
      media: MEDIA_PRESENTATION,
    });
    const during = renderMarkup(PUBLISHED_DOCUMENT, {
      now: RENDER_NOW,
      media: MEDIA_PRESENTATION,
    });
    expect(before).not.toBe(during);
    expect(before).not.toContain("youtube.com/watch");
    expect(during).toContain("youtube.com/watch");
  });
});
