import { routes } from "@saas/config/routes";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";

import { ProtectedRoute, SESSION_QUERY_KEY } from "../components/auth-guard";
import {
  EmailAndGoogleSection,
  LifecycleSection,
  PasswordSection,
  ProfileSection,
  SessionsSection,
  TwoFactorSection,
} from "../components/settings-sections";
import { apiClient } from "../lib/client";
import { messages } from "../messages/en";

function SettingsContent() {
  const queryClient = useQueryClient();
  const sessionsQuery = useQuery({
    queryKey: ["auth", "sessions"],
    queryFn: () => apiClient.auth.listSessions({}),
  });
  const exportQuery = useQuery({
    queryKey: ["account", "export"],
    queryFn: () => apiClient.account.getExportStatus({}),
  });

  async function reloadAll(): Promise<void> {
    await queryClient.invalidateQueries({ queryKey: SESSION_QUERY_KEY });
    await sessionsQuery.refetch();
    await exportQuery.refetch();
  }

  return (
    <ProtectedRoute>
      {(session) => (
        <main>
          <nav aria-label={messages.nav.settings}>
            <Link to={routes.app.home()}>{messages.common.backToDashboard}</Link>
          </nav>
          <h1>{messages.settings.title}</h1>
          <ProfileSection
            session={session}
            onUpdated={(next) => queryClient.setQueryData(SESSION_QUERY_KEY, next)}
          />
          <EmailAndGoogleSection
            session={session}
            onUpdated={(next) => queryClient.setQueryData(SESSION_QUERY_KEY, next)}
          />
          <PasswordSection
            hasPassword={session.hasPassword}
            onReload={reloadAll}
          />
          <TwoFactorSection session={session} onReload={reloadAll} />
          <SessionsSection
            sessions={sessionsQuery.data?.sessions ?? []}
            onReload={reloadAll}
          />
          <LifecycleSection
            latestExport={exportQuery.data ?? null}
            onReload={reloadAll}
          />
        </main>
      )}
    </ProtectedRoute>
  );
}

export function SettingsPage() {
  return <SettingsContent />;
}
export default SettingsPage;
