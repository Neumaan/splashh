// @vitest-environment jsdom
/// <reference types="@testing-library/jest-dom/vitest" />
/**
 * Behaviors under test — XState onboarding machine and UI wizard (ACC-03, D199, T05.07):
 *
 * - Hydrating at `theme` resumes directly on the theme step without forcing
 *   slug re-entry.
 * - Skipping `theme` transitions to `links`, and skipping `links` transitions to
 *   `publish`.
 * - `OnboardingPage` renders `Stepper`, validates invalid slugs locally with
 *   `validateSlug` without hitting the API, checks availability via oRPC,
 *   localizes API errors via `parseApiError`, and links to `routes.app.home()`
 *   when completed.
 */
import * as jestDomMatchers from "@testing-library/jest-dom/matchers";
import type { SessionView } from "@saas/api-contract";
import { SLUG_MAX_LENGTH, SLUG_MIN_LENGTH, routes } from "@saas/config/routes";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

expect.extend(jestDomMatchers);
import { createActor } from "xstate";

import { SESSION_QUERY_KEY } from "../src/components/auth-guard";
import { WebI18nProvider } from "../src/lib/i18n";
import { onboardingMachine } from "../src/lib/onboarding-machine";
import enCatalog from "../src/messages/en.json";
import { OnboardingPage } from "../src/pages/onboarding";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function buildSession(overrides: Partial<SessionView> = {}): SessionView {
  return {
    id: "01950000-0000-7000-8000-000000000001",
    email: "asha@example.com",
    name: "Asha",
    role: "creator",
    timezone: "UTC",
    twoFactorEnabled: false,
    hasPassword: true,
    linkedProviders: ["credential"],
    onboardingStep: "slug",
    onboardingCompletedAt: null,
    consentRequired: false,
    deletionScheduledFor: null,
    banned: false,
    banReason: null,
    freshUntil: null,
    ...overrides,
  };
}

function toRecord(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  return Object.fromEntries(Object.entries(value));
}

/** A fresh JSON response per call; bodies may only be read once. */
function respond(json: unknown, status = 200): Response {
  return new Response(JSON.stringify(json), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function renderOnboarding(session: SessionView): void {
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        staleTime: Number.POSITIVE_INFINITY,
      },
    },
  });
  client.setQueryData(SESSION_QUERY_KEY, session);
  render(
    <WebI18nProvider>
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[routes.app.onboarding()]}>
          <OnboardingPage />
        </MemoryRouter>
      </QueryClientProvider>
    </WebI18nProvider>,
  );
}

describe("onboardingMachine (XState)", () => {
  it("hydrates to saved server step and skips optional steps cleanly", () => {
    const actor = createActor(onboardingMachine).start();
    actor.send({ type: "HYDRATE", step: "theme" });
    expect(actor.getSnapshot().context.step).toBe("theme");
    expect(actor.getSnapshot().value).toBe("theme");

    actor.send({ type: "SKIP", next: "links" });
    expect(actor.getSnapshot().context.step).toBe("links");
    expect(actor.getSnapshot().value).toBe("links");

    actor.send({ type: "SKIP", next: "publish" });
    expect(actor.getSnapshot().context.step).toBe("publish");
    expect(actor.getSnapshot().value).toBe("publish");

    actor.send({ type: "ADVANCE", next: "completed" });
    expect(actor.getSnapshot().status).toBe("done");
  });

  it("claims slug and advances from slug to theme", () => {
    const actor = createActor(onboardingMachine).start();
    actor.send({
      type: "CLAIM_SLUG",
      slug: "asha-studio",
      pageId: "01950000-0000-7000-8000-000000000001",
    });
    expect(actor.getSnapshot().context.claimedSlug).toBe("asha-studio");
    expect(actor.getSnapshot().context.step).toBe("theme");
  });
});

describe("OnboardingPage UI", () => {
  it("renders Stepper and validates invalid slug locally without calling the API", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const user = userEvent.setup();
    renderOnboarding(buildSession({ onboardingStep: "slug" }));

    const stepper = screen.getByRole("list", {
      name: enCatalog.onboarding.stepsLabel,
    });
    const currentStepItem = within(stepper)
      .getByText(enCatalog.onboarding.stepSlug)
      .closest("li");
    expect(currentStepItem).toHaveAttribute("aria-current", "step");

    const input = screen.getByLabelText(enCatalog.onboarding.slugLabel);
    await user.type(input, "123");

    const expectedInvalidMessage = enCatalog.slug.invalid
      .replace("{minLength}", String(SLUG_MIN_LENGTH))
      .replace("{maxLength}", String(SLUG_MAX_LENGTH));
    expect(screen.getByText(expectedInvalidMessage)).toBeVisible();
    expect(
      screen.getByRole("button", {
        name: enCatalog.onboarding.slugClaimButton,
      }),
    ).toBeDisabled();
    expect(fetchSpy).not.toHaveBeenCalled();

    await user.clear(input);
    await user.click(input);
    await user.paste("admin");
    expect(screen.getByText(expectedInvalidMessage)).toBeVisible();
    expect(
      screen.getByRole("button", {
        name: enCatalog.onboarding.slugClaimButton,
      }),
    ).toBeDisabled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("checks slug availability and claims title and slug together", async () => {
    const updatedSession = buildSession({ onboardingStep: "theme" });
    const claimBodies: Record<string, unknown>[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof Request
            ? input.url
            : input.toString();
      if (url.endsWith("/slug/checkAvailability")) {
        return new Response(JSON.stringify({ json: { available: true } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      if (url.endsWith("/onboarding/claimSlug")) {
        const raw = input instanceof Request ? await input.clone().text() : "";
        const parsed: unknown = JSON.parse(raw);
        claimBodies.push(toRecord(toRecord(parsed)["json"]));
        return new Response(
          JSON.stringify({
            json: {
              pageId: "01950000-0000-7000-8000-000000000099",
              slug: "meera-iyer",
              session: updatedSession,
            },
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" },
          },
        );
      }
      return new Response(JSON.stringify({ json: updatedSession }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });

    const user = userEvent.setup();
    renderOnboarding(buildSession({ onboardingStep: "slug" }));

    await user.type(
      screen.getByLabelText(enCatalog.onboarding.titleFieldLabel),
      "Meera's Studio",
    );
    await user.type(
      screen.getByLabelText(enCatalog.onboarding.slugLabel),
      "meera-iyer",
    );

    await waitFor(() => {
      expect(screen.getByText(enCatalog.slug.available)).toBeVisible();
    });
    const claimButton = screen.getByRole("button", {
      name: enCatalog.onboarding.slugClaimButton,
    });
    expect(claimButton).toBeEnabled();

    await user.click(claimButton);

    await waitFor(() => {
      expect(
        screen.getByRole("heading", {
          name: enCatalog.onboarding.themeHeading,
        }),
      ).toBeVisible();
    });
    expect(claimBodies).toHaveLength(1);
    expect(claimBodies[0]).toMatchObject({
      title: "Meera's Studio",
      slug: "meera-iyer",
    });
  });

  it("requires a page title before claiming and never calls the API without one", async () => {
    const calledPaths: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof Request
            ? input.url
            : input.toString();
      calledPaths.push(url);
      return Promise.resolve(
        new Response(JSON.stringify({ json: { available: true } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      );
    });

    const user = userEvent.setup();
    renderOnboarding(buildSession({ onboardingStep: "slug" }));

    await user.type(
      screen.getByLabelText(enCatalog.onboarding.slugLabel),
      "meera-iyer",
    );
    await waitFor(() => {
      expect(screen.getByText(enCatalog.slug.available)).toBeVisible();
    });

    await user.click(
      screen.getByRole("button", {
        name: enCatalog.onboarding.slugClaimButton,
      }),
    );

    expect(
      await screen.findByText(enCatalog.onboarding.titleRequiredError),
    ).toBeVisible();
    expect(
      calledPaths.some((path) => path.endsWith("/onboarding/claimSlug")),
    ).toBe(false);
  });

  it("links back to dashboard when onboarding is already completed", () => {
    renderOnboarding(
      buildSession({
        onboardingStep: "completed",
        onboardingCompletedAt: "2026-12-14T10:00:00.000Z",
      }),
    );

    const dashboardLink = screen.getByRole("link", {
      name: enCatalog.common.backToDashboard,
    });
    expect(dashboardLink).toHaveAttribute("href", routes.app.home());
  });

  it("localizes API errors via parseApiError when skipping a step fails", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            json: {
              defined: true,
              code: "RATE_LIMITED",
              status: 429,
              message: "raw server rate limit",
              data: {
                error: {
                  code: "RATE_LIMITED",
                  message: "raw server rate limit",
                  requestId: "req-1",
                  details: { retryAfter: 12 },
                },
              },
            },
            meta: [],
          }),
          {
            status: 429,
            headers: { "content-type": "application/json" },
          },
        ),
      ),
    );

    const user = userEvent.setup();
    renderOnboarding(buildSession({ onboardingStep: "theme" }));

    await user.click(
      screen.getByRole("button", { name: enCatalog.onboarding.skipButton }),
    );

    await waitFor(() => {
      // The theme step may also report that the claimed page could not be
      // resolved (the same failed transport); the skip failure is the alert
      // under test.
      const alerts = screen.getAllByRole("alert");
      expect(
        alerts.some((alert) =>
          alert.textContent.includes(
            "Too many requests. Please try again in 12 seconds.",
          ),
        ),
      ).toBe(true);
    });
  });

  it("wires the theme step to the real preset picker and saves the draft before advancing", async () => {
    const savedDrafts: Record<string, unknown>[] = [];
    const advanced: string[] = [];
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input) => {
        const url = input instanceof Request ? input.url : String(input);
        if (url.endsWith("/pages/list")) {
          return respond({
            json: {
              pages: [
                {
                  id: "01950000-0000-7000-8000-000000000030",
                  slug: "asha-studio",
                  title: "Asha",
                  status: "unpublished",
                  publishedAt: null,
                  createdAt: "2026-12-28T10:00:00.000Z",
                  updatedAt: "2026-12-28T10:00:00.000Z",
                },
              ],
              nextCursor: null,
            },
          });
        }
        if (url.endsWith("/pages/getDraft")) {
          return respond({ json: { status: "absent" } });
        }
        if (url.endsWith("/pages/saveDraft")) {
          const raw =
            input instanceof Request ? await input.clone().text() : "";
          savedDrafts.push(toRecord(toRecord(JSON.parse(raw))["json"]));
          return respond({
            json: { status: "saved", etag: "etag-1", verified: true },
          });
        }
        if (url.endsWith("/onboarding/advanceStep")) {
          const raw =
            input instanceof Request ? await input.clone().text() : "";
          advanced.push(
            String(toRecord(toRecord(JSON.parse(raw))["json"])["step"]),
          );
          return respond({
            json: buildSession({ onboardingStep: "links" }),
          });
        }
        return respond({ json: buildSession({ onboardingStep: "links" }) });
      });

    const user = userEvent.setup();
    renderOnboarding(buildSession({ onboardingStep: "theme" }));

    const picker = await screen.findByTestId("onboarding-theme-step");
    const inkButton = await within(picker).findByRole("button", {
      name: /Ink/,
    });
    await waitFor(() => {
      expect(inkButton).not.toBeDisabled();
    });
    await user.click(inkButton);

    await waitFor(
      () => {
        expect(advanced).toStrictEqual(["links"]);
      },
      { timeout: 4000 },
    );
    expect(savedDrafts).toHaveLength(1);
    const theme = toRecord(
      toRecord(toRecord(savedDrafts[0])["document"])["theme"],
    );
    expect(theme["presetId"]).toBe("ink");
    expect(theme["mode"]).toBe("fixed-dark");
    expect(fetchSpy).toHaveBeenCalled();
  });

  it("keeps the theme step skippable and resumes on reload", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation((input) => {
        const url = input instanceof Request ? input.url : String(input);
        const page = {
          id: "01950000-0000-7000-8000-000000000030",
          slug: "asha-studio",
          title: "Asha",
          status: "unpublished",
          publishedAt: null,
          createdAt: "2026-12-28T10:00:00.000Z",
          updatedAt: "2026-12-28T10:00:00.000Z",
        } as const;
        if (url.endsWith("/pages/list")) {
          return Promise.resolve(
            respond({ json: { pages: [page], nextCursor: null } }),
          );
        }
        return Promise.resolve(
          respond({ json: buildSession({ onboardingStep: "links" }) }),
        );
      });

    const user = userEvent.setup();
    // A reloaded session hydrates straight onto the theme step (D199) and
    // still offers Skip; the claimed page is resolved through the pages list.
    renderOnboarding(buildSession({ onboardingStep: "theme" }));
    const picker = await screen.findByTestId("onboarding-theme-step");
    const pickButtons = await within(picker).findAllByRole("button", {
      name: /Use this theme/,
    });
    await waitFor(() => {
      for (const button of pickButtons) {
        expect(button).not.toBeDisabled();
      }
    });
    await user.click(
      screen.getByRole("button", { name: enCatalog.onboarding.skipButton }),
    );
    await waitFor(() => {
      // Skipping theme resumes on the links step, still skippable (D199).
      expect(
        screen.getByRole("heading", {
          name: enCatalog.onboarding.linksHeading,
        }),
      ).toBeVisible();
    });
    expect(fetchSpy).toHaveBeenCalled();
  });
});
