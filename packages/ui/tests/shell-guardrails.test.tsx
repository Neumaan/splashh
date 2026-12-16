// @vitest-environment jsdom
/// <reference types="@testing-library/jest-dom/vitest" />

import * as jestDomMatchers from "@testing-library/jest-dom/matchers";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

expect.extend(jestDomMatchers);

import { PageHeader, SidebarNav, SidebarShell, ThemeSelector } from "../index";

/**
 * Behaviors under test (Slice 7 — Shell, PageHeader, ThemeSelector):
 * 1. `SidebarNav` renders grouped nav items, hides empty groups, marks active
 *    item with `aria-current="page"`, and supports footer/account items.
 * 2. `SidebarShell` renders brand, desktop nav, banner slot, and mobile drawer
 *    trigger that opens/closes navigation with Escape and focus restoration.
 * 3. `PageHeader` renders title, subtitle, optional banner, and at most 3 actions.
 * 4. `ThemeSelector` renders caller-supplied labels for system/light/dark modes
 *    and emits selected `ThemeMode`.
 *
 * Skipped checklist items from testing SKILL.md:
 * - Backend route authorization and database checks are outside `@saas/ui`
 *   and belong to `apps/web` / `apps/api`.
 */

afterEach(() => {
  cleanup();
});

describe("SidebarNav and SidebarShell", () => {
  it("hides empty groups, marks active item with aria-current='page', and renders footer items", () => {
    render(
      <SidebarNav
        ariaLabel="Dashboard navigation"
        groups={[
          {
            id: "primary",
            items: [
              { id: "home", label: "Home", href: "#home", active: true },
              { id: "analytics", label: "Analytics", href: "#analytics" },
            ],
          },
          {
            id: "empty-group",
            label: "Empty Section",
            items: [],
          },
        ]}
        footerItems={[{ id: "settings", label: "Settings", href: "#settings" }]}
      />,
    );

    expect(screen.queryByText("Empty Section")).toBeNull();
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Analytics" })).not.toHaveAttribute(
      "aria-current",
    );
    expect(screen.getByRole("link", { name: "Settings" })).toBeVisible();
  });

  it("opens mobile drawer in SidebarShell and restores focus on Escape", async () => {
    const user = userEvent.setup();
    render(
      <SidebarShell
        brand={<span>Splashh</span>}
        navAriaLabel="Main navigation"
        menuButtonLabel="Open menu"
        drawerTitle="Navigation menu"
        closeDrawerLabel="Close menu"
        skipToContentLabel="Skip to main content"
        bannerSlot={<div role="status">Trial notice</div>}
        groups={[
          {
            id: "main",
            items: [{ id: "home", label: "Home", href: "#home", active: true }],
          },
        ]}
      >
        <PageHeader
          title="Settings"
          subtitle="Manage your account."
          actions={[
            <button key="1" type="button">
              Action 1
            </button>,
            <button key="2" type="button">
              Action 2
            </button>,
            <button key="3" type="button">
              Action 3
            </button>,
            <button key="4" type="button">
              Action 4
            </button>,
          ]}
        />
      </SidebarShell>,
    );

    expect(screen.getByRole("heading", { name: "Settings" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Action 3" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Action 4" })).toBeNull();
    expect(screen.getByText("Trial notice")).toBeVisible();

    const trigger = screen.getByRole("button", { name: "Open menu" });
    await user.click(trigger);

    const dialog = screen.getByRole("dialog", { name: "Navigation menu" });
    expect(within(dialog).getByRole("link", { name: "Home" })).toHaveAttribute(
      "aria-current",
      "page",
    );

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(trigger).toHaveFocus();
  });
});

describe("ThemeSelector", () => {
  it("renders caller-supplied mode labels and emits selected ThemeMode", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();

    render(
      <ThemeSelector
        label="Color appearance"
        value="system"
        onValueChange={onValueChange}
        labels={{
          system: "System",
          light: "Light",
          dark: "Dark",
        }}
      />,
    );

    expect(
      screen.getByRole("group", { name: "Color appearance" }),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: "System" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await user.click(screen.getByRole("button", { name: "Dark" }));
    expect(onValueChange).toHaveBeenCalledWith("dark");
  });
});
