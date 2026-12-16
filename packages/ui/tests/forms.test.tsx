// @vitest-environment jsdom
/// <reference types="@testing-library/jest-dom/vitest" />

import * as jestDomMatchers from "@testing-library/jest-dom/matchers";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";

expect.extend(jestDomMatchers);

import { MagnifyingGlass, UiIcon } from "../icons";
import { FormField, Input, Label, PasswordInput, Textarea } from "../index";

/**
 * Behaviors under test (Slice 2 — Label, Input, PasswordInput, Textarea, FormField):
 * 1. `FormField` wires `htmlFor`, `aria-describedby` (combining hint and error IDs),
 *    and `aria-invalid` to wrapped `Input`/`Textarea` via context AND via render prop.
 * 2. `PasswordInput` toggles between masked (`password`) and unmasked (`text`)
 *    when caller-supplied `showLabel` and `hideLabel` props are provided, updating
 *    `aria-pressed` and accessible button name without hardcoded English copy.
 * 3. `Input` supports an optional decorative `leadingIcon` and disabled state.
 * 4. `Textarea` associates with `Label` and preserves multi-line user input.
 *
 * Skipped checklist items from testing SKILL.md:
 * - Backend validation, database, and permission checks do not apply to pure
 *   form-control primitives.
 */

afterEach(() => {
  cleanup();
});

describe("FormField, Input, and Textarea", () => {
  it("associates label, hint, and error with Input via context", async () => {
    const user = userEvent.setup();
    render(
      <FormField
        label="Display name"
        hint="Shown at the top of your page."
        error="Enter at least 2 characters."
      >
        <Input type="text" />
      </FormField>,
    );

    const input = screen.getByLabelText("Display name");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription(
      "Shown at the top of your page. Enter at least 2 characters.",
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter at least 2 characters.",
    );

    await user.type(input, "Meera");
    expect(input).toHaveValue("Meera");
  });

  it("supports render-prop FormField wiring with Textarea", async () => {
    const user = userEvent.setup();
    render(
      <FormField label="Short bio" hint="Up to 160 characters.">
        {({ id, describedBy, invalid }) => (
          <Textarea
            id={id}
            aria-describedby={describedBy}
            aria-invalid={invalid ? "true" : undefined}
          />
        )}
      </FormField>,
    );

    const textarea = screen.getByLabelText("Short bio");
    expect(textarea.tagName).toBe("TEXTAREA");
    expect(textarea).not.toHaveAttribute("aria-invalid", "true");
    expect(textarea).toHaveAccessibleDescription("Up to 160 characters.");

    await user.type(textarea, "Writer and designer");
    expect(textarea).toHaveValue("Writer and designer");
  });

  it("supports standalone Label + Input with leadingIcon and disabled state", () => {
    render(
      <div>
        <Label htmlFor="search-box">Search</Label>
        <Input
          id="search-box"
          disabled
          leadingIcon={<UiIcon icon={MagnifyingGlass} size={16} />}
        />
      </div>,
    );

    const input = screen.getByLabelText("Search");
    expect(input).toBeDisabled();
  });
});

describe("PasswordInput", () => {
  it("toggles visibility using caller-supplied showLabel and hideLabel", async () => {
    const user = userEvent.setup();
    render(
      <FormField label="Password">
        <PasswordInput showLabel="Show password" hideLabel="Hide password" />
      </FormField>,
    );

    const input = screen.getByLabelText("Password");
    expect(input).toHaveAttribute("type", "password");

    const toggle = screen.getByRole("button", { name: "Show password" });
    expect(toggle).toHaveAttribute("aria-pressed", "false");

    await user.click(toggle);
    expect(input).toHaveAttribute("type", "text");
    const hideToggle = screen.getByRole("button", { name: "Hide password" });
    expect(hideToggle).toHaveAttribute("aria-pressed", "true");

    await user.click(hideToggle);
    expect(input).toHaveAttribute("type", "password");
  });

  it("omits visibility toggle when showLabel or hideLabel is not provided", () => {
    render(
      <FormField label="Passphrase">
        <PasswordInput />
      </FormField>,
    );

    expect(screen.getByLabelText("Passphrase")).toHaveAttribute(
      "type",
      "password",
    );
    expect(screen.queryByRole("button")).toBeNull();
  });
});
