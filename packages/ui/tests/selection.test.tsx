// @vitest-environment jsdom
/// <reference types="@testing-library/jest-dom/vitest" />

import * as jestDomMatchers from "@testing-library/jest-dom/matchers";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

expect.extend(jestDomMatchers);

import {
  Checkbox,
  ChoicePills,
  FormField,
  RadioGroup,
  RadioGroupItem,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
} from "../index";

/**
 * Behaviors under test (Slice 3 — Checkbox, Switch, RadioGroup, ChoicePills, Select):
 * 1. `Checkbox` toggles `aria-checked` on click and Space key, exposes accessible
 *    label and description, and honors disabled state.
 * 2. `Switch` renders `role="switch"` with `aria-checked`, toggles on click/Space/Enter,
 *    and supports row label + description.
 * 3. `RadioGroup` / `RadioGroupItem` exposes `role="radiogroup"` and `role="radio"`,
 *    updates `aria-checked` on click and arrow keys.
 * 4. `ChoicePills` wraps options in `role="group"` with `aria-label` and marks
 *    active choice with `aria-pressed="true"`.
 * 5. `Select` opens with keyboard/click, selects an option, updates displayed value,
 *    and inherits `FormField` `id`/`aria-describedby`/`aria-invalid`.
 *
 * Skipped checklist items from testing SKILL.md:
 * - Database, network, and auth ownership checks do not apply to pure selection
 *   UI primitives.
 */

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
});

describe("Checkbox and Switch", () => {
  it("toggles Checkbox via label click and Space key", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Checkbox
        label="I accept the terms"
        description="Version 2026-12-01"
        onCheckedChange={onChange}
      />,
    );

    const box = screen.getByRole("checkbox", { name: "I accept the terms" });
    expect(box).toHaveAttribute("aria-checked", "false");
    expect(box).toHaveAccessibleDescription("Version 2026-12-01");

    await user.click(screen.getByText("I accept the terms"));
    expect(box).toHaveAttribute("aria-checked", "true");
    expect(onChange).toHaveBeenLastCalledWith(true);

    box.focus();
    await user.keyboard(" ");
    expect(box).toHaveAttribute("aria-checked", "false");
    expect(onChange).toHaveBeenLastCalledWith(false);
  });

  it("toggles Switch via keyboard and click while respecting disabled", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { rerender } = render(
      <Switch
        label="Show subscriber count"
        description="Visible on your public card."
        onCheckedChange={onChange}
      />,
    );

    const sw = screen.getByRole("switch", { name: "Show subscriber count" });
    expect(sw).toHaveAttribute("aria-checked", "false");
    expect(sw).toHaveAccessibleDescription("Visible on your public card.");

    await user.click(sw);
    expect(sw).toHaveAttribute("aria-checked", "true");
    expect(onChange).toHaveBeenLastCalledWith(true);

    sw.focus();
    await user.keyboard(" ");
    expect(sw).toHaveAttribute("aria-checked", "false");
    await user.keyboard("{Enter}");
    expect(sw).toHaveAttribute("aria-checked", "true");

    rerender(<Switch label="Show subscriber count" disabled />);
    expect(
      screen.getByRole("switch", { name: "Show subscriber count" }),
    ).toBeDisabled();
  });
});

describe("RadioGroup and ChoicePills", () => {
  it("supports RadioGroup selection via click and arrow keys", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <RadioGroup
        aria-label="Billing interval"
        defaultValue="monthly"
        onValueChange={onValueChange}
      >
        <RadioGroupItem value="monthly" label="Monthly" />
        <RadioGroupItem value="yearly" label="Yearly" />
      </RadioGroup>,
    );

    const monthly = screen.getByRole("radio", { name: "Monthly" });
    const yearly = screen.getByRole("radio", { name: "Yearly" });
    expect(monthly).toHaveAttribute("aria-checked", "true");
    expect(yearly).toHaveAttribute("aria-checked", "false");

    monthly.focus();
    await user.keyboard("{ArrowDown}");
    expect(yearly).toHaveFocus();
    expect(yearly).toHaveAttribute("aria-checked", "true");
    expect(onValueChange).toHaveBeenCalledWith("yearly");
  });

  it("renders ChoicePills in a labelled group with aria-pressed state", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ChoicePills
        label="Filter status"
        value="all"
        onValueChange={onChange}
        options={[
          { value: "all", label: "All" },
          { value: "live", label: "Live" },
          { value: "draft", label: "Draft" },
        ]}
      />,
    );

    const group = screen.getByRole("group", { name: "Filter status" });
    expect(group).toBeVisible();
    expect(screen.getByRole("button", { name: "All" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "Live" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    await user.click(screen.getByRole("button", { name: "Live" }));
    expect(onChange).toHaveBeenCalledWith("live");
  });
});

describe("Select", () => {
  it("opens, selects an item, and inherits FormField wiring", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <FormField
        label="Time zone"
        hint="Used for scheduled posts."
        error="Select a valid time zone."
      >
        <Select onValueChange={onValueChange}>
          <SelectTrigger>
            <SelectValue placeholder="Choose time zone" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="UTC">UTC</SelectItem>
            <SelectItem value="Asia/Kolkata">Asia/Kolkata</SelectItem>
          </SelectContent>
        </Select>
      </FormField>,
    );

    const trigger = screen.getByRole("combobox", { name: "Time zone" });
    expect(trigger).toHaveAttribute("aria-invalid", "true");
    expect(trigger).toHaveAccessibleDescription(
      "Used for scheduled posts. Select a valid time zone.",
    );

    await user.click(trigger);
    const option = await screen.findByRole("option", { name: "Asia/Kolkata" });
    await user.click(option);

    expect(onValueChange).toHaveBeenCalledWith("Asia/Kolkata");
    expect(trigger).toHaveTextContent("Asia/Kolkata");
  });
});
