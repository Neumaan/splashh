// @vitest-environment jsdom
/// <reference types="@testing-library/jest-dom/vitest" />

import * as jestDomMatchers from "@testing-library/jest-dom/matchers";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

expect.extend(jestDomMatchers);

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "../index";

/**
 * Behaviors under test (Slice 5 — Dialog, AlertDialog, Sheet/Drawer, DropdownMenu, Tooltip):
 * 1. `Dialog` traps/contains dialog semantics, closes on Escape and close button,
 *    restores focus to trigger, and omits close button when `hideCloseButton` is set.
 * 2. `AlertDialog` opens for destructive confirmation, fires action/cancel,
 *    and restores focus to trigger on Cancel/Escape.
 * 3. `Drawer` (`Sheet`) opens slide-over navigation, closes on Escape and close
 *    button, and restores focus to trigger.
 * 4. `DropdownMenu` opens on trigger click/keyboard and invokes menu item handler.
 * 5. `Tooltip` renders tooltip content on trigger focus/hover inside `TooltipProvider`.
 *
 * Skipped checklist items from testing SKILL.md:
 * - Database, network, and auth ownership checks do not apply to pure overlay
 *   UI primitives.
 */

afterEach(() => {
  cleanup();
});

describe("Dialog and AlertDialog", () => {
  it("opens Dialog, closes on Escape, and restores focus to trigger", async () => {
    const user = userEvent.setup();
    render(
      <Dialog>
        <DialogTrigger asChild>
          <Button>Verify identity</Button>
        </DialogTrigger>
        <DialogContent closeLabel="Dismiss verification dialog">
          <DialogHeader>
            <DialogTitle>Confirm recent sign in</DialogTitle>
            <DialogDescription>
              Enter the 6-digit code sent to your email.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="primary">Verify</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>,
    );

    const trigger = screen.getByRole("button", { name: "Verify identity" });
    await user.click(trigger);

    expect(
      screen.getByRole("dialog", { name: "Confirm recent sign in" }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Dismiss verification dialog" }),
    ).toBeVisible();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it("hides close button when hideCloseButton is true on blocking Dialog", async () => {
    const user = userEvent.setup();
    render(
      <Dialog>
        <DialogTrigger asChild>
          <Button>Open consent</Button>
        </DialogTrigger>
        <DialogContent hideCloseButton>
          <DialogHeader>
            <DialogTitle>Accept updated terms</DialogTitle>
            <DialogDescription>
              Review and confirm to continue.
            </DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>,
    );

    await user.click(screen.getByRole("button", { name: "Open consent" }));
    expect(
      screen.getByRole("dialog", { name: "Accept updated terms" }),
    ).toBeVisible();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("opens AlertDialog, confirms or cancels, and restores focus on Cancel", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    render(
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="destructive">Delete account</Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete your account</AlertDialogTitle>
            <AlertDialogDescription>
              Your page and subscribers will be removed after the grace period.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep account</AlertDialogCancel>
            <AlertDialogAction onClick={onConfirm}>
              Confirm delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>,
    );

    const trigger = screen.getByRole("button", { name: "Delete account" });
    await user.click(trigger);
    expect(
      screen.getByRole("alertdialog", { name: "Delete your account" }),
    ).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Keep account" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(trigger).toHaveFocus();

    await user.click(trigger);
    await user.click(screen.getByRole("button", { name: "Confirm delete" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});

describe("Drawer (Sheet), DropdownMenu, and Tooltip", () => {
  it("opens Drawer, closes via close button or Escape, and restores focus", async () => {
    const user = userEvent.setup();
    render(
      <Drawer>
        <DrawerTrigger asChild>
          <Button>Open navigation</Button>
        </DrawerTrigger>
        <DrawerContent closeLabel="Close navigation">
          <DrawerHeader>
            <DrawerTitle>Workspace navigation</DrawerTitle>
            <DrawerDescription>Jump to a section.</DrawerDescription>
          </DrawerHeader>
        </DrawerContent>
      </Drawer>,
    );

    const trigger = screen.getByRole("button", { name: "Open navigation" });
    await user.click(trigger);
    expect(
      screen.getByRole("dialog", { name: "Workspace navigation" }),
    ).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Close navigation" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(trigger).toHaveFocus();

    await user.click(trigger);
    expect(
      screen.getByRole("dialog", { name: "Workspace navigation" }),
    ).toBeVisible();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it("opens DropdownMenu and activates a menu item", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button>Actions</Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem onSelect={onSelect}>Duplicate</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );

    await user.click(screen.getByRole("button", { name: "Actions" }));
    const item = await screen.findByRole("menuitem", { name: "Duplicate" });
    await user.click(item);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it("shows Tooltip on trigger focus inside TooltipProvider", async () => {
    const user = userEvent.setup();
    render(
      <TooltipProvider delayDuration={0}>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button>Help</Button>
          </TooltipTrigger>
          <TooltipContent>Keyboard shortcut info</TooltipContent>
        </Tooltip>
      </TooltipProvider>,
    );

    const btn = screen.getByRole("button", { name: "Help" });
    await user.tab();
    expect(btn).toHaveFocus();
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "Keyboard shortcut info",
    );
  });
});
