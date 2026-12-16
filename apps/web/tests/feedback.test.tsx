// @vitest-environment jsdom
/// <reference types="@testing-library/jest-dom/vitest" />
/**
 * Behaviors under test — Feedback, forms, error localization, and query conventions (`D212`, `T05.03`):
 *
 * 1. `useAppForm` + `ControlledFormField` + `FormSubmitButton` + `FormRootError`:
 *    - Preserves user-typed values on client Zod validation failure, focuses the invalid
 *      field, and links the error message via `aria-describedby` + `aria-invalid="true"`.
 *    - Marks submit button `disabled` and `aria-busy="true"` while submitting.
 *    - Maps `AppError("VALIDATION_FAILED")` `details.fields` onto fields and sets root summary.
 * 2. `parseApiError` and `applyServerErrorsToForm`:
 *    - Parses oRPC (`{ code, data: ErrorEnvelope }`), `AppError`, and Better Auth / HTTP
 *      (`{ error: { code, message, details } }`) errors into localized strings without
 *      leaking raw server/driver English prose.
 *    - Localizes every `ErrorCode`, including `RATE_LIMITED` (`{seconds}`) and
 *      `QUOTA_EXCEEDED` (`{used}`, `{limit}`).
 * 3. `queryKeys`, `shouldRetryQuery`, `createAppQueryClient`, `applyOptimisticUpdate`:
 *    - Never retries 4xx/validation/auth/forbidden/not-found/conflict/quota errors.
 *    - Retries transient 5xx/network failures up to the configured cap.
 *    - Optimistic update helper updates cache and rolls back to snapshot on error.
 * 4. `StatusFlash` announces politely with `role="status"`.
 * 5. `QueryStateView` renders loading skeletons, offline banner, forbidden banner,
 *    plan-locked card naming feature and billing destination, error with retry action,
 *    and empty state.
 * 6. `DestructiveConfirmDialog` & `TypedConfirmDialog`:
 *    - `TypedConfirmDialog` keeps confirm button disabled until exact phrase is typed.
 *    - Escape closes dialogs, resets typed input, and restores focus to the trigger.
 * 7. `AppToaster` / `ToastBanner`:
 *    - Configures `defaults.ui.toastDurationMs` (8000ms), pauses timer on hover/focus,
 *      and dismisses immediately on close button click.
 */
import * as jestDomMatchers from "@testing-library/jest-dom/matchers";
import { defaults } from "@saas/config/defaults";
import { routes } from "@saas/config/routes";
import {
  AppError,
  BadRequestError,
  ERROR_CODES,
  QuotaExceededError,
  RateLimitedError,
  errorEnvelope,
  type ErrorCode,
} from "@saas/errors";
import { Input, ToastBanner } from "@saas/ui";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

expect.extend(jestDomMatchers);
import { z } from "zod";

import { AppToaster } from "../src/components/app-toaster";
import {
  DestructiveConfirmDialog,
  QueryStateView,
  StatusFlash,
  TypedConfirmDialog,
} from "../src/components/feedback";
import {
  ControlledFormField,
  FormRootError,
  FormSubmitButton,
  useAppForm,
} from "../src/components/forms";
import { ToastHost } from "../src/components/toast-host";
import { parseApiError } from "../src/lib/error-map";
import { WebI18nProvider } from "../src/lib/i18n";
import {
  applyOptimisticUpdate,
  createAppQueryClient,
  queryKeys,
  shouldRetryQuery,
} from "../src/lib/query-keys";
import enCatalog from "../src/messages/en.json";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const PROFILE_SCHEMA = z.object({
  email: z.string().email("Enter a valid email address."),
  displayName: z.string().min(2, "Display name must be at least 2 characters."),
});

type ProfileValues = z.infer<typeof PROFILE_SCHEMA>;

function TestProfileForm({
  onSubmitAction,
}: {
  readonly onSubmitAction: (values: ProfileValues) => Promise<void>;
}): React.ReactElement {
  const form = useAppForm<ProfileValues>({
    schema: PROFILE_SCHEMA,
    defaultValues: { email: "", displayName: "" },
  });

  const handleValid = form.handleSubmit(async (values) => {
    try {
      await onSubmitAction(values);
    } catch (error) {
      form.applyServerError(error);
    }
  });

  return (
    <form onSubmit={(event) => void handleValid(event)} noValidate>
      <FormRootError message={form.rootError} />
      <ControlledFormField
        control={form.control}
        name="email"
        label="Email address"
        required
        render={({ field }) => <Input {...field} />}
      />
      <ControlledFormField
        control={form.control}
        name="displayName"
        label="Display name"
        required
        render={({ field }) => <Input {...field} />}
      />
      <FormSubmitButton isSubmitting={form.formState.isSubmitting}>
        Save profile
      </FormSubmitButton>
    </form>
  );
}

describe("Shared form wiring and server error localization", () => {
  it("preserves user-typed values on validation failure and links field error via aria-describedby", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);

    render(
      <WebI18nProvider>
        <TestProfileForm onSubmitAction={onSubmit} />
      </WebI18nProvider>,
    );

    const emailInput = screen.getByLabelText(/Email address/i);
    const nameInput = screen.getByLabelText(/Display name/i);
    await user.type(emailInput, "not-an-email");
    await user.type(nameInput, "Meera");

    await user.click(screen.getByRole("button", { name: "Save profile" }));

    await waitFor(() => {
      expect(emailInput).toHaveAttribute("aria-invalid", "true");
    });

    const describedBy = emailInput.getAttribute("aria-describedby");
    expect(typeof describedBy).toBe("string");
    const errorEl = document.getElementById(describedBy ?? "");
    expect(errorEl).toHaveTextContent("Enter a valid email address.");

    // Typed values stay intact after validation failure.
    expect(emailInput).toHaveValue("not-an-email");
    expect(nameInput).toHaveValue("Meera");
    expect(onSubmit).toHaveBeenCalledTimes(0);
  });

  it("marks submit button loading and disabled while submitting and maps AppError field errors", async () => {
    const user = userEvent.setup();
    let rejectSubmit: ((reason?: unknown) => void) | undefined;
    const onSubmit = vi.fn<() => Promise<void>>(
      () =>
        new Promise<void>((_resolve, reject) => {
          rejectSubmit = reject;
        }),
    );

    render(
      <WebI18nProvider>
        <TestProfileForm onSubmitAction={onSubmit} />
      </WebI18nProvider>,
    );

    await user.type(
      screen.getByLabelText(/Email address/i),
      "meera@example.com",
    );
    await user.type(screen.getByLabelText(/Display name/i), "Meera");

    const submitBtn = screen.getByRole("button", { name: "Save profile" });
    await user.click(submitBtn);

    await waitFor(() => {
      expect(submitBtn).toBeDisabled();
      expect(submitBtn).toHaveAttribute("aria-busy", "true");
    });

    act(() => {
      rejectSubmit?.(
        new BadRequestError("Raw driver prose that must not be shown", {
          fields: [{ path: "email", code: "invalid" }],
        }),
      );
    });

    await waitFor(() => {
      expect(submitBtn).not.toBeDisabled();
    });

    const emailInput = screen.getByLabelText(/Email address/i);
    expect(emailInput).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText(enCatalog.errors.validationSummary)).toBeVisible();
    expect(
      screen.queryByText(/Raw driver prose that must not be shown/i),
    ).toBeNull();
  });

  it("localizes every ErrorCode, oRPC ErrorEnvelope, Better Auth HTTP payload, and strips raw server prose", () => {
    const codes = Object.keys(ERROR_CODES).filter((code): code is ErrorCode =>
      Object.hasOwn(ERROR_CODES, code),
    );
    for (const code of codes) {
      const parsed = parseApiError(new AppError(code, "Internal SQL leakage"));
      expect(parsed.code).toBe(code);
      expect(parsed.message).toBe(enCatalog.errors[code]);
      expect(parsed.message).not.toContain("Internal SQL leakage");
    }

    const rateErr = parseApiError({
      code: "RATE_LIMITED",
      data: errorEnvelope(
        new RateLimitedError({ retryAfter: 45 }, "Too fast"),
        "req_1",
      ),
    });
    expect(rateErr.code).toBe("RATE_LIMITED");
    expect(rateErr.retryAfter).toBe(45);
    expect(rateErr.message).toContain("45 seconds");

    const quotaErr = parseApiError(
      new QuotaExceededError(
        {
          dimension: "quizzes",
          limit: 20,
          used: 20,
          resetsAt: "2027-01-01T00:00:00Z",
        },
        "Driver quota prose",
      ),
    );
    expect(quotaErr.code).toBe("QUOTA_EXCEEDED");
    expect(quotaErr.quota?.limit).toBe(20);
    expect(quotaErr.message).toContain("20");
    expect(quotaErr.message).not.toContain("Driver quota prose");

    const authHttpErr = parseApiError({
      error: {
        code: "INVALID_EMAIL_OR_PASSWORD",
        message: "Server English prose from Better Auth",
      },
    });
    expect(authHttpErr.code).toBe("UNAUTHENTICATED");
    expect(authHttpErr.message).toBe(enCatalog.errors.UNAUTHENTICATED);
    expect(authHttpErr.message).not.toContain("Server English prose");

    const unknownErr = parseApiError(new Error("ECONNREFUSED 127.0.0.1:5432"));
    expect(unknownErr.code).toBeNull();
    expect(unknownErr.message).toBe(enCatalog.errors.unknown);
  });
});

describe("TanStack Query keys, retry policy, and optimistic rollback", () => {
  it("provides deterministic keys and refuses retries on 4xx/validation/auth/quota errors", () => {
    expect(queryKeys.auth.session).toStrictEqual(["auth", "session"]);
    expect(queryKeys.auth.sessions).toStrictEqual(["auth", "sessions"]);
    expect(queryKeys.account.exportStatus).toStrictEqual(["account", "export"]);
    expect(queryKeys.slug.availability("meera")).toStrictEqual([
      "slug",
      "availability",
      "meera",
    ]);
    expect(queryKeys.system.info).toStrictEqual(["system", "info"]);

    expect(shouldRetryQuery(0, new AppError("VALIDATION_FAILED"))).toBe(false);
    expect(shouldRetryQuery(0, new AppError("UNAUTHENTICATED"))).toBe(false);
    expect(shouldRetryQuery(0, new AppError("FORBIDDEN"))).toBe(false);
    expect(shouldRetryQuery(0, new AppError("NOT_FOUND"))).toBe(false);
    expect(shouldRetryQuery(0, new AppError("CONFLICT"))).toBe(false);
    expect(
      shouldRetryQuery(
        0,
        new QuotaExceededError({
          dimension: "quizzes",
          limit: 20,
          used: 20,
          resetsAt: "2027-01-01T00:00:00Z",
        }),
      ),
    ).toBe(false);
    expect(shouldRetryQuery(0, { status: 422 })).toBe(false);

    expect(shouldRetryQuery(0, new AppError("UPSTREAM_UNAVAILABLE"))).toBe(
      true,
    );
    expect(shouldRetryQuery(1, new Error("Network reset"))).toBe(true);
    expect(shouldRetryQuery(2, new Error("Network reset"))).toBe(false);
  });

  it("applies optimistic update and rolls back cleanly on error", async () => {
    const client = createAppQueryClient();
    const key = queryKeys.system.info;
    client.setQueryData(key, { version: "1.0.0", commit: "abc" });

    const ctx = await applyOptimisticUpdate<{
      readonly version: string;
      readonly commit: string;
    }>(client, key, (prev) =>
      prev !== undefined ? { ...prev, version: "2.0.0" } : undefined,
    );

    expect(client.getQueryData(key)).toStrictEqual({
      version: "2.0.0",
      commit: "abc",
    });

    ctx.rollback();
    expect(client.getQueryData(key)).toStrictEqual({
      version: "1.0.0",
      commit: "abc",
    });
  });
});

describe("StatusFlash and QueryStateView", () => {
  it("announces StatusFlash politely with role=status", () => {
    render(
      <WebI18nProvider>
        <StatusFlash message={enCatalog.feedback.savedToast} />
      </WebI18nProvider>,
    );

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent(enCatalog.feedback.savedToast);
  });

  it("renders loading, empty, error+retry, forbidden, offline, and planLocked states", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();

    const { rerender } = render(
      <WebI18nProvider>
        <QueryStateView isLoading loadingRows={2} />
      </WebI18nProvider>,
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      enCatalog.feedback.loading,
    );

    rerender(
      <WebI18nProvider>
        <QueryStateView isEmpty />
      </WebI18nProvider>,
    );
    expect(screen.getByText(enCatalog.feedback.emptyTitle)).toBeVisible();

    rerender(
      <WebI18nProvider>
        <QueryStateView
          error={new AppError("UPSTREAM_UNAVAILABLE")}
          onRetry={onRetry}
        />
      </WebI18nProvider>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      enCatalog.errors.UPSTREAM_UNAVAILABLE,
    );
    await user.click(
      screen.getByRole("button", { name: enCatalog.feedback.retry }),
    );
    expect(onRetry).toHaveBeenCalledTimes(1);

    rerender(
      <WebI18nProvider>
        <QueryStateView error={new AppError("FORBIDDEN")} />
      </WebI18nProvider>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      enCatalog.feedback.forbiddenTitle,
    );

    rerender(
      <WebI18nProvider>
        <QueryStateView isOffline />
      </WebI18nProvider>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      enCatalog.feedback.offlineTitle,
    );

    rerender(
      <WebI18nProvider>
        <QueryStateView
          status="planLocked"
          feature="Custom CSS"
          billingHref={routes.app.settings()}
        />
      </WebI18nProvider>,
    );
    expect(
      screen.getByText("Upgrade to Pro to unlock Custom CSS"),
    ).toBeVisible();
    const billingLink = screen.getByRole("link", {
      name: enCatalog.feedback.planLockedAction,
    });
    expect(billingLink).toHaveAttribute("href", routes.app.settings());
  });
});

describe("DestructiveConfirmDialog and TypedConfirmDialog", () => {
  it("opens DestructiveConfirmDialog, closes on Escape, restores focus, and runs confirm", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();

    render(
      <WebI18nProvider>
        <DestructiveConfirmDialog
          trigger={<button type="button">Revoke session</button>}
          title="Sign out this device"
          description="This device will need to sign in again."
          confirmLabel="Revoke"
          onConfirm={onConfirm}
        />
      </WebI18nProvider>,
    );

    const trigger = screen.getByRole("button", { name: "Revoke session" });
    await user.click(trigger);
    expect(
      screen.getByRole("alertdialog", { name: "Sign out this device" }),
    ).toBeVisible();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(trigger).toHaveFocus();
    expect(onConfirm).toHaveBeenCalledTimes(0);

    await user.click(trigger);
    await user.click(screen.getByRole("button", { name: "Revoke" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("disables TypedConfirmDialog action until exact phrase is typed and restores focus on Escape", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();

    render(
      <WebI18nProvider>
        <TypedConfirmDialog
          trigger={<button type="button">Delete account</button>}
          title="Delete account permanently"
          description="Your pages unpublish immediately."
          requiredPhrase="DELETE"
          confirmLabel="Delete permanently"
          onConfirm={onConfirm}
        />
      </WebI18nProvider>,
    );

    const trigger = screen.getByRole("button", { name: "Delete account" });
    await user.click(trigger);

    const confirmBtn = screen.getByRole("button", {
      name: "Delete permanently",
    });
    const input = screen.getByLabelText(/Type DELETE to confirm/i);
    expect(confirmBtn).toBeDisabled();

    await user.type(input, "delete");
    expect(confirmBtn).toBeDisabled();

    await user.clear(input);
    await user.type(input, "DELETE");
    expect(confirmBtn).not.toBeDisabled();

    // Closing with Escape cancels, resets typed input, and restores trigger focus.
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(trigger).toHaveFocus();
    expect(onConfirm).toHaveBeenCalledTimes(0);

    await user.click(trigger);
    expect(screen.getByLabelText(/Type DELETE to confirm/i)).toHaveValue("");
    await user.type(screen.getByLabelText(/Type DELETE to confirm/i), "DELETE");
    await user.click(
      screen.getByRole("button", { name: "Delete permanently" }),
    );
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});

describe("Toaster 8s policy, hover/focus pause, and close button", () => {
  it("enforces defaults.ui.toastDurationMs (8000ms), pauses on hover/focus, and closes on dismiss click", () => {
    vi.useFakeTimers();
    const onDismiss = vi.fn();

    render(
      <WebI18nProvider>
        <AppToaster />
        <ToastBanner
          open
          title={enCatalog.feedback.savedToast}
          closeLabel={enCatalog.feedback.dismissToast}
          onDismiss={onDismiss}
        />
      </WebI18nProvider>,
    );

    expect(defaults.ui.toastDurationMs).toBe(8000);
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent(enCatalog.feedback.savedToast);

    fireEvent.mouseEnter(status);
    act(() => {
      vi.advanceTimersByTime(defaults.ui.toastDurationMs);
    });
    expect(onDismiss).toHaveBeenCalledTimes(0);

    fireEvent.mouseLeave(status);
    const closeBtn = screen.getByRole("button", {
      name: enCatalog.feedback.dismissToast,
    });
    fireEvent.focus(closeBtn);
    act(() => {
      vi.advanceTimersByTime(defaults.ui.toastDurationMs);
    });
    expect(onDismiss).toHaveBeenCalledTimes(0);

    fireEvent.blur(closeBtn);
    act(() => {
      vi.advanceTimersByTime(defaults.ui.toastDurationMs);
    });
    expect(onDismiss).toHaveBeenCalledTimes(1);

    onDismiss.mockClear();
    fireEvent.click(closeBtn);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});

describe("ToastHost", () => {
  it("loads the global toast host only after the first interaction", async () => {
    render(
      <WebI18nProvider>
        <ToastHost />
      </WebI18nProvider>,
    );

    expect(
      screen.queryByLabelText(
        new RegExp(enCatalog.feedback.notificationsLabel, "u"),
      ),
    ).toBeNull();

    act(() => {
      window.dispatchEvent(new Event("pointerdown"));
    });

    await waitFor(() => {
      expect(
        screen.getByLabelText(
          new RegExp(enCatalog.feedback.notificationsLabel, "u"),
        ),
      ).toBeInTheDocument();
    });
  });
});
