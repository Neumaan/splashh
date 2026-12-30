// @vitest-environment jsdom
/// <reference types="@testing-library/jest-dom/vitest" />
/**
 * Behaviors under test — the sandboxed preview frame (D230, T06.04):
 *
 * - The frame hosts the preview entry with `sandbox="allow-scripts"` only —
 *   never `allow-same-origin` — and an accessible, catalog-backed title.
 * - The current draft is posted into the frame whenever the entry loads and
 *   whenever the draft changes.
 * - Full-screen Preview renders the visible Exit control with its hint, and
 *   both the control and Escape invoke `onExitFullScreen`.
 * - Exiting full-screen restores focus and selection to the element that
 *   entered preview (D230).
 */
import type { PageDocumentV1Draft, SocialNetwork } from "@saas/api-contract";
import * as jestDomMatchers from "@testing-library/jest-dom/matchers";
import type { RendererLabels } from "@saas/page-renderer";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PreviewFrame } from "../src/editor/preview-frame";
import { WebI18nProvider } from "../src/lib/i18n";
import {
  PREVIEW_ENTRY_PATH,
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

const SECOND_DRAFT: PageDocumentV1Draft = {
  schemaVersion: 1,
  profile: { displayName: "Asha Brown" },
  blocks: [],
};

const NOW = new Date("2027-01-15T12:00:00Z");

interface FrameHarnessProps {
  readonly document: PageDocumentV1Draft;
  readonly fullScreen: boolean;
  readonly onExitFullScreen: () => void;
  readonly onSelectProfile?: (() => void) | undefined;
}

function renderFrame({
  document: pageDocument,
  fullScreen,
  onExitFullScreen,
  onSelectProfile,
}: FrameHarnessProps) {
  return render(
    <WebI18nProvider>
      <PreviewFrame
        document={pageDocument}
        now={NOW}
        width="phone"
        labels={LABELS}
        fullScreen={fullScreen}
        onExitFullScreen={onExitFullScreen}
        onSelectProfile={onSelectProfile}
      />
    </WebI18nProvider>,
  );
}

function frameWindow(): Window {
  const frame = screen.getByTitle<HTMLIFrameElement>("Page preview");
  const win = frame.contentWindow;
  if (win === null) {
    throw new Error("the jsdom frame has no content window");
  }
  return win;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("PreviewFrame — the sandboxed frame (D230)", () => {
  it("keeps the frame out of tab order without profile selection and makes it keyboard reachable with it (T06.13)", () => {
    const bare = renderFrame({
      document: DRAFT,
      fullScreen: false,
      onExitFullScreen: vi.fn(),
    });
    expect(screen.getByTitle("Page preview")).toHaveAttribute("tabindex", "-1");
    bare.unmount();

    renderFrame({
      document: DRAFT,
      fullScreen: false,
      onExitFullScreen: vi.fn(),
      onSelectProfile: vi.fn(),
    });
    expect(screen.getByTitle("Page preview")).toHaveAttribute("tabindex", "0");
  });

  it("renders the entry with scripts-only sandbox and a catalog title", () => {
    renderFrame({
      document: DRAFT,
      fullScreen: false,
      onExitFullScreen: vi.fn(),
    });
    const frame = screen.getByTitle<HTMLIFrameElement>("Page preview");
    expect(frame).toHaveAttribute("sandbox", "allow-scripts");
    expect(frame).toHaveAttribute("src", PREVIEW_ENTRY_PATH);
    expect(screen.getByTitle("Page preview")).toHaveAccessibleName(
      "Page preview",
    );
  });

  it("posts the draft into the frame when the entry loads", () => {
    renderFrame({
      document: DRAFT,
      fullScreen: false,
      onExitFullScreen: vi.fn(),
    });
    const postMessage = vi.spyOn(frameWindow(), "postMessage");
    fireEvent.load(screen.getByTitle<HTMLIFrameElement>("Page preview"));
    expect(postMessage).toHaveBeenCalledTimes(1);
    expect(postMessage).toHaveBeenCalledWith(
      {
        type: PREVIEW_MESSAGE_TYPE,
        document: DRAFT,
        now: NOW,
        width: "phone",
        labels: LABELS,
      },
      "*",
    );
  });

  it("posts again whenever the draft changes", () => {
    const { rerender } = renderFrame({
      document: DRAFT,
      fullScreen: false,
      onExitFullScreen: vi.fn(),
    });
    const postMessage = vi.spyOn(frameWindow(), "postMessage");
    rerender(
      <WebI18nProvider>
        <PreviewFrame
          document={SECOND_DRAFT}
          now={NOW}
          width="phone"
          labels={LABELS}
          fullScreen={false}
          onExitFullScreen={vi.fn()}
        />
      </WebI18nProvider>,
    );
    expect(postMessage).toHaveBeenCalledTimes(1);
    expect(postMessage).toHaveBeenCalledWith(
      {
        type: PREVIEW_MESSAGE_TYPE,
        document: SECOND_DRAFT,
        now: NOW,
        width: "phone",
        labels: LABELS,
      },
      "*",
    );
  });

  it("reposts the draft when the entry announces its listener is ready", () => {
    renderFrame({
      document: DRAFT,
      fullScreen: false,
      onExitFullScreen: vi.fn(),
    });
    const postMessage = vi.spyOn(frameWindow(), "postMessage");
    act(() => {
      window.dispatchEvent(
        new MessageEvent("message", {
          data: { type: PREVIEW_READY_MESSAGE_TYPE },
          source: frameWindow(),
        }),
      );
    });
    expect(postMessage).toHaveBeenCalledTimes(1);
    expect(postMessage).toHaveBeenCalledWith(
      {
        type: PREVIEW_MESSAGE_TYPE,
        document: DRAFT,
        now: NOW,
        width: "phone",
        labels: LABELS,
      },
      "*",
    );
  });

  it("ignores ready notifications from another source or with another shape", () => {
    renderFrame({
      document: DRAFT,
      fullScreen: false,
      onExitFullScreen: vi.fn(),
    });
    const postMessage = vi.spyOn(frameWindow(), "postMessage");
    const payloads: unknown[] = [
      { type: PREVIEW_READY_MESSAGE_TYPE, extra: true },
      { type: "saas.page.other" },
      "saas.page.preview-ready",
      null,
    ];
    for (const data of payloads) {
      act(() => {
        window.dispatchEvent(
          new MessageEvent("message", { data, source: frameWindow() }),
        );
      });
    }
    act(() => {
      window.dispatchEvent(
        new MessageEvent("message", {
          data: { type: PREVIEW_READY_MESSAGE_TYPE },
          source: window,
        }),
      );
    });
    expect(postMessage).not.toHaveBeenCalled();
  });

  it("notifies the host when the frame window reports a profile selection", () => {
    const onSelectProfile = vi.fn();
    renderFrame({
      document: DRAFT,
      fullScreen: false,
      onExitFullScreen: vi.fn(),
      onSelectProfile,
    });
    act(() => {
      window.dispatchEvent(
        new MessageEvent("message", {
          data: { type: PREVIEW_SELECT_PROFILE_MESSAGE_TYPE },
          source: frameWindow(),
        }),
      );
    });
    expect(onSelectProfile).toHaveBeenCalledTimes(1);
  });

  it("ignores profile selection messages from another source or with another shape", () => {
    const onSelectProfile = vi.fn();
    renderFrame({
      document: DRAFT,
      fullScreen: false,
      onExitFullScreen: vi.fn(),
      onSelectProfile,
    });
    const payloads: unknown[] = [
      { type: PREVIEW_SELECT_PROFILE_MESSAGE_TYPE, extra: true },
      { type: "saas.page.other" },
      "saas.page.select-profile",
      null,
    ];
    for (const data of payloads) {
      act(() => {
        window.dispatchEvent(
          new MessageEvent("message", { data, source: frameWindow() }),
        );
      });
    }
    expect(onSelectProfile).not.toHaveBeenCalled();

    act(() => {
      window.dispatchEvent(
        new MessageEvent("message", {
          data: { type: PREVIEW_SELECT_PROFILE_MESSAGE_TYPE },
          source: window,
        }),
      );
    });
    act(() => {
      window.dispatchEvent(
        new MessageEvent("message", {
          data: { type: PREVIEW_SELECT_PROFILE_MESSAGE_TYPE },
          source: null,
        }),
      );
    });
    expect(onSelectProfile).not.toHaveBeenCalled();
  });
});

describe("PreviewFrame — full-screen exit (D230)", () => {
  it("shows the visible Exit control with its hint in a dialog", () => {
    renderFrame({
      document: DRAFT,
      fullScreen: true,
      onExitFullScreen: vi.fn(),
    });
    const dialog = screen.getByRole("dialog", { name: "Page preview" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    const exit = screen.getByRole("button", { name: "Exit preview" });
    expect(exit).toHaveAccessibleDescription(
      "Press Escape or choose Exit preview to return to editing.",
    );
    expect(
      screen.getByText(
        "Press Escape or choose Exit preview to return to editing.",
      ),
    ).toBeInTheDocument();
  });

  it("invokes onExitFullScreen from the Exit control", async () => {
    const onExitFullScreen = vi.fn();
    const user = userEvent.setup();
    renderFrame({ document: DRAFT, fullScreen: true, onExitFullScreen });
    await user.click(screen.getByRole("button", { name: "Exit preview" }));
    expect(onExitFullScreen).toHaveBeenCalledTimes(1);
  });

  it("invokes onExitFullScreen on Escape", async () => {
    const onExitFullScreen = vi.fn();
    const user = userEvent.setup();
    renderFrame({ document: DRAFT, fullScreen: true, onExitFullScreen });
    await user.keyboard("{Escape}");
    expect(onExitFullScreen).toHaveBeenCalledTimes(1);
  });

  it("restores focus and selection to the invoking element on exit", () => {
    const onExitFullScreen = vi.fn();
    const { rerender } = render(
      <WebI18nProvider>
        <main>
          <label htmlFor="invoker">Draft field</label>
          <input id="invoker" defaultValue="half-typed" />
          <PreviewFrame
            document={DRAFT}
            now={NOW}
            width="phone"
            labels={LABELS}
            fullScreen={false}
            onExitFullScreen={onExitFullScreen}
          />
        </main>
      </WebI18nProvider>,
    );
    const invoker = screen.getByLabelText<HTMLInputElement>("Draft field");
    invoker.focus();
    invoker.setSelectionRange(0, 4);

    rerender(
      <WebI18nProvider>
        <main>
          <label htmlFor="invoker">Draft field</label>
          <input id="invoker" defaultValue="half-typed" />
          <PreviewFrame
            document={DRAFT}
            now={NOW}
            width="phone"
            labels={LABELS}
            fullScreen={true}
            onExitFullScreen={onExitFullScreen}
          />
        </main>
      </WebI18nProvider>,
    );
    expect(
      screen.getByRole("dialog", { name: "Page preview" }),
    ).toBeInTheDocument();

    rerender(
      <WebI18nProvider>
        <main>
          <label htmlFor="invoker">Draft field</label>
          <input id="invoker" defaultValue="half-typed" />
          <PreviewFrame
            document={DRAFT}
            now={NOW}
            width="phone"
            labels={LABELS}
            fullScreen={false}
            onExitFullScreen={onExitFullScreen}
          />
        </main>
      </WebI18nProvider>,
    );
    expect(invoker).toHaveFocus();
    expect(invoker.selectionStart).toBe(0);
    expect(invoker.selectionEnd).toBe(4);
  });
});
