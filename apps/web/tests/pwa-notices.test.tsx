// @vitest-environment jsdom
/// <reference types="@testing-library/jest-dom/vitest" />
/**
 * PWA notice behavior (`D214`, `D215`, N5): persistent Update now/Later
 * actions, wait/apply/failure states, and browser/iOS install guidance that
 * never blocks the web application.
 */
import * as jestDomMatchers from "@testing-library/jest-dom/matchers";
import { site } from "@saas/config/site";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

expect.extend(jestDomMatchers);

import {
  InstallNoticeView,
  UpdateNoticeView,
} from "../src/components/pwa-notices";
import { DirtyWorkProvider } from "../src/lib/dirty-work";
import { WebI18nProvider, createWebTranslator } from "../src/lib/i18n";
import { PwaProvider, usePwa } from "../src/lib/pwa";
import enCatalog from "../src/messages/en.json";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const translator = createWebTranslator();

describe("PWA update notice", () => {
  it("stays hidden while idle and shows persistent Update now/Later actions", async () => {
    const user = userEvent.setup();
    const onUpdateNow = vi.fn();
    const onLater = vi.fn();

    const { rerender } = render(
      <WebI18nProvider>
        <UpdateNoticeView
          state={{ phase: "idle", reason: null }}
          onUpdateNow={onUpdateNow}
          onLater={onLater}
        />
      </WebI18nProvider>,
    );
    expect(screen.queryByRole("heading")).toBeNull();

    rerender(
      <WebI18nProvider>
        <UpdateNoticeView
          state={{ phase: "available", reason: null }}
          onUpdateNow={onUpdateNow}
          onLater={onLater}
        />
      </WebI18nProvider>,
    );
    expect(
      screen.getByRole("heading", { name: enCatalog.pwa.updateTitle }),
    ).toBeVisible();
    expect(
      screen.getByText(
        translator.format("pwa.updateDescription", {
          productName: site.name,
        }),
      ),
    ).toBeVisible();

    await user.click(
      screen.getByRole("button", { name: enCatalog.pwa.updateNow }),
    );
    await user.click(
      screen.getByRole("button", { name: enCatalog.pwa.updateLater }),
    );
    expect(onUpdateNow).toHaveBeenCalledTimes(1);
    expect(onLater).toHaveBeenCalledTimes(1);
  });

  it("explains waiting, applying and failed states without forcing action", () => {
    const { rerender } = render(
      <WebI18nProvider>
        <UpdateNoticeView
          state={{ phase: "waiting", reason: "unresolved-work" }}
          onUpdateNow={() => undefined}
          onLater={() => undefined}
        />
      </WebI18nProvider>,
    );
    expect(
      screen.getByRole("heading", { name: enCatalog.pwa.updateWaitingTitle }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: enCatalog.pwa.updateNow }),
    ).toBeVisible();

    rerender(
      <WebI18nProvider>
        <UpdateNoticeView
          state={{ phase: "applying", reason: null }}
          onUpdateNow={() => undefined}
          onLater={() => undefined}
        />
      </WebI18nProvider>,
    );
    expect(
      screen.getByRole("heading", { name: enCatalog.pwa.updateApplying }),
    ).toBeVisible();
    expect(screen.queryByRole("button")).toBeNull();

    rerender(
      <WebI18nProvider>
        <UpdateNoticeView
          state={{ phase: "failed", reason: null }}
          onUpdateNow={() => undefined}
          onLater={() => undefined}
        />
      </WebI18nProvider>,
    );
    expect(
      screen.getByRole("heading", { name: enCatalog.pwa.updateFailedTitle }),
    ).toBeVisible();
    expect(
      screen.getByText(
        translator.format("pwa.updateFailedDescription", {
          productName: site.name,
        }),
      ),
    ).toBeVisible();
  });
});

describe("PWA install guidance", () => {
  it("offers the browser install action with a dismiss control", async () => {
    const user = userEvent.setup();
    const onInstall = vi.fn();
    const onLater = vi.fn();
    render(
      <WebI18nProvider>
        <InstallNoticeView
          mode="prompt"
          onInstall={onInstall}
          onLater={onLater}
        />
      </WebI18nProvider>,
    );

    expect(
      screen.getByRole("heading", {
        name: translator.format("pwa.installTitle", {
          productName: site.name,
        }),
      }),
    ).toBeVisible();
    await user.click(
      screen.getByRole("button", { name: enCatalog.pwa.installAction }),
    );
    await user.click(
      screen.getByRole("button", { name: enCatalog.pwa.installLater }),
    );
    expect(onInstall).toHaveBeenCalledTimes(1);
    expect(onLater).toHaveBeenCalledTimes(1);
  });

  it("gives iOS Safari Add to Home Screen guidance without an install button", () => {
    render(
      <WebI18nProvider>
        <InstallNoticeView
          mode="ios-guidance"
          onInstall={() => undefined}
          onLater={() => undefined}
        />
      </WebI18nProvider>,
    );

    expect(
      screen.getByRole("heading", {
        name: translator.format("pwa.iosInstallTitle", {
          productName: site.name,
        }),
      }),
    ).toBeVisible();
    expect(screen.getByText(enCatalog.pwa.iosInstallDescription)).toBeVisible();
    expect(
      screen.queryByRole("button", { name: enCatalog.pwa.installAction }),
    ).toBeNull();
    expect(
      screen.getByRole("button", { name: enCatalog.pwa.installLater }),
    ).toBeVisible();
  });
});

function InstallProbe(): React.ReactElement {
  const { installMode, promptInstall, dismissInstall } = usePwa();
  return (
    <div>
      <span data-testid="install-mode">{installMode}</span>
      <button
        type="button"
        onClick={() => {
          void promptInstall();
        }}
      >
        invoke install
      </button>
      <button type="button" onClick={dismissInstall}>
        dismiss install
      </button>
    </div>
  );
}

interface InstallPromptEvent extends Event {
  readonly prompt: () => Promise<void>;
  readonly userChoice: Promise<{
    readonly outcome: "accepted" | "dismissed";
    readonly platform: string;
  }>;
}

function createInstallPromptEvent(
  prompt: () => Promise<void>,
  outcome: "accepted" | "dismissed",
): InstallPromptEvent {
  const event = new Event("beforeinstallprompt", { cancelable: true });
  Object.defineProperties(event, {
    prompt: { value: prompt },
    userChoice: {
      value: Promise.resolve({ outcome, platform: "web" }),
    },
  });
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- jsdom has no BeforeInstallPromptEvent constructor
  return event as InstallPromptEvent;
}

describe("PwaProvider install and update capabilities", () => {
  it("captures beforeinstallprompt and clears guidance after an accepted install", async () => {
    const user = userEvent.setup();
    const prompt = vi.fn(() => Promise.resolve());
    render(
      <WebI18nProvider>
        <DirtyWorkProvider>
          <PwaProvider>
            <InstallProbe />
          </PwaProvider>
        </DirtyWorkProvider>
      </WebI18nProvider>,
    );

    expect(screen.getByTestId("install-mode")).toHaveTextContent("none");
    const event = createInstallPromptEvent(prompt, "accepted");
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    await vi.waitFor(() => {
      expect(screen.getByTestId("install-mode")).toHaveTextContent("prompt");
    });

    await user.click(screen.getByRole("button", { name: "invoke install" }));
    expect(prompt).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => {
      expect(screen.getByTestId("install-mode")).toHaveTextContent("none");
    });
  });

  it("stays usable without service-worker support and dismisses install guidance", async () => {
    const user = userEvent.setup();
    render(
      <WebI18nProvider>
        <DirtyWorkProvider>
          <PwaProvider>
            <InstallProbe />
          </PwaProvider>
        </DirtyWorkProvider>
      </WebI18nProvider>,
    );

    window.dispatchEvent(
      createInstallPromptEvent(() => Promise.resolve(), "dismissed"),
    );
    await vi.waitFor(() => {
      expect(screen.getByTestId("install-mode")).toHaveTextContent("prompt");
    });
    await user.click(screen.getByRole("button", { name: "dismiss install" }));
    expect(screen.getByTestId("install-mode")).toHaveTextContent("none");
  });
});
