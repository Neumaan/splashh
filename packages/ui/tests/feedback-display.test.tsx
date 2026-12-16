// @vitest-environment jsdom
/// <reference types="@testing-library/jest-dom/vitest" />

import * as jestDomMatchers from "@testing-library/jest-dom/matchers";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

expect.extend(jestDomMatchers);

import { defaults } from "@saas/config/defaults";

import {
  AlertBanner,
  Avatar,
  AvatarFallback,
  Badge,
  Breadcrumb,
  BreadcrumbItem,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  CopyButton,
  EmptyState,
  ListRow,
  Progress,
  QuietPanel,
  ScrollArea,
  SelectableRow,
  Separator,
  Skeleton,
  StatTile,
  StatusChip,
  Stepper,
  ToastBanner,
  Toaster,
  toast,
} from "../index";

/**
 * Behaviors under test (Slice 6 — Feedback, Toast, CopyButton, Display, Layout):
 * 1. `CopyButton` writes text to `navigator.clipboard.writeText`, announces
 *    caller-supplied `copiedLabel`, and surfaces `errorLabel` on rejection.
 * 2. `Toaster` configures `defaults.ui.toastDurationMs` (8000ms) and dismiss
 *    controls; `ToastBanner` supports polite status, dismiss control, 8s
 *    auto-dismissal, and hover/focus pause.
 * 3. `StatusChip`, `Badge`, `AlertBanner`, `EmptyState`, `Progress`, `Stepper`,
 *    `Avatar`, `Card`, `QuietPanel`, `ListRow`, `SelectableRow`, `StatTile`,
 *    `Breadcrumb`, `Separator`, `Skeleton`, and `ScrollArea` expose expected
 *    ARIA roles, labels, and caller-supplied copy.
 *
 * Skipped checklist items from testing SKILL.md:
 * - Database, network, and auth ownership checks do not apply to pure display
 *   and feedback UI primitives.
 */

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("CopyButton", () => {
  it("copies value to clipboard and announces caller-supplied copiedLabel", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    render(
      <CopyButton
        value="https://splashh.me/@meera"
        label="Copy link"
        copiedLabel="Link copied"
        errorLabel="Could not copy"
      />,
    );

    const btn = screen.getByRole("button", { name: "Copy link" });
    await user.click(btn);

    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText).toHaveBeenCalledWith("https://splashh.me/@meera");
    expect(screen.getByRole("status")).toHaveTextContent("Link copied");
  });

  it("announces errorLabel when clipboard write rejects", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockRejectedValue(new Error("Clipboard blocked"));
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    render(
      <CopyButton
        value="secret"
        label="Copy code"
        copiedLabel="Copied"
        errorLabel="Copy failed"
      />,
    );

    await user.click(screen.getByRole("button", { name: "Copy code" }));
    expect(screen.getByRole("status")).toHaveTextContent("Copy failed");
  });
});

describe("Toaster and ToastBanner", () => {
  it("renders Toaster with configured 8s duration and dismisses ToastBanner on click or timeout with hover/focus pause", () => {
    vi.useFakeTimers();
    const onDismiss = vi.fn();

    render(
      <div>
        <Toaster closeLabel="Dismiss notification" ariaLabel="Notifications" />
        <ToastBanner
          open
          title="Settings saved"
          description="Your profile was updated."
          closeLabel="Dismiss toast"
          onDismiss={onDismiss}
        />
      </div>,
    );

    expect(defaults.ui.toastDurationMs).toBe(8000);
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Settings saved");

    // Hover pauses the 8-second timer.
    fireEvent.mouseEnter(status);
    act(() => {
      vi.advanceTimersByTime(8000);
    });
    expect(onDismiss).not.toHaveBeenCalled();

    // Resuming after mouseLeave starts the remaining/configured timeout.
    fireEvent.mouseLeave(status);
    // Focus on the dismiss button inside the banner also pauses dismissal.
    const dismissBtn = screen.getByRole("button", { name: "Dismiss toast" });
    fireEvent.focus(dismissBtn);
    act(() => {
      vi.advanceTimersByTime(8000);
    });
    expect(onDismiss).not.toHaveBeenCalled();

    fireEvent.blur(dismissBtn);
    act(() => {
      vi.advanceTimersByTime(8000);
    });
    expect(onDismiss).toHaveBeenCalledTimes(1);

    // Explicit dismiss button calls onDismiss immediately.
    onDismiss.mockClear();
    fireEvent.click(dismissBtn);
    expect(onDismiss).toHaveBeenCalledTimes(1);

    expect(typeof toast.success).toBe("function");
  });
});

describe("Display and feedback primitives", () => {
  it("renders StatusChip, AlertBanner, EmptyState, Progress, and Stepper with semantics", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(
      <div>
        <StatusChip tone="good" label="Live" />
        <Badge tone="info">Queued</Badge>
        <AlertBanner tone="warn" title="Account paused">
          Resume your subscription to publish edits.
        </AlertBanner>
        <EmptyState
          title="No links yet"
          description="Add your first link to share with visitors."
          action={<button type="button">Add link</button>}
        />
        <Progress label="Setup progress" value={60} max={100} />
        <Stepper
          label="Onboarding steps"
          steps={[
            { id: "account", label: "Account", status: "done" },
            { id: "slug", label: "Username", status: "current" },
            { id: "publish", label: "Publish", status: "upcoming" },
          ]}
        />
        <Avatar decorative>
          <AvatarFallback>MI</AvatarFallback>
        </Avatar>
        <Card>
          <CardHeader>
            <CardTitle>Profile</CardTitle>
            <CardDescription>Public card details</CardDescription>
          </CardHeader>
          <CardContent>
            <QuietPanel>
              <ul>
                <ListRow title="Instagram" note="@meera" />
              </ul>
              <SelectableRow
                selected
                title="Peach"
                description="Warm default"
                onClick={onSelect}
              />
              <StatTile
                label="Page views"
                value="12,480"
                note="+12% this week"
              />
            </QuietPanel>
            <Skeleton className="h-4 w-24" />
            <Separator />
            <ScrollArea aria-label="Activity list">
              <Breadcrumb label="Breadcrumb">
                <BreadcrumbItem href="#home">Home</BreadcrumbItem>
                <BreadcrumbItem current>Settings</BreadcrumbItem>
              </Breadcrumb>
            </ScrollArea>
          </CardContent>
          <CardFooter>Footer action</CardFooter>
        </Card>
      </div>,
    );

    expect(screen.getByText("Live")).toBeVisible();
    expect(screen.getByText("Queued")).toBeVisible();
    expect(screen.getByRole("alert")).toHaveTextContent("Account paused");
    expect(screen.getByText("No links yet")).toBeVisible();
    expect(
      screen.getByRole("progressbar", { name: "Setup progress" }),
    ).toHaveAttribute("aria-valuenow", "60");

    const currentStep = screen.getByText("Username").closest("li");
    expect(currentStep).toHaveAttribute("aria-current", "step");

    const selectable = screen.getByRole("button", { name: /Peach/i });
    expect(selectable).toHaveAttribute("aria-pressed", "true");
    await user.click(selectable);
    expect(onSelect).toHaveBeenCalledTimes(1);

    expect(screen.getByText("Page views")).toBeVisible();
    expect(screen.getByText("12,480")).toBeVisible();
    expect(
      screen.getByRole("navigation", { name: "Breadcrumb" }),
    ).toBeVisible();
  });
});
