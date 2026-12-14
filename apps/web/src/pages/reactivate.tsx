import { routes } from "@saas/config/routes";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";

import {
  nextGateRoute,
  ProtectedRoute,
  SESSION_QUERY_KEY,
} from "../components/auth-guard";
import { apiClient, authHttp } from "../lib/client";
import { messages } from "../messages/en";

export function ReactivatePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  async function handleReactivate(): Promise<void> {
    const updated = await apiClient.account.reactivate({});
    queryClient.setQueryData(SESSION_QUERY_KEY, updated);
    await navigate(nextGateRoute(updated) ?? routes.app.home());
  }

  async function handleSignOut(): Promise<void> {
    await authHttp.signOut();
    queryClient.setQueryData(SESSION_QUERY_KEY, null);
    await navigate(routes.app.signIn());
  }

  return (
    <ProtectedRoute allowReactivateGate>
      {(session) => {
        const formatted =
          session.deletionScheduledFor === null
            ? ""
            : new Intl.DateTimeFormat(undefined, {
                dateStyle: "long",
                timeZone: session.timezone,
              }).format(new Date(session.deletionScheduledFor));
        return (
          <main>
            <h1>{messages.reactivate.title}</h1>
            <p>
              {messages.reactivate.descriptionPrefix} {formatted}.{" "}
              {messages.reactivate.descriptionSuffix}
            </p>
            <div>
              <button type="button" onClick={() => void handleReactivate()}>
                {messages.reactivate.reactivateButton}
              </button>
              <button type="button" onClick={() => void handleSignOut()}>
                {messages.reactivate.signOutButton}
              </button>
            </div>
          </main>
        );
      }}
    </ProtectedRoute>
  );
}
export default ReactivatePage;
