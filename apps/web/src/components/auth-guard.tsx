import type { SessionView } from "@saas/api-contract";
import { routes } from "@saas/config/routes";
import { Spinner } from "@saas/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";

import { apiClient, type AuthResponse } from "../lib/client";
import { useWebTranslator } from "../lib/i18n";

export const SESSION_QUERY_KEY = ["auth", "session"] as const;

export function useAuthFormSubmit(fallbackRoute: string) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const translator = useWebTranslator();
  const [turnstileToken, setTurnstileToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submitAuthAction(
    run: () => Promise<AuthResponse>,
    onExtra?: (res: AuthResponse) => boolean,
  ): Promise<void> {
    setError(null);
    setSubmitting(true);
    try {
      const res = await run();
      if (!res.ok) {
        setError(res.message ?? translator.format("common.submitError"));
        return;
      }
      if (onExtra?.(res) === true) {
        return;
      }
      const session = await apiClient.auth.session({});
      queryClient.setQueryData(SESSION_QUERY_KEY, session);
      await navigate(nextGateRoute(session) ?? fallbackRoute);
    } finally {
      setSubmitting(false);
    }
  }

  return {
    turnstileToken,
    setTurnstileToken,
    error,
    setError,
    submitting,
    submitAuthAction,
  };
}

export function useSessionQuery() {
  return useQuery({
    queryKey: SESSION_QUERY_KEY,
    queryFn: () => apiClient.auth.session({}),
  });
}

export function nextGateRoute(session: SessionView | null): string | undefined {
  if (session === null) {
    return routes.app.signIn();
  }
  if (session.deletionScheduledFor !== null) {
    return routes.app.reactivate();
  }
  if (session.consentRequired) {
    return routes.app.consent();
  }
  if (
    session.onboardingStep === "account" ||
    session.onboardingStep === "slug"
  ) {
    return routes.app.onboarding();
  }
  return undefined;
}

export interface ProtectedRouteProps {
  readonly allowConsentGate?: boolean;
  readonly allowReactivateGate?: boolean;
  readonly allowIncompleteOnboarding?: boolean;
  readonly children: (session: SessionView) => ReactNode;
}

function resolveGateRedirectPath(
  session: SessionView,
  options: {
    readonly allowConsentGate: boolean;
    readonly allowReactivateGate: boolean;
    readonly allowIncompleteOnboarding: boolean;
  },
): string | null {
  if (session.deletionScheduledFor !== null && !options.allowReactivateGate) {
    return routes.app.reactivate();
  }
  if (
    session.consentRequired &&
    !options.allowConsentGate &&
    session.deletionScheduledFor === null
  ) {
    return routes.app.consent();
  }
  const onboardingAllowed =
    options.allowIncompleteOnboarding ||
    options.allowReactivateGate ||
    options.allowConsentGate;
  const needsOnboarding =
    session.onboardingStep === "account" || session.onboardingStep === "slug";
  if (!onboardingAllowed && needsOnboarding) {
    return routes.app.onboarding();
  }
  return null;
}

export function ProtectedRoute({
  allowConsentGate = false,
  allowReactivateGate = false,
  allowIncompleteOnboarding = false,
  children,
}: ProtectedRouteProps) {
  const { data: session, isPending } = useSessionQuery();
  const location = useLocation();
  const translator = useWebTranslator();

  if (isPending) {
    return (
      <div
        role="status"
        className="flex min-h-screen items-center justify-center gap-3 bg-bg px-5 py-10 text-body text-muted"
      >
        <Spinner size="sm" label={translator.format("common.loading")} />
        <span>{translator.format("common.loading")}</span>
      </div>
    );
  }
  if (session === undefined || session === null) {
    return (
      <Navigate
        to={routes.app.signIn()}
        replace
        state={{ from: location.pathname }}
      />
    );
  }
  const redirectPath = resolveGateRedirectPath(session, {
    allowConsentGate,
    allowReactivateGate,
    allowIncompleteOnboarding,
  });
  if (redirectPath !== null) {
    return <Navigate to={redirectPath} replace />;
  }
  return <>{children(session)}</>;
}
