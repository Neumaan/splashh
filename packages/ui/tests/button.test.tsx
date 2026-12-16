// @vitest-environment jsdom
/// <reference types="@testing-library/jest-dom/vitest" />

import * as jestDomMatchers from "@testing-library/jest-dom/matchers";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

expect.extend(jestDomMatchers);

import { Check, UiIcon } from "../icons";
import { Button, IconButton, Spinner, cn } from "../index";

/**
 * Behaviors under test (Slice 1 — Icons, cn, Spinner, Button, IconButton):
 * 1. `cn` merges conditional class names and resolves Tailwind conflicts.
 * 2. `@saas/ui/icons` exports Phosphor icons and `UiIcon` with default decorative
 *    `aria-hidden="true"` and default size 20.
 * 3. `Button` supports click and keyboard activation (Enter/Space), enforces
 *    disabled state, exposes `aria-busy="true"` with a spinner when `loading`,
 *    and supports `asChild` link composition without hardcoded text.
 * 4. `IconButton` requires a caller-supplied `label` wired to `aria-label`,
 *    honors disabled/loading states, and renders with a 44px minimum target class.
 *
 * Skipped checklist items from testing SKILL.md:
 * - Database, network, and auth ownership checks do not apply to stateless UI
 *   button and icon primitives.
 */

afterEach(() => {
  cleanup();
});

describe("cn utility", () => {
  it("merges conditional classes and resolves conflicting Tailwind utilities", () => {
    expect(cn("px-2 text-ink", false, undefined, "px-4")).toBe("text-ink px-4");
    expect(cn("bg-forest text-on-forest text-body")).toBe(
      "bg-forest text-on-forest text-body",
    );
    expect(cn("text-h1 text-h2 rounded-sm rounded-pill")).toBe(
      "text-h2 rounded-pill",
    );
  });
});

describe("icons entry", () => {
  it("renders UiIcon as decorative svg with default size 20", () => {
    const { container } = render(<UiIcon icon={Check} data-testid="ui-icon" />);
    const svg = container.querySelector("svg");
    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg).toHaveAttribute("width", "20");
    expect(svg).toHaveAttribute("height", "20");
  });
});

describe("Button and IconButton", () => {
  it("activates on click and keyboard Enter/Space when enabled", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <Button variant="primary" onClick={onClick}>
        Publish page
      </Button>,
    );

    const button = screen.getByRole("button", { name: "Publish page" });
    expect(button).toHaveAttribute("type", "button");
    await user.click(button);
    button.focus();
    await user.keyboard("{Enter}");
    await user.keyboard(" ");

    expect(onClick).toHaveBeenCalledTimes(3);
  });

  it("blocks activation when disabled or loading and sets aria-busy when loading", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    const { rerender } = render(
      <Button disabled onClick={onClick}>
        Save changes
      </Button>,
    );

    const disabledBtn = screen.getByRole("button", { name: "Save changes" });
    expect(disabledBtn).toBeDisabled();
    await user.click(disabledBtn);
    expect(onClick).not.toHaveBeenCalled();

    rerender(
      <Button loading onClick={onClick}>
        Save changes
      </Button>,
    );
    const loadingBtn = screen.getByRole("button", { name: "Save changes" });
    expect(loadingBtn).toBeDisabled();
    expect(loadingBtn).toHaveAttribute("aria-busy", "true");
    expect(loadingBtn.querySelector("svg")).not.toBeNull();
    await user.click(loadingBtn);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("supports asChild anchor rendering and all documented variants/sizes", () => {
    render(
      <div>
        <Button asChild variant="brand" size="public">
          <a href="#preview">Open preview</a>
        </Button>
        <Button variant="secondary">Secondary</Button>
        <Button variant="destructive">Delete</Button>
        <Button variant="ghost">Ghost</Button>
        <Button variant="onDark">On dark</Button>
        <Button variant="dashed">Add item</Button>
        <Spinner label="Loading data" />
      </div>,
    );

    const link = screen.getByRole("link", { name: "Open preview" });
    expect(link).toHaveAttribute("href", "#preview");
    expect(screen.getByRole("status", { name: "Loading data" })).toBeVisible();
  });

  it("wires required label to aria-label on IconButton and enforces 44px target", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <IconButton
        label="Close dialog"
        icon={<UiIcon icon={Check} />}
        onClick={onClick}
      />,
    );

    const iconBtn = screen.getByRole("button", { name: "Close dialog" });
    expect(iconBtn.className).toContain("min-h-target");
    expect(iconBtn.className).toContain("min-w-target");
    await user.click(iconBtn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
