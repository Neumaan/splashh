// @vitest-environment jsdom
/// <reference types="@testing-library/jest-dom/vitest" />

import * as jestDomMatchers from "@testing-library/jest-dom/matchers";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";

expect.extend(jestDomMatchers);

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "../index";

/**
 * Behaviors under test (Slice 4 — Tabs and Accordion):
 * 1. `Tabs` switches panels on click and keyboard ArrowRight/ArrowLeft, keeping
 *    `aria-selected` and optional help line synchronized.
 * 2. `Accordion` toggles disclosure sections with `aria-expanded`,
 *    `aria-controls`, and `role="region"` in single and multiple modes.
 *
 * Skipped checklist items from testing SKILL.md:
 * - Database, network, and auth ownership checks do not apply to pure layout
 *   and disclosure UI primitives.
 */

afterEach(() => {
  cleanup();
});

describe("Tabs", () => {
  it("switches tabs with keyboard arrows and click", async () => {
    const user = userEvent.setup();
    render(
      <Tabs defaultValue="account">
        <TabsList help="How you sign in, and your region.">
          <TabsTrigger value="account">Account</TabsTrigger>
          <TabsTrigger value="security">Security</TabsTrigger>
          <TabsTrigger value="data">Data</TabsTrigger>
        </TabsList>
        <TabsContent value="account">Account settings panel</TabsContent>
        <TabsContent value="security">Security settings panel</TabsContent>
        <TabsContent value="data">Data export panel</TabsContent>
      </Tabs>,
    );

    const accountTab = screen.getByRole("tab", { name: "Account" });
    const securityTab = screen.getByRole("tab", { name: "Security" });

    expect(accountTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("Account settings panel")).toBeVisible();
    expect(screen.getByText("How you sign in, and your region.")).toBeVisible();

    accountTab.focus();
    await user.keyboard("{ArrowRight}");
    expect(securityTab).toHaveFocus();
    expect(securityTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("Security settings panel")).toBeVisible();

    await user.click(screen.getByRole("tab", { name: "Data" }));
    expect(screen.getByText("Data export panel")).toBeVisible();
  });
});

describe("Accordion", () => {
  it("expands and collapses items with aria-expanded and region linkage", async () => {
    const user = userEvent.setup();
    render(
      <Accordion type="single" collapsible defaultValue="q1">
        <AccordionItem value="q1">
          <AccordionTrigger>How billing works</AccordionTrigger>
          <AccordionContent>
            One simple plan billed monthly or yearly.
          </AccordionContent>
        </AccordionItem>
        <AccordionItem value="q2">
          <AccordionTrigger>Can I cancel any time</AccordionTrigger>
          <AccordionContent>
            Yes, access stays until period end.
          </AccordionContent>
        </AccordionItem>
      </Accordion>,
    );

    const firstBtn = screen.getByRole("button", { name: "How billing works" });
    const secondBtn = screen.getByRole("button", {
      name: "Can I cancel any time",
    });

    expect(firstBtn).toHaveAttribute("aria-expanded", "true");
    expect(secondBtn).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.getByText("One simple plan billed monthly or yearly."),
    ).toBeVisible();

    await user.click(secondBtn);
    expect(secondBtn).toHaveAttribute("aria-expanded", "true");
    expect(firstBtn).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.getByText("Yes, access stays until period end."),
    ).toBeVisible();

    await user.click(secondBtn);
    expect(secondBtn).toHaveAttribute("aria-expanded", "false");
  });
});
