import type { SessionView } from "@saas/api-contract";
import { routes } from "@saas/config/routes";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";

import { apiClient, type AuthResponse } from "../lib/client";
import { messages } from "../messages/en";

export const SESSION_QUERY_KEY = ["auth", "session"] as const;

export function useAuthFormSubmit(fallbackRoute: string) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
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
        setError(res.message ?? messages.common.submitError);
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
  if (session.onboardingStep === "account" || session.onboardingStep === "slug") {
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

export function ProtectedRoute({
  allowConsentGate = false,
  allowReactivateGate = false,
  allowIncompleteOnboarding = false,
  children,
}: ProtectedRouteProps) {
  const { data: session, isPending } = useSessionQuery();
  const location = useLocation();

  if (isPending) {
    return <p role="status">{messages.common.loading}</p>;
  }
  if (session === undefined || session === null) {
    return <Navigate to={routes.app.signIn()} replace state={{ from: location.pathname }} />;
  }
  if (session.deletionScheduledFor !== null && !allowReactivateGate) {
    return <Navigate to={routes.app.reactivate()} replace />;
  }
  if (session.consentRequired && !allowConsentGate && session.deletionScheduledFor === null) {
    return <Navigate to={routes.app.consent()} replace />;
  }
  if (
    !allowIncompleteOnboarding &&
    !allowReactivateGate &&
    !allowConsentGate &&
    (session.onboardingStep === "account" || session.onboardingStep === "slug")
  ) {
    return <Navigate to={routes.app.onboarding()} replace />;
  }
  return <>{children(session)}</>;
}
