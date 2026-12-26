// @vitest-environment jsdom
/// <reference types="@testing-library/jest-dom/vitest" />
/**
 * Behaviors under test - Link block fields (T06.05, D235):
 *
 * 1. Title and destination are required, validate the shared four-scheme
 *    destination contract (https, http, mailto, tel), and malformed or partial
 *    input stays visible through pending staged input without changing data.
 * 2. A curated Phosphor icon or a ready uploaded thumbnail is the only visual
 *    and they stay mutually exclusive; the selected visual is shown.
 * 3. Highlight and Open in new tab default off; Open in new tab is offered
 *    only for web destinations and clears when the destination leaves web.
 * 4. Read-only mode disables every control and emits no updates.
 */
import * as jestDomMatchers from "@testing-library/jest-dom/matchers";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState, type ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

expect.extend(jestDomMatchers);

import { LinkFields, type LinkFieldsProps } from "../src/editor/link-fields";
import {
  mergePendingInput,
  type PendingInputEntry,
} from "../src/editor/working-copy";
import { WebI18nProvider } from "../src/lib/i18n";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const BLOCK_ID = "11111111-1111-4111-8111-111111111111";
const THUMBNAIL_ID = "22222222-2222-4222-8222-222222222222";
const WEB_DESTINATION = "https://example.com/portfolio";
const REQUIRED_MESSAGE = "This field is required.";
const INVALID_URL_MESSAGE =
  "Enter a valid http(s) link, single-recipient mailto: address, or normalized tel:+ destination.";

interface HarnessProps {
  readonly initialData?: LinkFieldsProps["block"]["data"];
  readonly initialPending?: readonly PendingInputEntry[];
  readonly readOnly?: boolean;
  readonly safetyStatus?: LinkFieldsProps["safetyStatus"];
  readonly safetyChecking?: LinkFieldsProps["safetyChecking"];
  readonly onSubmitAppeal?: LinkFieldsProps["onSubmitAppeal"];
  readonly onUpdateData?: LinkFieldsProps["onUpdateData"];
  readonly onStagePending?: LinkFieldsProps["onStagePending"];
  readonly onClearPending?: LinkFieldsProps["onClearPending"];
}

function Harness({
  initialData,
  initialPending,
  readOnly = false,
  safetyStatus,
  safetyChecking,
  onSubmitAppeal,
  onUpdateData,
  onStagePending,
  onClearPending,
}: HarnessProps): ReactElement {
  const [data, setData] = useState<LinkFieldsProps["block"]["data"]>(
    initialData ?? {},
  );
  const [pending, setPending] = useState<readonly PendingInputEntry[]>(
    initialPending ?? [],
  );

  const handleUpdate: LinkFieldsProps["onUpdateData"] = (
    blockId,
    target,
    nextData,
  ) => {
    onUpdateData?.(blockId, target, nextData);
    setData(nextData);
  };
  const handleStage: LinkFieldsProps["onStagePending"] = (entry) => {
    onStagePending?.(entry);
    setPending((previous) => mergePendingInput(previous, entry));
  };
  const handleClear: LinkFieldsProps["onClearPending"] = (blockId, field) => {
    onClearPending?.(blockId, field);
    setPending((previous) =>
      field === undefined
        ? previous.filter((entry) => entry.blockId !== blockId)
        : previous.filter(
            (entry) => entry.blockId !== blockId || entry.field !== field,
          ),
    );
  };

  return (
    <WebI18nProvider>
      <LinkFields
        block={{ id: BLOCK_ID, data }}
        pending={pending}
        readOnly={readOnly}
        safetyStatus={safetyStatus}
        safetyChecking={safetyChecking}
        onSubmitAppeal={onSubmitAppeal}
        onUpdateData={handleUpdate}
        onStagePending={handleStage}
        onClearPending={handleClear}
      />
    </WebI18nProvider>
  );
}

function renderFields(props: HarnessProps = {}) {
  const user = userEvent.setup();
  render(<Harness {...props} />);
  return { user };
}

describe("LinkFields", () => {
  it("accepts every shared destination scheme and stores the trimmed value", async () => {
    const accepted = [
      "https://example.com/portfolio",
      "http://example.com",
      "mailto:hello@example.com",
      "tel:+15551234567",
    ];
    for (const destination of accepted) {
      const onUpdateData = vi.fn();
      const onClearPending = vi.fn();
      const { user } = renderFields({
        initialData: {
          title: "Portfolio",
          destination: "mailto:old@example.com",
        },
        onUpdateData,
        onClearPending,
      });
      const input = screen.getByLabelText("Destination");
      await user.clear(input);
      await user.type(input, destination);
      expect(screen.queryByText(INVALID_URL_MESSAGE)).toBeNull();
      expect(input).toHaveValue(destination);
      const lastCall = onUpdateData.mock.calls.at(-1);
      expect(lastCall?.[0]).toBe(BLOCK_ID);
      expect(lastCall?.[1]).toBe(`${BLOCK_ID}:destination`);
      expect(lastCall?.[2]).toMatchObject({ destination });
      expect(onClearPending).toHaveBeenCalledWith(BLOCK_ID, "destination");
      cleanup();
    }
  });

  it("reports malformed destinations and keeps partial input in the local buffer", async () => {
    const rejected = [
      "ftp://example.com",
      "https://user:password@example.com",
      "mailto:one@example.com,two@example.com",
      "mailto:one@example.com?subject=hello",
      "tel:5551234567",
      "tel:+123456",
      "tel:+1234567890123456",
      "not a destination",
    ];
    for (const raw of rejected) {
      const onUpdateData = vi.fn();
      const onStagePending = vi.fn();
      renderFields({
        initialData: { title: "Portfolio", destination: WEB_DESTINATION },
        onUpdateData,
        onStagePending,
      });
      const input = screen.getByLabelText("Destination");
      fireEvent.change(input, { target: { value: raw } });
      expect(screen.getByRole("alert")).toHaveTextContent(INVALID_URL_MESSAGE);
      expect(input).toHaveValue(raw);
      expect(onStagePending).toHaveBeenLastCalledWith({
        blockId: BLOCK_ID,
        field: "destination",
        value: raw,
      });
      expect(onUpdateData).not.toHaveBeenCalled();
      cleanup();
    }

    const onUpdateData = vi.fn();
    const { user } = renderFields({
      initialData: { title: "Portfolio", destination: WEB_DESTINATION },
      onUpdateData,
    });
    const input = screen.getByLabelText("Destination");
    await user.clear(input);
    await user.type(input, "htt");
    expect(input).toHaveValue("htt");
    expect(screen.getByRole("alert")).toHaveTextContent(INVALID_URL_MESSAGE);
    expect(onUpdateData).not.toHaveBeenCalled();
    await user.type(input, "ps://example.org");
    expect(input).toHaveValue("https://example.org");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(onUpdateData.mock.calls.at(-1)?.[2]).toMatchObject({
      destination: "https://example.org",
    });
  });

  it("requires title and destination and stages empty required input", async () => {
    const onStagePending = vi.fn();
    const onUpdateData = vi.fn();
    const { user } = renderFields({
      initialData: { title: "Portfolio", destination: WEB_DESTINATION },
      onStagePending,
      onUpdateData,
    });
    await user.clear(screen.getByLabelText("Title"));
    expect(screen.getAllByRole("alert")[0]).toHaveTextContent(REQUIRED_MESSAGE);
    expect(onStagePending).toHaveBeenLastCalledWith({
      blockId: BLOCK_ID,
      field: "title",
      value: "",
    });
    await user.clear(screen.getByLabelText("Destination"));
    expect(
      screen
        .getAllByRole("alert")
        .some((alert) => alert.textContent.includes(REQUIRED_MESSAGE)),
    ).toBe(true);
    expect(onStagePending).toHaveBeenLastCalledWith({
      blockId: BLOCK_ID,
      field: "destination",
      value: "",
    });
    expect(onUpdateData).not.toHaveBeenCalled();
  });

  it("defaults Highlight and Open in new tab off and offers new tab only for web links", async () => {
    const onUpdateData = vi.fn();
    const { user } = renderFields({
      initialData: { title: "Portfolio", destination: WEB_DESTINATION },
      onUpdateData,
    });
    const highlight = screen.getByRole("switch", { name: "Highlight" });
    const newTab = screen.getByRole("switch", { name: "Open in new tab" });
    expect(highlight).toHaveAttribute("aria-checked", "false");
    expect(newTab).toHaveAttribute("aria-checked", "false");

    await user.click(highlight);
    expect(highlight).toHaveAttribute("aria-checked", "true");
    expect(onUpdateData.mock.calls.at(-1)?.[2]).toMatchObject({
      highlight: true,
    });
    await user.click(newTab);
    expect(newTab).toHaveAttribute("aria-checked", "true");
    expect(onUpdateData.mock.calls.at(-1)?.[2]).toMatchObject({
      openInNewTab: true,
    });
    cleanup();

    for (const destination of [
      "mailto:hello@example.com",
      "tel:+15551234567",
    ]) {
      renderFields({
        initialData: { title: "Contact", destination },
      });
      expect(
        screen.queryByRole("switch", { name: "Open in new tab" }),
      ).toBeNull();
      expect(
        screen.getByText("Open in new tab is offered only for web links."),
      ).toBeInTheDocument();
      cleanup();
    }
  });

  it("clears Open in new tab when the destination changes from web to email", async () => {
    const onUpdateData = vi.fn();
    const { user } = renderFields({
      initialData: {
        title: "Portfolio",
        destination: WEB_DESTINATION,
        openInNewTab: true,
      },
      onUpdateData,
    });
    const input = screen.getByLabelText("Destination");
    await user.clear(input);
    await user.type(input, "mailto:hello@example.com");
    expect(
      screen.queryByRole("switch", { name: "Open in new tab" }),
    ).toBeNull();
    expect(onUpdateData.mock.calls.at(-1)?.[2]).toMatchObject({
      destination: "mailto:hello@example.com",
      openInNewTab: false,
    });
  });

  it("keeps the curated icon and ready thumbnail exclusive and shows the selected visual", async () => {
    const onUpdateData = vi.fn();
    const onClearPending = vi.fn();
    const { user } = renderFields({
      initialData: { title: "Portfolio", destination: WEB_DESTINATION },
      onUpdateData,
      onClearPending,
    });

    expect(screen.queryByRole("status")).toBeNull();
    const visualGroup = screen.getByRole("group", { name: "Visual" });
    expect(
      within(visualGroup).getByRole("button", { name: "None" }),
    ).toHaveAttribute("aria-pressed", "true");

    await user.click(within(visualGroup).getByRole("button", { name: "Icon" }));
    expect(onUpdateData).toHaveBeenLastCalledWith(
      BLOCK_ID,
      `${BLOCK_ID}:visual`,
      expect.objectContaining({
        icon: "link",
        thumbnailAssetId: undefined,
      }),
    );
    const iconGroup = screen.getByRole("group", { name: "Icon" });
    const globe = within(iconGroup).getByRole("button", { name: "Globe" });
    await user.click(globe);
    expect(globe).toHaveAttribute("aria-pressed", "true");
    expect(onUpdateData.mock.calls.at(-1)?.[2]).toMatchObject({
      icon: "globe",
    });
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Selected visual");
    expect(status).toHaveTextContent("Globe icon");
    expect(status.querySelector("svg")).not.toBeNull();
    expect(screen.queryByLabelText("Thumbnail asset ID")).toBeNull();

    await user.click(
      within(visualGroup).getByRole("button", { name: "Thumbnail" }),
    );
    expect(onClearPending).toHaveBeenCalledWith(BLOCK_ID, "icon");
    expect(onUpdateData).toHaveBeenLastCalledWith(
      BLOCK_ID,
      `${BLOCK_ID}:visual`,
      expect.objectContaining({
        icon: undefined,
        thumbnailAssetId: undefined,
      }),
    );
    expect(screen.queryByRole("group", { name: "Icon" })).toBeNull();
    const thumbnailInput = screen.getByLabelText("Thumbnail asset ID");

    await user.type(thumbnailInput, "not-a-uuid");
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a valid UUID.");
    expect(thumbnailInput).toHaveValue("not-a-uuid");
    expect(screen.getByRole("status")).toHaveTextContent(
      "No visual chosen yet.",
    );
    await user.clear(thumbnailInput);
    await user.type(thumbnailInput, THUMBNAIL_ID);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(onClearPending).toHaveBeenCalledWith(BLOCK_ID, "thumbnailAssetId");
    expect(onUpdateData.mock.calls.at(-1)?.[2]).toMatchObject({
      thumbnailAssetId: THUMBNAIL_ID,
      icon: undefined,
    });
    expect(screen.getByRole("status")).toHaveTextContent(
      `Thumbnail ${THUMBNAIL_ID}`,
    );

    await user.click(within(visualGroup).getByRole("button", { name: "Icon" }));
    expect(screen.queryByLabelText("Thumbnail asset ID")).toBeNull();
    expect(onUpdateData).toHaveBeenLastCalledWith(
      BLOCK_ID,
      `${BLOCK_ID}:visual`,
      expect.objectContaining({
        icon: "link",
        thumbnailAssetId: undefined,
      }),
    );

    await user.click(within(visualGroup).getByRole("button", { name: "None" }));
    expect(screen.queryByRole("status")).toBeNull();
    expect(
      within(visualGroup).getByRole("button", { name: "None" }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("renders an existing icon selection and disables every control in read-only mode", async () => {
    const onUpdateData = vi.fn();
    const onStagePending = vi.fn();
    const onClearPending = vi.fn();
    const { user } = renderFields({
      initialData: {
        title: "Portfolio",
        destination: WEB_DESTINATION,
        icon: "globe",
        highlight: true,
      },
      readOnly: true,
      onUpdateData,
      onStagePending,
      onClearPending,
    });

    expect(screen.getByLabelText("Title")).toBeDisabled();
    expect(screen.getByLabelText("Destination")).toBeDisabled();
    expect(screen.getByRole("switch", { name: "Highlight" })).toBeDisabled();
    expect(
      screen.getByRole("switch", { name: "Open in new tab" }),
    ).toBeDisabled();
    const visualGroup = screen.getByRole("group", { name: "Visual" });
    for (const button of within(visualGroup).getAllByRole("button")) {
      expect(button).toBeDisabled();
    }
    const iconGroup = screen.getByRole("group", { name: "Icon" });
    for (const button of within(iconGroup).getAllByRole("button")) {
      expect(button).toBeDisabled();
    }
    expect(
      within(iconGroup).getByRole("button", { name: "Globe" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("status")).toHaveTextContent("Globe icon");

    await user.click(screen.getByRole("switch", { name: "Highlight" }));
    await user.click(within(visualGroup).getByRole("button", { name: "None" }));
    expect(onUpdateData).not.toHaveBeenCalled();
    expect(onStagePending).not.toHaveBeenCalled();
    expect(onClearPending).not.toHaveBeenCalled();
  });

  it("renders inline safety statuses (checking, safe, unknown) accessibly", () => {
    render(
      <Harness
        initialData={{ title: "Site", destination: WEB_DESTINATION }}
        safetyChecking
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "Checking link safety...",
    );

    cleanup();
    render(
      <Harness
        initialData={{ title: "Site", destination: WEB_DESTINATION }}
        safetyStatus={{
          destination: WEB_DESTINATION,
          status: "safe",
          reasonCode: null,
          flagId: null,
          checkedAt: "2026-12-25T10:00:00.000Z",
          expiresAt: "2026-12-26T10:00:00.000Z",
          appeal: null,
        }}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Link verified safe.");

    cleanup();
    render(
      <Harness
        initialData={{ title: "Site", destination: WEB_DESTINATION }}
        safetyStatus={{
          destination: WEB_DESTINATION,
          status: "unknown",
          reasonCode: null,
          flagId: null,
          checkedAt: null,
          expiresAt: null,
          appeal: null,
        }}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "Safety check pending or unavailable.",
    );
  });

  it("shows a plain-words block reason and lets creators submit an appeal accessibly", async () => {
    const onSubmitAppeal = vi.fn().mockResolvedValue(undefined);
    const FLAG_ID = "33333333-3333-4333-8333-333333333333";
    const { user } = renderFields({
      initialData: { title: "Shop", destination: WEB_DESTINATION },
      onSubmitAppeal,
      safetyStatus: {
        destination: WEB_DESTINATION,
        status: "blocked",
        reasonCode: "phishing",
        flagId: FLAG_ID,
        checkedAt: "2026-12-25T10:00:00.000Z",
        expiresAt: null,
        appeal: null,
      },
    });

    expect(screen.getByRole("status")).toHaveTextContent(
      "This link appears to point to a deceptive or phishing site.",
    );
    await user.click(screen.getByRole("button", { name: "Appeal block" }));
    await user.click(screen.getByRole("button", { name: "Submit appeal" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter a brief explanation before submitting an appeal.",
    );
    expect(onSubmitAppeal).not.toHaveBeenCalled();

    const noteInput = screen.getByLabelText("Why should this link be allowed?");
    await user.type(noteInput, "This is my official portfolio site.");
    await user.click(screen.getByRole("button", { name: "Submit appeal" }));
    expect(onSubmitAppeal).toHaveBeenCalledWith({
      blockId: BLOCK_ID,
      destination: WEB_DESTINATION,
      flagId: FLAG_ID,
      note: "This is my official portfolio site.",
    });
  });

  it("disables appeal actions in read-only mode and displays pending appeal status", () => {
    render(
      <Harness
        initialData={{ title: "Shop", destination: WEB_DESTINATION }}
        readOnly
        onSubmitAppeal={vi.fn()}
        safetyStatus={{
          destination: WEB_DESTINATION,
          status: "blocked",
          reasonCode: "malware",
          flagId: "33333333-3333-4333-8333-333333333333",
          checkedAt: "2026-12-25T10:00:00.000Z",
          expiresAt: null,
          appeal: {
            id: "44444444-4444-4444-8444-444444444444",
            status: "pending",
            decisionReason: null,
            createdAt: "2026-12-25T10:05:00.000Z",
            reviewedAt: null,
          },
        }}
      />,
    );

    expect(screen.getByRole("status")).toHaveTextContent(
      "Appeal pending review.",
    );
    expect(
      screen.queryByRole("button", { name: "Appeal block" }),
    ).not.toBeInTheDocument();
  });
});
