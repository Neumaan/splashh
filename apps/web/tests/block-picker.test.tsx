// @vitest-environment jsdom
/// <reference types="@testing-library/jest-dom/vitest" />
import * as jestDomMatchers from "@testing-library/jest-dom/matchers";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { BlockPicker } from "../src/editor/block-picker";
import { listRegisteredBlockTypes } from "../src/editor/block-registry";
import { WebI18nProvider } from "../src/lib/i18n";

expect.extend(jestDomMatchers);

afterEach(() => {
  cleanup();
});

const EXPECTED_LABELS = [
  "Link",
  "Header",
  "Text",
  "Divider",
  "Image",
  "Social icons",
  "Video",
  "Music",
];

function renderPicker() {
  const onAdd = vi.fn();
  render(
    <WebI18nProvider>
      <BlockPicker blockCount={0} readOnly={false} onAdd={onAdd} />
    </WebI18nProvider>,
  );
  return { onAdd };
}

describe("BlockPicker growth boundaries (D229, T06.09)", () => {
  it("renders only the registry-driven core types and no growth slots", () => {
    renderPicker();
    const picker = screen.getByRole("group", { name: "Add a block" });
    const buttons = within(picker).getAllByRole("button");
    expect(buttons.map((button) => button.textContent)).toEqual(
      EXPECTED_LABELS,
    );
    expect(buttons).toHaveLength(listRegisteredBlockTypes().length);
    for (const name of [/contact/i, /newsletter/i, /quiz/i, /booking/i]) {
      expect(
        within(picker).queryByRole("button", { name }),
      ).not.toBeInTheDocument();
    }
  });

  it("passes each registered type to the add command", async () => {
    const user = userEvent.setup();
    const { onAdd } = renderPicker();
    const picker = screen.getByRole("group", { name: "Add a block" });
    const registered = listRegisteredBlockTypes();
    for (const [index, label] of EXPECTED_LABELS.entries()) {
      await user.click(within(picker).getByRole("button", { name: label }));
      expect(onAdd).toHaveBeenLastCalledWith(registered[index]);
    }
  });
});
