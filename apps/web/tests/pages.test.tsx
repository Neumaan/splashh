// @vitest-environment jsdom
/// <reference types="@testing-library/jest-dom/vitest" />
/**
 * Behaviors under test — Pages management screen (T06.02, D76, D191, D212, D234):
 *
 * 1. The owner-scoped list renders each row's title, current address and
 *    lifecycle status, and walks further batches through the cursor "Load
 *    more" control.
 * 2. Search is capped at `limits.pages.searchMaxChars` with a live counter,
 *    runs before pagination, and resets the batch cursor when the term changes.
 * 3. Rename saves the dashboard-only title via `pages.renameTitle` and the row
 *    reflects it after the list refetch.
 * 4. Duplicate collects an explicit title with an available slug (both slug
 *    availability states shown) and calls `pages.duplicate` with the source id.
 * 5. Permanent deletion requires typing the exact current slug: a wrong slug
 *    keeps confirm disabled; the right slug calls `pages.delete`.
 * 6. The empty state offers the create flow; creating claims title and slug
 *    atomically and the new page appears in the list while staying on Pages.
 * 7. Legacy slug-only rows (title null) show the "Add a title" prompt (D234)
 *    that opens the rename flow before first publish.
 */
import * as jestDomMatchers from "@testing-library/jest-dom/matchers";
import type { PageSummary, SessionView } from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import { routes } from "@saas/config/routes";
import { site } from "@saas/config/site";
import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

expect.extend(jestDomMatchers);

import { AppShell } from "../src/components/app-shell";
import { SESSION_QUERY_KEY } from "../src/components/auth-guard";
import { WebI18nProvider } from "../src/lib/i18n";
import { createAppQueryClient } from "../src/lib/query-keys";
import { ThemeProvider } from "../src/lib/theme";
import enCatalog from "../src/messages/en.json";
import { PagesPage } from "../src/pages/pages";

const TEST_BATCH_SIZE = 2;
const NEXT_CURSOR = "cursor-after-first-batch";
const LIST_PATH = `${routes.api.rpc()}/pages/list`;
const RENAME_PATH = `${routes.api.rpc()}/pages/renameTitle`;
const CREATE_PATH = `${routes.api.rpc()}/pages/create`;
const DUPLICATE_PATH = `${routes.api.rpc()}/pages/duplicate`;
const DELETE_PATH = `${routes.api.rpc()}/pages/delete`;

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function buildSession(overrides: Partial<SessionView> = {}): SessionView {
  return {
    id: "01950000-0000-7000-8000-000000000001",
    email: "asha@example.com",
    name: "Asha Verma",
    role: "creator",
    timezone: "UTC",
    twoFactorEnabled: false,
    hasPassword: true,
    linkedProviders: ["credential"],
    onboardingStep: "completed",
    onboardingCompletedAt: "2026-12-14T00:00:00.000Z",
    consentRequired: false,
    deletionScheduledFor: null,
    banned: false,
    banReason: null,
    freshUntil: null,
    ...overrides,
  };
}

function buildPage(overrides: Partial<PageSummary> = {}): PageSummary {
  return {
    id: "01950000-0000-7000-8000-000000000001",
    slug: "asha-studio",
    title: "Asha Studio",
    status: "unpublished",
    publishedAt: null,
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-14T10:00:00.000Z",
    ...overrides,
  };
}

function seedPages(): PageSummary[] {
  return [
    buildPage({ id: "01950000-0000-7000-8000-000000000001" }),
    buildPage({
      id: "01950000-0000-7000-8000-000000000002",
      slug: "asha-live",
      title: "Live page",
      status: "live",
      publishedAt: "2026-12-10T00:00:00.000Z",
    }),
    buildPage({
      id: "01950000-0000-7000-8000-000000000003",
      slug: "legacy-page",
      title: null,
    }),
    buildPage({
      id: "01950000-0000-7000-8000-000000000004",
      slug: "fourth-page",
      title: "Fourth page",
    }),
  ];
}

interface RecordedRequest {
  readonly path: string;
  readonly body: Record<string, unknown>;
}

type EndpointHandler = (
  body: Record<string, unknown>,
) => Response | Promise<Response>;

function toRecord(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  return Object.fromEntries(Object.entries(value));
}

function jsonRpcResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify({ json: payload }), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function orpcErrorResponse(
  code: string,
  status: number,
  message = "Error",
): Response {
  return new Response(
    JSON.stringify({
      json: {
        defined: true,
        code,
        status,
        message,
        data: { error: { code, message, requestId: "req_1" } },
      },
    }),
    {
      status,
      headers: { "content-type": "application/json" },
    },
  );
}

async function readRequestPayload(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<RecordedRequest> {
  const rawUrl = input instanceof Request ? input.url : String(input);
  const path = new URL(rawUrl).pathname;
  let rawText = "";
  if (input instanceof Request) {
    rawText = await input.clone().text();
  } else if (typeof init?.body === "string") {
    rawText = init.body;
  }
  if (rawText.length === 0) {
    return { path, body: {} };
  }
  const parsed: unknown = JSON.parse(rawText);
  if (
    parsed !== null &&
    typeof parsed === "object" &&
    "json" in parsed &&
    parsed.json !== null &&
    typeof parsed.json === "object"
  ) {
    return { path, body: toRecord(parsed.json) };
  }
  return { path, body: toRecord(parsed) };
}

function listPagesResult(
  pages: PageSummary[],
  body: Record<string, unknown>,
): { pages: PageSummary[]; nextCursor: string | null } {
  const rawSearch = body["search"];
  const search =
    typeof rawSearch === "string" ? rawSearch.trim().toLowerCase() : "";
  const isSecondBatch = body["cursor"] === NEXT_CURSOR;
  const matches = pages.filter((page) => {
    if (search.length === 0) {
      return true;
    }
    return (
      page.slug.includes(search) ||
      (page.title ?? "").toLowerCase().includes(search)
    );
  });
  const start = isSecondBatch ? TEST_BATCH_SIZE : 0;
  const batch = matches.slice(start, start + TEST_BATCH_SIZE);
  return {
    pages: batch,
    nextCursor: start + TEST_BATCH_SIZE < matches.length ? NEXT_CURSOR : null,
  };
}

function installPagesApiHandlers(options: {
  readonly seed?: () => PageSummary[];
}): { calls: RecordedRequest[] } {
  const pages = options.seed === undefined ? seedPages() : options.seed();
  const calls: RecordedRequest[] = [];
  const handlers: Record<string, EndpointHandler> = {
    [LIST_PATH]: (body) => jsonRpcResponse(listPagesResult(pages, body)),
    [`${routes.api.rpc()}/slug/checkAvailability`]: (body) => {
      const rawSlug = body["slug"];
      const slug = typeof rawSlug === "string" ? rawSlug : "";
      const taken = pages.some((page) => page.slug === slug);
      return jsonRpcResponse(
        taken ? { available: false, reason: "taken" } : { available: true },
      );
    },
    [RENAME_PATH]: (body) => {
      const target = pages.find((page) => page.id === body["pageId"]);
      if (target === undefined) {
        return orpcErrorResponse("NOT_FOUND", 404, "Page not found");
      }
      const rawTitle = body["title"];
      target.title = typeof rawTitle === "string" ? rawTitle : null;
      target.updatedAt = "2026-12-15T10:00:00.000Z";
      return jsonRpcResponse(target);
    },
    [CREATE_PATH]: (body) => {
      const created = buildPage({
        id: "01950000-0000-7000-8000-000000000099",
        slug: String(body["slug"]),
        title: String(body["title"]),
        updatedAt: "2026-12-16T10:00:00.000Z",
      });
      pages.unshift(created);
      return jsonRpcResponse(created);
    },
    [DUPLICATE_PATH]: (body) => {
      const copy = buildPage({
        id: "01950000-0000-7000-8000-000000000098",
        slug: String(body["slug"]),
        title: String(body["title"]),
        updatedAt: "2026-12-16T10:00:00.000Z",
      });
      pages.unshift(copy);
      return jsonRpcResponse(copy);
    },
    [DELETE_PATH]: (body) => {
      const index = pages.findIndex((page) => page.id === body["pageId"]);
      if (index >= 0) {
        pages.splice(index, 1);
      }
      return jsonRpcResponse({ deleted: true });
    },
  };

  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const req = await readRequestPayload(input, init);
    calls.push(req);
    const handler = handlers[req.path];
    if (handler !== undefined) {
      return await handler(req.body);
    }
    return orpcErrorResponse("NOT_FOUND", 404, "Unhandled test endpoint");
  });

  return { calls };
}

function renderPages(options: { readonly seed?: () => PageSummary[] }): {
  readonly calls: RecordedRequest[];
} {
  const { calls } = installPagesApiHandlers(
    options.seed === undefined ? {} : { seed: options.seed },
  );
  const session = buildSession();
  const queryClient = createAppQueryClient({
    defaultOptions: {
      queries: { retry: false, retryDelay: 0, staleTime: 0 },
    },
  });
  queryClient.setQueryData(SESSION_QUERY_KEY, session);

  function ShellWrapper(): React.ReactElement {
    const sessionQuery = useQuery({
      queryKey: SESSION_QUERY_KEY,
      queryFn: () => Promise.resolve(session),
      initialData: session,
      staleTime: Number.POSITIVE_INFINITY,
    });
    const current = sessionQuery.data;
    return (
      <AppShell session={current}>
        <Outlet />
      </AppShell>
    );
  }

  const router = createMemoryRouter(
    [
      {
        path: routes.app.home(),
        Component: ShellWrapper,
        children: [{ path: "pages", Component: PagesPage }],
      },
    ],
    { initialEntries: [routes.app.pages()] },
  );

  render(
    <WebI18nProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <RouterProvider router={router} />
        </ThemeProvider>
      </QueryClientProvider>
    </WebI18nProvider>,
  );

  return { calls };
}

function rowFor(text: string): HTMLLIElement {
  const row = screen.getByText(text).closest("li");
  if (row === null) {
    throw new Error(`No list row found containing "${text}"`);
  }
  return row;
}

function callsTo(
  calls: readonly RecordedRequest[],
  path: string,
): RecordedRequest[] {
  return calls.filter((call) => call.path === path);
}

describe("PagesPage list rendering", () => {
  it("renders rows with title, current address and status and loads more batches", async () => {
    const user = userEvent.setup();
    renderPages({ seed: seedPages });

    expect(await screen.findByText("Asha Studio")).toBeVisible();
    expect(
      screen.getByText(
        `${site.urls.marketing}${routes.public.creator("asha-studio")}`,
      ),
    ).toBeVisible();
    expect(screen.getByText(enCatalog.pages.statusUnpublished)).toBeVisible();
    expect(screen.getByText("Live page")).toBeVisible();
    expect(screen.getByText(enCatalog.pages.statusLive)).toBeVisible();

    await user.click(
      screen.getByRole("button", { name: enCatalog.pages.loadMoreButton }),
    );

    expect(await screen.findByText("Fourth page")).toBeVisible();
    expect(
      screen.getByText(
        `${site.urls.marketing}${routes.public.creator("legacy-page")}`,
      ),
    ).toBeVisible();
    expect(
      screen.queryByRole("button", { name: enCatalog.pages.loadMoreButton }),
    ).toBeNull();
  });
});

describe("PagesPage search", () => {
  it("caps the search input at the configured bound with a live counter", async () => {
    const user = userEvent.setup();
    renderPages({ seed: seedPages });

    const search = await screen.findByLabelText(enCatalog.pages.searchLabel);
    await user.type(search, "a".repeat(limits.pages.searchMaxChars + 20));

    expect(search).toHaveValue("a".repeat(limits.pages.searchMaxChars));
    const counter = enCatalog.pages.searchCounter
      .replace("{used}", String(limits.pages.searchMaxChars))
      .replace("{max}", String(limits.pages.searchMaxChars));
    expect(screen.getByText(counter)).toBeVisible();
  });

  it("searches before pagination and resets the cursor on a new term", async () => {
    const user = userEvent.setup();
    const { calls } = renderPages({ seed: seedPages });

    await screen.findByText("Asha Studio");
    await user.click(
      screen.getByRole("button", { name: enCatalog.pages.loadMoreButton }),
    );
    await screen.findByText("Fourth page");
    expect(callsTo(calls, LIST_PATH).length).toBe(2);

    const search = screen.getByLabelText(enCatalog.pages.searchLabel);
    await user.type(search, "live");

    await waitFor(() => {
      expect(screen.getByText("Live page")).toBeVisible();
    });
    await waitFor(() => {
      expect(screen.queryByText("Asha Studio")).toBeNull();
    });
    expect(screen.queryByText("Fourth page")).toBeNull();
    expect(
      screen.queryByRole("button", { name: enCatalog.pages.loadMoreButton }),
    ).toBeNull();

    const afterSearch = callsTo(calls, LIST_PATH).at(-1);
    expect(afterSearch?.body["search"]).toBe("live");
    expect(afterSearch?.body["cursor"]).toBeUndefined();
  });
});

describe("PagesPage rename", () => {
  it("saves the dashboard-only title and the row reflects it after refetch", async () => {
    const user = userEvent.setup();
    const { calls } = renderPages({ seed: seedPages });

    await screen.findByText("Asha Studio");
    await user.click(
      within(rowFor("Asha Studio")).getByRole("button", {
        name: enCatalog.pages.renameButton,
      }),
    );

    const titleInput = screen.getByLabelText(enCatalog.pages.titleLabel);
    expect(titleInput).toHaveValue("Asha Studio");
    await user.clear(titleInput);
    await user.type(titleInput, "Asha Rao");
    await user.click(
      screen.getByRole("button", { name: enCatalog.pages.renameSubmitButton }),
    );

    await waitFor(() => {
      expect(screen.getByText("Asha Rao")).toBeVisible();
    });
    expect(screen.queryByText("Asha Studio")).toBeNull();
    const renameCall = callsTo(calls, RENAME_PATH).at(-1);
    expect(renameCall?.body).toStrictEqual({
      pageId: "01950000-0000-7000-8000-000000000001",
      title: "Asha Rao",
    });
  });
});

describe("PagesPage duplicate", () => {
  it("collects a new title and slug with both availability states and calls the RPC", async () => {
    const user = userEvent.setup();
    const { calls } = renderPages({ seed: seedPages });

    await screen.findByText("Asha Studio");
    await user.click(
      within(rowFor("Asha Studio")).getByRole("button", {
        name: enCatalog.pages.duplicateButton,
      }),
    );

    const titleInput = screen.getByLabelText(enCatalog.pages.titleLabel);
    expect(titleInput).toHaveValue("Asha Studio");
    await user.clear(titleInput);
    await user.type(titleInput, "Asha Copy");

    const slugInput = screen.getByLabelText(enCatalog.pages.slugLabel);
    await user.type(slugInput, "asha-studio");
    await waitFor(() => {
      expect(screen.getByText(enCatalog.slug.taken)).toBeVisible();
    });
    expect(
      screen.getByRole("button", {
        name: enCatalog.pages.duplicateSubmitButton,
      }),
    ).toBeDisabled();

    await user.clear(slugInput);
    await user.type(slugInput, "asha-copy");
    await waitFor(() => {
      expect(screen.getByText(enCatalog.slug.available)).toBeVisible();
    });
    expect(
      screen.getByRole("button", {
        name: enCatalog.pages.duplicateSubmitButton,
      }),
    ).toBeEnabled();

    await user.click(
      screen.getByRole("button", {
        name: enCatalog.pages.duplicateSubmitButton,
      }),
    );

    await waitFor(() => {
      expect(screen.getByText("Asha Copy")).toBeVisible();
    });
    expect(
      screen.getByText(
        `${site.urls.marketing}${routes.public.creator("asha-copy")}`,
      ),
    ).toBeVisible();
    const duplicateCall = callsTo(calls, DUPLICATE_PATH).at(-1);
    expect(duplicateCall?.body).toStrictEqual({
      sourcePageId: "01950000-0000-7000-8000-000000000001",
      title: "Asha Copy",
      slug: "asha-copy",
    });
  });
});

describe("PagesPage typed deletion", () => {
  it("keeps confirm disabled on a wrong slug and deletes on the exact slug", async () => {
    const user = userEvent.setup();
    const { calls } = renderPages({ seed: seedPages });

    await screen.findByText("Live page");
    await user.click(
      within(rowFor("Live page")).getByRole("button", {
        name: enCatalog.pages.deleteButton,
      }),
    );

    const alertDialog = screen.getByRole("alertdialog");
    const confirmButton = within(alertDialog).getByRole("button", {
      name: enCatalog.pages.deleteSubmitButton,
    });
    expect(confirmButton).toBeDisabled();

    const phraseInput = within(alertDialog).getByRole("textbox");
    await user.type(phraseInput, "wrong-slug");
    expect(confirmButton).toBeDisabled();

    await user.clear(phraseInput);
    await user.type(phraseInput, "asha-live");
    expect(confirmButton).toBeEnabled();

    await user.click(confirmButton);

    await waitFor(() => {
      expect(screen.queryByText("Live page")).toBeNull();
    });
    const deleteCall = callsTo(calls, DELETE_PATH).at(-1);
    expect(deleteCall?.body).toStrictEqual({
      pageId: "01950000-0000-7000-8000-000000000002",
      confirmSlug: "asha-live",
    });
  });
});

describe("PagesPage create", () => {
  it("shows the empty state and creates a page claiming title and slug atomically", async () => {
    const user = userEvent.setup();
    const { calls } = renderPages({ seed: () => [] });

    expect(await screen.findByText(enCatalog.pages.emptyTitle)).toBeVisible();
    expect(screen.getByText(enCatalog.pages.emptyDescription)).toBeVisible();

    await user.click(
      screen.getByRole("button", { name: enCatalog.pages.emptyCreateAction }),
    );

    await user.type(
      screen.getByLabelText(enCatalog.pages.titleLabel),
      "First page",
    );
    await user.type(
      screen.getByLabelText(enCatalog.pages.slugLabel),
      "first-page",
    );
    await waitFor(() => {
      expect(screen.getByText(enCatalog.slug.available)).toBeVisible();
    });
    await user.click(
      screen.getByRole("button", { name: enCatalog.pages.createSubmitButton }),
    );

    await waitFor(() => {
      expect(screen.getByText("First page")).toBeVisible();
    });
    expect(
      screen.getByText(
        `${site.urls.marketing}${routes.public.creator("first-page")}`,
      ),
    ).toBeVisible();
    expect(callsTo(calls, LIST_PATH).length).toBeGreaterThan(0);
    expect(callsTo(calls, CREATE_PATH).length).toBe(1);
    const createCall = callsTo(calls, CREATE_PATH).at(-1);
    expect(createCall?.body).toStrictEqual({
      title: "First page",
      slug: "first-page",
    });
  });
});

describe("PagesPage legacy prompt", () => {
  it("prompts a slug-only row for its title before first publish and opens the rename flow", async () => {
    const user = userEvent.setup();
    const { calls } = renderPages({ seed: seedPages });

    await screen.findByText("Asha Studio");
    await user.click(
      screen.getByRole("button", { name: enCatalog.pages.loadMoreButton }),
    );
    const legacyRow = await screen.findByText(enCatalog.pages.untitledRow);

    expect(screen.getByText(enCatalog.pages.addTitlePrompt)).toBeVisible();

    const prompt = screen.getByText(enCatalog.pages.addTitlePrompt);
    const legacyRowEl = legacyRow.closest("li");
    const promptInRow =
      legacyRowEl === null ? null : prompt.closest("li") === legacyRowEl;
    expect(promptInRow).toBe(true);

    await user.click(
      screen.getByRole("button", { name: enCatalog.pages.addTitleAction }),
    );
    const titleInput = screen.getByLabelText(enCatalog.pages.titleLabel);
    expect(titleInput).toHaveValue("");
    await user.type(titleInput, "Recovered title");
    await user.click(
      screen.getByRole("button", { name: enCatalog.pages.renameSubmitButton }),
    );

    await waitFor(() => {
      expect(screen.getByText("Recovered title")).toBeVisible();
    });
    expect(screen.queryByText(enCatalog.pages.addTitlePrompt)).toBeNull();
    const renameCall = callsTo(calls, RENAME_PATH).at(-1);
    expect(renameCall?.body).toStrictEqual({
      pageId: "01950000-0000-7000-8000-000000000003",
      title: "Recovered title",
    });
  });
});
