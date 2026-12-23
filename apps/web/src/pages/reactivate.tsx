import type { SessionView } from "@saas/api-contract";
import { routes } from "@saas/config/routes";
import { AlertBanner, Button } from "@saas/ui";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type ReactElement } from "react";
import { useNavigate } from "react-router";

import {
  nextGateRoute,
  ProtectedRoute,
  SESSION_QUERY_KEY,
  useClerkSessionBridge,
} from "../components/auth-guard";
import { AuthLayout } from "../components/auth-layout";
import { FormRootError } from "../components/forms";
import { apiClient } from "../lib/client";
import { parseApiError } from "../lib/error-map";
import { useWebI18n } from "../lib/i18n";

function ReactivateActions({
  submitting,
  onReactivate,
  onSignOut,
}: {
  readonly submitting: boolean;
  readonly onReactivate: () => void;
  readonly onSignOut: () => void;
}): ReactElement {
  const { translator } = useWebI18n();

  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        variant="brand"
        className="w-full"
        loading={submitting}
        onClick={onReactivate}
      >
        {translator.format("reactivate.reactivateButton")}
      </Button>
      <Button
        type="button"
        variant="secondary"
        className="w-full"
        disabled={submitting}
        onClick={onSignOut}
      >
        {translator.format("reactivate.signOutButton")}
      </Button>
    </div>
  );
}

function ReactivateGateContent({
  session,
}: {
  readonly session: SessionView;
}): ReactElement {
  const { translator, formatters } = useWebI18n();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const scheduledDate =
    session.deletionScheduledFor === null
      ? ""
      : formatters.formatDate(session.deletionScheduledFor, {
          dateStyle: "long",
          timeZone: session.timezone,
        });

  async function runAction(action: () => Promise<void>): Promise<void> {
    setError(null);
    setSubmitting(true);
    try {
      await action();
    } catch (err) {
      setError(parseApiError(err, translator).message);
    } finally {
      setSubmitting(false);
    }
  }

  const { signOut: clerkSignOut } = useClerkSessionBridge();
  return (
    <AuthLayout title={translator.format("reactivate.title")}>
      <div className="flex flex-col gap-4">
        <AlertBanner tone="warn" role="status">
          {translator.format("reactivate.description", { scheduledDate })}
        </AlertBanner>
        <FormRootError message={error} />
        <ReactivateActions
          submitting={submitting}
          onReactivate={() => {
            void runAction(async () => {
              const updated = await apiClient.account.reactivate({});
              queryClient.setQueryData(SESSION_QUERY_KEY, updated);
              await navigate(nextGateRoute(updated) ?? routes.app.home());
            });
          }}
          onSignOut={() => {
            void runAction(async () => {
              if (clerkSignOut !== null) {
                await clerkSignOut();
              }
              queryClient.setQueryData(SESSION_QUERY_KEY, null);
              await navigate(routes.app.signIn());
            });
          }}
        />
      </div>
    </AuthLayout>
  );
}

export function ReactivatePage(): ReactElement {
  return (
    <ProtectedRoute allowReactivateGate>
      {(session) => <ReactivateGateContent session={session} />}
    </ProtectedRoute>
  );
}

export default ReactivatePage;
