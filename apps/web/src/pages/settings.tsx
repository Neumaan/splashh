import type { ExportView, SessionRecord } from "@saas/api-contract";
import { PageHeader, Tabs, TabsContent, TabsList, TabsTrigger } from "@saas/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactElement } from "react";

import { useSession } from "../components/app-shell";
import {
  EmailAndGoogleSection,
  LifecycleSection,
  PasswordSection,
  ProfileSection,
  SessionsSection,
  TwoFactorSection,
} from "../components/settings-sections";
import { apiClient } from "../lib/client";
import { useWebTranslator, type WebMessageKey } from "../lib/i18n";
import { queryKeys, shouldRetryQuery } from "../lib/query-keys";

type SettingsTab = "account" | "security" | "data";

const TAB_DESCRIPTIONS: Record<SettingsTab, WebMessageKey> = {
  account: "settings.tabAccountDescription",
  security: "settings.tabSecurityDescription",
  data: "settings.tabDataDescription",
};

function toSettingsTab(value: string): SettingsTab {
  if (value === "security" || value === "data") {
    return value;
  }
  return "account";
}

function SettingsAccountTab({
  session,
  onReload,
  onUpdated,
}: {
  readonly session: ReturnType<typeof useSession>;
  readonly onReload: () => Promise<void>;
  readonly onUpdated: (next: ReturnType<typeof useSession>) => void;
}): ReactElement {
  return (
    <TabsContent value="account" className="flex flex-col gap-6">
      <ProfileSection session={session} onUpdated={onUpdated} />
      <EmailAndGoogleSection session={session} onUpdated={onUpdated} />
      <PasswordSection hasPassword={session.hasPassword} onReload={onReload} />
    </TabsContent>
  );
}

function SettingsSecurityAndDataTabs({
  session,
  sessionsQuery,
  exportQuery,
  onReload,
}: {
  readonly session: ReturnType<typeof useSession>;
  readonly sessionsQuery: {
    readonly data: { readonly sessions: readonly SessionRecord[] } | undefined;
    readonly isPending: boolean;
    readonly error: unknown;
    readonly refetch: () => Promise<unknown>;
  };
  readonly exportQuery: {
    readonly data: ExportView | null | undefined;
    readonly isPending: boolean;
    readonly error: unknown;
    readonly refetch: () => Promise<unknown>;
  };
  readonly onReload: () => Promise<void>;
}): ReactElement {
  return (
    <>
      <TabsContent value="security" className="flex flex-col gap-6">
        <TwoFactorSection session={session} onReload={onReload} />
        <SessionsSection
          sessions={sessionsQuery.data?.sessions ?? []}
          onReload={onReload}
          isLoading={sessionsQuery.isPending}
          error={sessionsQuery.error}
          onRetry={() => void sessionsQuery.refetch()}
        />
      </TabsContent>

      <TabsContent value="data" className="flex flex-col gap-6">
        <LifecycleSection
          freshUntil={session.freshUntil}
          latestExport={exportQuery.data ?? null}
          onReload={onReload}
          exportLoading={exportQuery.isPending}
          exportError={exportQuery.error}
          onRetryExport={() => void exportQuery.refetch()}
        />
      </TabsContent>
    </>
  );
}

function SettingsContent(): ReactElement {
  const session = useSession();
  const translator = useWebTranslator();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<SettingsTab>("account");

  const sessionsQuery = useQuery({
    queryKey: queryKeys.auth.sessions,
    queryFn: () => apiClient.auth.listSessions({}),
    retry: shouldRetryQuery,
  });
  const exportQuery = useQuery({
    queryKey: queryKeys.account.exportStatus,
    queryFn: () => apiClient.account.getExportStatus({}),
    retry: shouldRetryQuery,
  });

  async function reloadAll(): Promise<void> {
    await queryClient.invalidateQueries({ queryKey: queryKeys.auth.session });
    await sessionsQuery.refetch();
    await exportQuery.refetch();
  }

  return (
    <>
      <PageHeader
        title={translator.format("settings.title")}
        subtitle={translator.format("settings.subtitle")}
      />
      <Tabs
        value={activeTab}
        onValueChange={(next) => setActiveTab(toSettingsTab(next))}
      >
        <TabsList help={translator.format(TAB_DESCRIPTIONS[activeTab])}>
          <TabsTrigger value="account">
            {translator.format("settings.tabAccount")}
          </TabsTrigger>
          <TabsTrigger value="security">
            {translator.format("settings.tabSecurity")}
          </TabsTrigger>
          <TabsTrigger value="data">
            {translator.format("settings.tabData")}
          </TabsTrigger>
        </TabsList>

        <SettingsAccountTab
          session={session}
          onReload={reloadAll}
          onUpdated={(next) =>
            queryClient.setQueryData(queryKeys.auth.session, next)
          }
        />

        <SettingsSecurityAndDataTabs
          session={session}
          sessionsQuery={sessionsQuery}
          exportQuery={exportQuery}
          onReload={reloadAll}
        />
      </Tabs>
    </>
  );
}

export function SettingsPage(): ReactElement {
  return <SettingsContent />;
}

export default SettingsPage;
