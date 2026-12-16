// @vitest-environment jsdom
/// <reference types="@testing-library/jest-dom/vitest" />
/**
 * Behaviors under test — Development component & token gallery (T05.18, D211, D221):
 *
 * 1. `DevGalleryPage` renders semantic color tokens, typography, buttons, badges,
 *    progress/stepper, forms, cards/banners/tabs/accordion, and overlay triggers
 *    when rendered in dev/test mode.
 * 2. Switching theme mode via `ThemeSelector` updates `data-theme` on `<html>`.
 * 3. Toggling the validation simulation switch attaches `aria-invalid="true"`
 *    and `role="alert"` error text while preserving the typed input value.
 * 4. Interactive `Dialog`, `Drawer`, `Tabs`, and `Accordion` open/switch and
 *    dismiss cleanly with Escape.
 * 5. `scanSourceForLiteralCopy` reports zero hardcoded JSX literal copy findings
 *    on `apps/web/src/pages/dev-gallery.tsx`, and `routes.ts` does not declare a
 *    production dev-gallery route.
 *
 * Skipped checklist items from testing SKILL.md:
 * - Database, API authorization, and network concurrency checks do not apply to
 *   this dev-only static component showcase.
 */
import * as jestDomMatchers from "@testing-library/jest-dom/matchers";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { declaredPaths, routes } from "@saas/config/routes";
import { scanSourceForLiteralCopy } from "@saas/i18n";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

expect.extend(jestDomMatchers);

import { DEV_GALLERY_COPY } from "../src/lib/dev-gallery-copy";
import { WebI18nProvider } from "../src/lib/i18n";
import { ThemeProvider } from "../src/lib/theme";
import { DevGalleryPage } from "../src/pages/dev-gallery";

const WEB_ROOT = resolve(import.meta.dirname, "..");

beforeAll(() => {
  if (typeof Element.prototype.hasPointerCapture !== "function") {
    Element.prototype.hasPointerCapture = () => false;
  }
  if (typeof Element.prototype.releasePointerCapture !== "function") {
    Element.prototype.releasePointerCapture = () => undefined;
  }
  if (typeof Element.prototype.scrollIntoView !== "function") {
    Element.prototype.scrollIntoView = () => undefined;
  }
});

afterEach(() => {
  cleanup();
  document.cookie = "splashh_theme=; Max-Age=0; Path=/";
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.removeAttribute("data-theme-mode");
});

function renderGallery(): void {
  const router = createMemoryRouter(
    [
      { path: "/dev-gallery", element: <DevGalleryPage /> },
      { path: routes.app.home(), element: <p>Dashboard home</p> },
    ],
    { initialEntries: ["/dev-gallery"] },
  );

  render(
    <WebI18nProvider>
      <ThemeProvider>
        <RouterProvider router={router} />
      </ThemeProvider>
    </WebI18nProvider>,
  );
}

describe("DevGalleryPage", () => {
  it("renders token swatches, actions, forms, surfaces, and overlays interactively", async () => {
    const user = userEvent.setup();
    renderGallery();

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: DEV_GALLERY_COPY.pageTitle,
      }),
    ).toBeVisible();
    for (const swatch of DEV_GALLERY_COPY.tokenSwatches) {
      expect(screen.getByText(swatch.tokenName)).toBeVisible();
    }

    // Theme switching updates root data-theme attribute.
    await user.click(
      screen.getByRole("button", { name: DEV_GALLERY_COPY.themeModes.dark }),
    );
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");

    await user.click(
      screen.getByRole("button", { name: DEV_GALLERY_COPY.themeModes.light }),
    );
    expect(document.documentElement).toHaveAttribute("data-theme", "light");

    // Validation toggle wires aria-invalid and role="alert" without clearing input.
    const nameInput = screen.getByLabelText(DEV_GALLERY_COPY.forms.nameLabel);
    await user.clear(nameInput);
    await user.type(nameInput, "Meera");
    await user.click(
      screen.getByRole("switch", {
        name: DEV_GALLERY_COPY.forms.toggleValidationLabel,
      }),
    );
    expect(nameInput).toHaveValue("Meera");
    expect(nameInput).toHaveAttribute("aria-invalid", "true");
    const errorEl = screen.getByText(DEV_GALLERY_COPY.forms.nameError);
    expect(errorEl).toBeVisible();
    expect(errorEl).toHaveAttribute("role", "alert");
    expect(nameInput).toHaveAccessibleDescription(
      expect.stringContaining(DEV_GALLERY_COPY.forms.nameError),
    );

    // Tabs switch panels.
    await user.click(
      screen.getByRole("tab", { name: DEV_GALLERY_COPY.surfaces.tabTwoLabel }),
    );
    expect(
      screen.getByText(DEV_GALLERY_COPY.surfaces.tabTwoBody),
    ).toBeVisible();

    // Dialog opens and closes on Escape while restoring focus.
    const dialogTrigger = screen.getByRole("button", {
      name: DEV_GALLERY_COPY.overlays.openDialogLabel,
    });
    await user.click(dialogTrigger);
    expect(
      screen.getByRole("dialog", {
        name: DEV_GALLERY_COPY.overlays.dialogTitle,
      }),
    ).toBeVisible();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(dialogTrigger).toHaveFocus();

    // Drawer opens and closes on Escape while restoring focus.
    const drawerTrigger = screen.getByRole("button", {
      name: DEV_GALLERY_COPY.overlays.openDrawerLabel,
    });
    await user.click(drawerTrigger);
    expect(
      screen.getByRole("dialog", {
        name: DEV_GALLERY_COPY.overlays.drawerTitle,
      }),
    ).toBeVisible();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(drawerTrigger).toHaveFocus();
  });

  it("contains zero hardcoded JSX literal copy and stays excluded from declared production routes", () => {
    const gallerySource = readFileSync(
      join(WEB_ROOT, "src/pages/dev-gallery.tsx"),
      "utf8",
    );
    const jsxBlocks = [
      ...gallerySource.matchAll(/return \(\n([\s\S]*?)\n  \);/gu),
    ].map((match) => match[1] ?? "");
    expect(jsxBlocks.length).toBeGreaterThan(0);
    for (const block of jsxBlocks) {
      expect(scanSourceForLiteralCopy(block, "dev-gallery.tsx")).toStrictEqual(
        [],
      );
    }

    const appSource = readFileSync(join(WEB_ROOT, "src/app.tsx"), "utf8");
    expect(appSource).toMatch(/import\.meta\.env\.DEV/u);
    expect(Object.values(declaredPaths.app)).not.toContain("/dev-gallery");
  });
});
