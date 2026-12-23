import type { SessionView } from "@saas/api-contract";
import { routes } from "@saas/config/routes";
import { Spinner } from "@saas/ui";
import { useQuery } from "@tanstack/react-query";
import { createContext, useContext, type ReactNode } from "react";
import { Navigate, useLocation } from "react-router";

import { apiClient } from "../lib/client";
import { useWebTranslator } from "../lib/i18n";

export const SESSION_QUERY_KEY = ["auth", "session"] as const;

export interface ClerkSessionBridgeValue {
  readonly isLoaded: boolean;
  readonly signOut: (() => Promise<void>) | null;
}

export const ClerkSessionBridgeContext = createContext<ClerkSessionBridgeValue>(
  {
    isLoaded: true,
    signOut: null,
  },
);

export function useClerkSessionBridge(): ClerkSessionBridgeValue {
  return useContext(ClerkSessionBridgeContext);
}

export function useSessionQuery() {
  const { isLoaded } = useClerkSessionBridge();
  return useQuery({
    queryKey: SESSION_QUERY_KEY,
    queryFn: () => apiClient.auth.session({}),
    enabled: isLoaded,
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
  const { isLoaded } = useClerkSessionBridge();
  const { data: session, isPending } = useSessionQuery();
  const location = useLocation();
  const translator = useWebTranslator();

  if (!isLoaded || isPending) {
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
