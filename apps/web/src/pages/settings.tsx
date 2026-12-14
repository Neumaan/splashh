import { PageHeader } from "@saas/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { useSession } from "../components/app-shell";
import { SESSION_QUERY_KEY } from "../components/auth-guard";
import {
  EmailAndGoogleSection,
  LifecycleSection,
  PasswordSection,
  ProfileSection,
  SessionsSection,
  TwoFactorSection,
} from "../components/settings-sections";
import { apiClient } from "../lib/client";
import { useWebTranslator } from "../lib/i18n";

function SettingsContent() {
  const session = useSession();
  const translator = useWebTranslator();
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
    <>
      <PageHeader
        title={translator.format("settings.title")}
        subtitle={translator.format("settings.subtitle")}
      />
      <ProfileSection
        session={session}
        onUpdated={(next) => queryClient.setQueryData(SESSION_QUERY_KEY, next)}
      />
      <EmailAndGoogleSection
        session={session}
        onUpdated={(next) => queryClient.setQueryData(SESSION_QUERY_KEY, next)}
      />
      <PasswordSection hasPassword={session.hasPassword} onReload={reloadAll} />
      <TwoFactorSection session={session} onReload={reloadAll} />
      <SessionsSection
        sessions={sessionsQuery.data?.sessions ?? []}
        onReload={reloadAll}
      />
      <LifecycleSection
        latestExport={exportQuery.data ?? null}
        onReload={reloadAll}
      />
    </>
  );
}

export function SettingsPage() {
  return <SettingsContent />;
}
export default SettingsPage;
