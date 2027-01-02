// @vitest-environment jsdom
/// <reference types="@testing-library/jest-dom/vitest" />
/**
 * Behaviors under test — the preview entry (D230, T06.04):
 *
 * - Renders nothing until a same-origin, parent-window message carrying a
 *   schema-valid v1 draft arrives; then renders it with the shared page
 *   renderer, inert links and the requested device width.
 * - A second valid message replaces the rendered draft.
 * - Cross-origin, non-parent, mistyped, schema-invalid or label-incomplete
 *   messages are ignored (unsolicited or invalid input never renders).
 */
import type { PageDocumentV1Draft, SocialNetwork } from "@saas/api-contract";
import * as jestDomMatchers from "@testing-library/jest-dom/matchers";
import { defaultPageTheme, type RendererLabels } from "@saas/page-renderer";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PreviewApp } from "../src/preview/preview-app";
import {
  PREVIEW_MESSAGE_TYPE,
  PREVIEW_READY_MESSAGE_TYPE,
  PREVIEW_SELECT_PROFILE_MESSAGE_TYPE,
} from "../src/preview/preview-protocol";

expect.extend(jestDomMatchers);

const NETWORK_LABELS: Record<SocialNetwork, string> = {
  instagram: "Instagram",
  youtube: "YouTube",
  tiktok: "TikTok",
  linkedin: "LinkedIn",
  x: "X",
  facebook: "Facebook",
  threads: "Threads",
  github: "GitHub",
  spotify: "Spotify",
  website: "Website",
  email: "Email",
  phone: "Phone",
};

const LABELS: RendererLabels = {
  socialNetworks: NETWORK_LABELS,
  video: "Video placeholder",
  music: "Music placeholder",
  embedTitles: {
    youtube: "YouTube video",
    vimeo: "Vimeo video",
    spotify: "Spotify track",
    "apple-music": "Apple Music track",
    soundcloud: "SoundCloud track",
  },
  opensInNewTab: "Opens in a new tab",
  selectProfile: "Select public profile",
  carouselGroup: "Carousel",
  carouselPrevious: "Previous",
  carouselNext: "Next",
  carouselPosition: "Item {position} of {count}",
};

const DRAFT: PageDocumentV1Draft = {
  schemaVersion: 1,
  profile: { displayName: "Asha Brown" },
  blocks: [
    {
      id: "01980100-0000-7000-8000-000000000001",
      placement: {},
      visibility: { hidden: false, pinned: false },
      type: "link",
      data: {
        title: "Latest album",
        destination: "https://asha.example/album",
      },
    },
  ],
};

const RENAMED_DRAFT: PageDocumentV1Draft = {
  schemaVersion: 1,
  profile: { displayName: "Renamed Creator" },
  blocks: [],
};

const FONT_ASSET_ID = "01950000-0000-7000-8000-0000000000f7";

/** A draft whose theme rides an uploaded font over the curated stack (T08.03). */
const FONT_DRAFT: PageDocumentV1Draft = {
  ...DRAFT,
  theme: {
    ...defaultPageTheme(),
    light: {
      ...defaultPageTheme().light,
      typography: {
        ...defaultPageTheme().light.typography,
        headingFontAssetId: FONT_ASSET_ID,
      },
    },
    dark: {
      ...defaultPageTheme().dark,
      typography: {
        ...defaultPageTheme().dark.typography,
        headingFontAssetId: FONT_ASSET_ID,
      },
    },
  },
};

const NOW = "2027-01-15T12:00:00Z";
const SELF_ORIGIN: string = new URL(document.baseURI).origin;

function buildMessage(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    type: PREVIEW_MESSAGE_TYPE,
    document: DRAFT,
    now: NOW,
    width: "phone",
    fonts: [],
    labels: LABELS,
    ...overrides,
  };
}

function postMessage(
  data: unknown,
  options: { origin?: string; source?: MessageEventSource | null } = {},
): void {
  act(() => {
    window.dispatchEvent(
      new MessageEvent("message", {
        data,
        origin: options.origin ?? SELF_ORIGIN,
        source: options.source === undefined ? window : options.source,
      }),
    );
  });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("PreviewApp — valid messages", () => {
  it("renders nothing before any message arrives", () => {
    const { container } = render(<PreviewApp />);
    expect(container).toBeEmptyDOMElement();
  });

  it("announces readiness after installing its message listener", () => {
    const postMessageSpy = vi.spyOn(window, "postMessage");
    render(<PreviewApp />);
    expect(postMessageSpy).toHaveBeenCalledWith(
      { type: PREVIEW_READY_MESSAGE_TYPE },
      SELF_ORIGIN,
    );
  });

  it("renders the validated draft with inert links and the width", () => {
    render(<PreviewApp />);
    postMessage(buildMessage());
    expect(
      screen.getByRole("heading", { level: 1, name: "Asha Brown" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Latest album")).toBeInTheDocument();

    const page = screen.getByRole("article");
    expect(page).toHaveClass("spr-page", "spr-width-phone");

    const anchor = screen.getByText("Latest album").closest("a");
    expect(anchor).not.toBeNull();
    expect(anchor).not.toHaveAttribute("href");
  });

  it("replaces the rendered draft when a second message arrives", () => {
    render(<PreviewApp />);
    postMessage(buildMessage());
    expect(
      screen.getByRole("heading", { level: 1, name: "Asha Brown" }),
    ).toBeInTheDocument();
    postMessage(buildMessage({ document: RENAMED_DRAFT, width: "desktop" }));
    expect(
      screen.getByRole("heading", { level: 1, name: "Renamed Creator" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("article")).toHaveClass("spr-width-desktop");
  });
});

describe("PreviewApp — ignored messages (D230)", () => {
  it("ignores cross-origin messages", () => {
    render(<PreviewApp />);
    postMessage(buildMessage(), { origin: "https://evil.example" });
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
  });

  it("ignores messages that do not come from the parent window", () => {
    render(<PreviewApp />);
    postMessage(buildMessage(), { source: null });
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
  });

  it("ignores messages with the wrong type tag", () => {
    render(<PreviewApp />);
    postMessage(buildMessage({ type: "saas.page.other" }));
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
  });

  it("ignores schema-invalid documents", () => {
    render(<PreviewApp />);
    postMessage(
      buildMessage({ document: { schemaVersion: 1, blocks: "nope" } }),
    );
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
  });

  it("ignores labels missing a network", () => {
    render(<PreviewApp />);
    const incomplete: Partial<Record<SocialNetwork, string>> = {
      ...NETWORK_LABELS,
    };
    delete incomplete["instagram"];
    postMessage(
      buildMessage({
        labels: {
          socialNetworks: incomplete,
          video: "Video placeholder",
          music: "Music placeholder",
          embedTitles: LABELS.embedTitles,
          opensInNewTab: "Opens in a new tab",
        },
      }),
    );
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
  });

  it("ignores labels missing the new-tab indication", () => {
    render(<PreviewApp />);
    postMessage(
      buildMessage({
        labels: {
          socialNetworks: NETWORK_LABELS,
          video: "Video placeholder",
          music: "Music placeholder",
          embedTitles: LABELS.embedTitles,
        },
      }),
    );
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
  });

  it("ignores labels missing the profile selection label", () => {
    render(<PreviewApp />);
    postMessage(
      buildMessage({
        labels: {
          socialNetworks: NETWORK_LABELS,
          video: "Video placeholder",
          music: "Music placeholder",
          embedTitles: LABELS.embedTitles,
          opensInNewTab: "Opens in a new tab",
        },
      }),
    );
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
  });

  it("posts only the exact profile selection notification to the parent", async () => {
    const user = userEvent.setup();
    const postMessageSpy = vi.spyOn(window, "postMessage");
    render(<PreviewApp />);
    postMessage(buildMessage());
    const select = screen.getByRole("button", {
      name: "Select public profile",
    });
    await user.click(select);
    expect(postMessageSpy).toHaveBeenCalledWith(
      { type: PREVIEW_SELECT_PROFILE_MESSAGE_TYPE },
      SELF_ORIGIN,
    );
    postMessageSpy.mockClear();
    select.focus();
    await user.keyboard("{Enter}");
    expect(postMessageSpy).toHaveBeenCalledWith(
      { type: PREVIEW_SELECT_PROFILE_MESSAGE_TYPE },
      SELF_ORIGIN,
    );
  });

  it("ignores labels missing an embed provider title", () => {
    render(<PreviewApp />);
    const incomplete: Partial<Record<keyof typeof LABELS.embedTitles, string>> =
      {
        ...LABELS.embedTitles,
      };
    delete incomplete["youtube"];
    postMessage(
      buildMessage({
        labels: {
          ...LABELS,
          embedTitles: incomplete,
        },
      }),
    );
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
  });

  it("renders an inert Video block with its accessible provider title", () => {
    const embedDraft: PageDocumentV1Draft = {
      schemaVersion: 1,
      profile: { displayName: "Asha Brown" },
      blocks: [
        {
          id: "01980100-0000-7000-8000-000000000003",
          placement: {},
          visibility: { hidden: false, pinned: false },
          type: "video",
          data: {
            url: "https://www.youtube.com/watch?v=01980100abc&list=PL123",
          },
        },
      ],
    };
    render(<PreviewApp />);
    postMessage(buildMessage({ document: embedDraft }));
    expect(
      screen.getByRole("group", { name: "YouTube video" }),
    ).toBeInTheDocument();
    const link = screen.getByText(
      "https://www.youtube.com/watch?v=01980100abc",
    );
    expect(link.closest("a")).not.toHaveAttribute("href");
    expect(document.querySelector("iframe")).toBeNull();
  });

  it("keeps the profile selectable when the draft has no display name yet", () => {
    render(<PreviewApp />);
    postMessage(
      buildMessage({
        document: { schemaVersion: 1, profile: {}, blocks: [] },
      }),
    );
    expect(
      screen.getByRole("button", { name: "Select public profile" }),
    ).toBeInTheDocument();
  });

  it("renders the new-tab indication from the message without enabling navigation", () => {
    const newTabDraft: PageDocumentV1Draft = {
      schemaVersion: 1,
      profile: { displayName: "Asha Brown" },
      blocks: [
        {
          id: "01980100-0000-7000-8000-000000000002",
          placement: {},
          visibility: { hidden: false, pinned: false },
          type: "link",
          data: {
            title: "Newsletter",
            destination: "https://asha.example/newsletter",
            icon: "envelope",
            highlight: true,
            openInNewTab: true,
          },
        },
      ],
    };
    render(<PreviewApp />);
    postMessage(buildMessage({ document: newTabDraft }));
    expect(screen.getByText("Opens in a new tab")).toHaveClass(
      "spr-visually-hidden",
    );
    const anchor = screen.getByText("Newsletter").closest("a");
    expect(anchor).not.toBeNull();
    expect(anchor).toHaveAttribute("class");
    expect(anchor).not.toHaveAttribute("href");
    expect(anchor).not.toHaveAttribute("target");
    expect(anchor).not.toHaveAttribute("rel");
  });

  it("registers an uploaded font through the host-provided preview URL (T08.03)", () => {
    render(<PreviewApp />);
    postMessage(
      buildMessage({
        document: FONT_DRAFT,
        fonts: [
          { assetId: FONT_ASSET_ID, src: "https://preview.test/font.woff2" },
        ],
      }),
    );
    // The entry cannot call the API itself; the theme's uploaded face loads
    // only from the owner-scoped URL the host passed with the draft.
    const style = document.querySelector("style");
    expect(style?.textContent).toContain(
      `@font-face{font-family:"spr-font-${FONT_ASSET_ID}";src:url(https://preview.test/font.woff2) format("woff2");font-display:swap}`,
    );
  });

  it("omits the @font-face rule when the host sends no source for a font", () => {
    render(<PreviewApp />);
    postMessage(buildMessage({ document: FONT_DRAFT, fonts: [] }));
    const style = document.querySelector("style");
    expect(style?.textContent).not.toContain("@font-face");
  });
});

const SCENE_DRAFT: PageDocumentV1Draft = {
  ...DRAFT,
  scene: { timing: "visitor-local" },
};

describe("PreviewApp — scene phase (T08.02)", () => {
  it("renders the visitor-local phase of the preview instant", () => {
    render(<PreviewApp />);
    postMessage(
      buildMessage({ document: SCENE_DRAFT, now: "2027-01-15T12:00:00Z" }),
    );
    // The preview runs on the creator's machine, so 12:00 local (whatever the
    // zone) resolves through the same visitor-local clock the scene script uses.
    const expectedPhase =
      new Date("2027-01-15T12:00:00Z").getHours() >= 6 &&
      new Date("2027-01-15T12:00:00Z").getHours() < 18
        ? "day"
        : "night";
    expect(screen.getByRole("article")).toHaveAttribute(
      "data-spr-scene",
      expectedPhase,
    );
  });

  it("declares the static Day fallback before any message and re-renders phases", () => {
    const { container } = render(<PreviewApp />);
    expect(container).toBeEmptyDOMElement();
    postMessage(buildMessage({ document: SCENE_DRAFT }));
    const phase = screen.getByRole("article").getAttribute("data-spr-scene");
    expect(phase === "day" || phase === "night").toBe(true);
  });
});
