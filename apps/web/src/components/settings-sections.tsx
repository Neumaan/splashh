import type {
  ExportView,
  SessionRecord,
  SessionView,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import { routes } from "@saas/config/routes";
import { site } from "@saas/config/site";
import { isValidTimeZone } from "@saas/i18n";
import {
  AlertBanner,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  FormField,
  Input,
  ListRow,
  QuietPanel,
  StatusChip,
  type BadgeTone,
} from "@saas/ui";
import {
  lazy,
  Suspense,
  useState,
  type FormEvent,
  type ReactElement,
} from "react";
import { useNavigate } from "react-router";

import { resolveClerkPublishableKey } from "../env";
import { apiClient } from "../lib/client";
import { useDirtyWorkEntry } from "../lib/dirty-work";
import { parseApiError } from "../lib/error-map";
import { useWebI18n, useWebTranslator, type WebMessageKey } from "../lib/i18n";
import { QueryStateView, StatusFlash, TypedConfirmDialog } from "./feedback";
import { FormRootError } from "./forms";

const LazyClerkUserProfile = lazy(async () => ({
  default: (await import("./clerk-session-provider")).ClerkUserProfile,
}));

const EXPORT_STATUS_TONE: Record<ExportView["status"], BadgeTone> = {
  pending: "info",
  processing: "info",
  ready: "good",
  failed: "warn",
};

const EXPORT_STATUS_KEY: Record<ExportView["status"], WebMessageKey> = {
  pending: "settings.exportStatusPending",
  processing: "settings.exportStatusProcessing",
  ready: "settings.exportStatusReady",
  failed: "settings.exportStatusFailed",
};

function isFutureTimestamp(isoTimestamp: string | null | undefined): boolean {
  if (isoTimestamp === null || isoTimestamp === undefined) {
    return false;
  }
  const timestampMs = Date.parse(isoTimestamp);
  return Number.isFinite(timestampMs) && timestampMs > Date.now();
}

function useAsyncActionState() {
  const translator = useWebTranslator();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function run(
    task: () => Promise<string | null>,
    onFailure?: () => void,
  ): Promise<boolean> {
    setError(null);
    setNotice(null);
    setPending(true);
    try {
      const nextNotice = await task();
      if (nextNotice !== null) {
        setNotice(nextNotice);
      }
      return true;
    } catch (err) {
      onFailure?.();
      setError(parseApiError(err, translator).message);
      return false;
    } finally {
      setPending(false);
    }
  }

  return { error, setError, notice, setNotice, pending, run, translator };
}

function validateProfileFields(
  name: string,
  timezone: string,
  translator: ReturnType<typeof useAsyncActionState>["translator"],
): {
  readonly nameError: string | null;
  readonly timezoneError: string | null;
} {
  const nameError =
    name.trim().length === 0 ? translator.format("errors.fieldInvalid") : null;
  const timezoneError = isValidTimeZone(timezone)
    ? null
    : translator.format("settings.timezoneInvalid");
  return { nameError, timezoneError };
}

function useProfileForm(
  session: SessionView,
  onUpdated: (next: SessionView) => void,
) {
  const action = useAsyncActionState();
  const [name, setName] = useState(session.name);
  const [timezone, setTimezone] = useState(session.timezone);
  const [nameError, setNameError] = useState<string | null>(null);
  const [timezoneError, setTimezoneError] = useState<string | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);

  useDirtyWorkEntry({
    id: "settings-profile",
    isDirty: name !== session.name || timezone !== session.timezone,
    isPendingSave: action.pending,
    hasSaveFailed: saveFailed,
  });

  async function handleSave(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const issues = validateProfileFields(name, timezone, action.translator);
    setNameError(issues.nameError);
    setTimezoneError(issues.timezoneError);
    if (issues.nameError !== null || issues.timezoneError !== null) {
      return;
    }
    await action.run(
      async () => {
        const updated = await apiClient.account.updateProfile({
          name: name.trim(),
          timezone: timezone.trim(),
        });
        setName(updated.name);
        setTimezone(updated.timezone);
        setSaveFailed(false);
        onUpdated(updated);
        return action.translator.format("settings.profileSaved");
      },
      () => setSaveFailed(true),
    );
  }

  return {
    ...action,
    name,
    timezone,
    nameError,
    timezoneError,
    setName: (next: string) => {
      setName(next);
      setSaveFailed(false);
    },
    setTimezone: (next: string) => {
      setTimezone(next);
      setSaveFailed(false);
    },
    handleSave,
  };
}

function ProfileFields({
  profile,
}: {
  readonly profile: ReturnType<typeof useProfileForm>;
}): ReactElement {
  return (
    <>
      <FormField
        id="settings-name"
        label={profile.translator.format("auth.nameLabel")}
        error={profile.nameError}
        required
      >
        <Input
          type="text"
          value={profile.name}
          onChange={(event) => profile.setName(event.target.value)}
        />
      </FormField>
      <FormField
        id="settings-timezone"
        label={profile.translator.format("settings.timezoneLabel")}
        hint={profile.translator.format("settings.timezoneHint")}
        error={profile.timezoneError}
        required
      >
        <Input
          type="text"
          value={profile.timezone}
          onChange={(event) => profile.setTimezone(event.target.value)}
        />
      </FormField>
    </>
  );
}

export function ProfileSection({
  session,
  onUpdated,
}: {
  readonly session: SessionView;
  readonly onUpdated: (next: SessionView) => void;
}): ReactElement {
  const profile = useProfileForm(session, onUpdated);

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {profile.translator.format("settings.profileHeading")}
        </CardTitle>
        <CardDescription>
          {profile.translator.format("settings.profileDescription")}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={(event) => void profile.handleSave(event)}
          noValidate
          className="flex flex-col gap-4"
        >
          <FormRootError message={profile.error} />
          <StatusFlash message={profile.notice} />
          <ProfileFields profile={profile} />
          <div>
            <Button type="submit" variant="primary" loading={profile.pending}>
              {profile.translator.format("settings.saveProfile")}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

/**
 * Email addresses, connected OAuth providers, password, and 2FA are managed
 * directly by Clerk so account security state never diverges from the IdP.
 */
export function ClerkAccountSection(): ReactElement {
  const translator = useWebTranslator();
  const clerkEnabled = resolveClerkPublishableKey() !== undefined;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{translator.format("settings.passwordHeading")}</CardTitle>
        <CardDescription>
          {translator.format("settings.tabSecurityDescription")}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {clerkEnabled ? (
          <div className="overflow-x-auto">
            <Suspense fallback={null}>
              <LazyClerkUserProfile />
            </Suspense>
          </div>
        ) : (
          <AlertBanner tone="info">
            {translator.format("shell.errorDescription")}
          </AlertBanner>
        )}
      </CardContent>
    </Card>
  );
}

function useSessionRevocation(onReload: () => Promise<void>) {
  const action = useAsyncActionState();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [revokingOthers, setRevokingOthers] = useState(false);

  function revokeOne(sessionId: string): void {
    setBusyId(sessionId);
    void action
      .run(async () => {
        await apiClient.auth.revokeSession({ sessionId });
        await onReload();
        return action.translator.format("settings.sessionRevokedNotice");
      })
      .finally(() => setBusyId(null));
  }

  function revokeOthers(): void {
    setRevokingOthers(true);
    void action
      .run(async () => {
        await apiClient.auth.revokeOtherSessions({});
        await onReload();
        return action.translator.format("settings.sessionsRevokedNotice");
      })
      .finally(() => setRevokingOthers(false));
  }

  return { ...action, busyId, revokingOthers, revokeOne, revokeOthers };
}

function SessionListItem({
  item,
  expiresDate,
  revocation,
}: {
  readonly item: SessionRecord;
  readonly expiresDate: string;
  readonly revocation: ReturnType<typeof useSessionRevocation>;
}): ReactElement {
  return (
    <ListRow
      title={item.userAgent ?? item.id}
      note={revocation.translator.format("settings.sessionExpiresLabel", {
        date: expiresDate,
      })}
      trailing={
        item.current ? (
          <StatusChip
            tone="good"
            label={revocation.translator.format("settings.currentBadge")}
          />
        ) : (
          <Button
            variant="secondary"
            size="sm"
            loading={revocation.busyId === item.id}
            onClick={() => revocation.revokeOne(item.id)}
          >
            {revocation.translator.format("settings.revokeSessionButton")}
          </Button>
        )
      }
    />
  );
}

export function SessionsSection({
  sessions,
  onReload,
  isLoading = false,
  error = null,
  onRetry,
}: {
  readonly sessions: readonly SessionRecord[];
  readonly onReload: () => Promise<void>;
  readonly isLoading?: boolean | undefined;
  readonly error?: unknown;
  readonly onRetry?: (() => void) | undefined;
}): ReactElement {
  const { formatters } = useWebI18n();
  const revocation = useSessionRevocation(onReload);
  const hasOtherSessions = sessions.some((item) => !item.current);

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {revocation.translator.format("settings.sessionsHeading")}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <FormRootError message={revocation.error} />
        <StatusFlash message={revocation.notice} />
        <QueryStateView
          isLoading={isLoading}
          error={error}
          onRetry={onRetry}
          isEmpty={sessions.length === 0}
          emptyTitle={revocation.translator.format("settings.sessionsEmpty")}
        >
          <ul>
            {sessions.map((item) => (
              <SessionListItem
                key={item.id}
                item={item}
                expiresDate={formatters.formatDate(item.expiresAt)}
                revocation={revocation}
              />
            ))}
          </ul>
        </QueryStateView>
      </CardContent>
      {hasOtherSessions ? (
        <CardFooter>
          <Button
            variant="secondary"
            loading={revocation.revokingOthers}
            onClick={revocation.revokeOthers}
          >
            {revocation.translator.format("settings.revokeOthersButton")}
          </Button>
        </CardFooter>
      ) : null}
    </Card>
  );
}

function useFreshnessDialog(onReload: () => Promise<void>) {
  const action = useAsyncActionState();
  const [open, setOpen] = useState(false);
  const [freshCode, setFreshCode] = useState("");
  const [verifiedNotice, setVerifiedNotice] = useState<string | null>(null);

  function handleRequestOtp(): void {
    void action.run(async () => {
      await apiClient.auth.requestFreshnessChallenge({});
      return action.translator.format("settings.freshnessCodeSentNotice");
    });
  }

  function handleVerify(): void {
    void action.run(async () => {
      await apiClient.auth.verifyFreshnessChallenge({ code: freshCode });
      setOpen(false);
      setFreshCode("");
      setVerifiedNotice(
        action.translator.format("settings.freshnessVerifiedNotice"),
      );
      await onReload();
      return null;
    });
  }

  function handleOpenChange(nextOpen: boolean): void {
    setOpen(nextOpen);
    if (!nextOpen) {
      action.setError(null);
      action.setNotice(null);
    }
  }

  return {
    ...action,
    open,
    freshCode,
    verifiedNotice,
    setFreshCode,
    handleRequestOtp,
    handleVerify,
    handleOpenChange,
  };
}

function FreshnessDialogBody({
  dialog,
}: {
  readonly dialog: ReturnType<typeof useFreshnessDialog>;
}): ReactElement {
  return (
    <div className="mt-4 flex flex-col gap-4">
      <FormRootError message={dialog.error} />
      <StatusFlash message={dialog.notice} />
      <div>
        <Button
          variant="secondary"
          loading={dialog.pending}
          onClick={dialog.handleRequestOtp}
        >
          {dialog.translator.format("settings.freshnessOtpButton")}
        </Button>
      </div>
      <FormField
        id="settings-freshness-code"
        label={dialog.translator.format("settings.freshnessCodeLabel")}
      >
        <Input
          type="text"
          autoComplete="one-time-code"
          value={dialog.freshCode}
          onChange={(event) => dialog.setFreshCode(event.target.value)}
        />
      </FormField>
    </div>
  );
}

function FreshnessModalDialog({
  dialog,
}: {
  readonly dialog: ReturnType<typeof useFreshnessDialog>;
}): ReactElement {
  return (
    <Dialog open={dialog.open} onOpenChange={dialog.handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="secondary">
          {dialog.translator.format("settings.freshnessOpenButton")}
        </Button>
      </DialogTrigger>
      <DialogContent
        closeLabel={dialog.translator.format("settings.freshnessCloseButton")}
      >
        <DialogHeader>
          <DialogTitle>
            {dialog.translator.format("settings.freshnessTitle")}
          </DialogTitle>
          <DialogDescription>
            {dialog.translator.format("settings.freshnessDescription", {
              minutes: limits.auth.recentAuthMinutes,
            })}
          </DialogDescription>
        </DialogHeader>
        <FreshnessDialogBody dialog={dialog} />
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="secondary">
              {dialog.translator.format("settings.freshnessCloseButton")}
            </Button>
          </DialogClose>
          <Button
            variant="primary"
            loading={dialog.pending}
            onClick={dialog.handleVerify}
          >
            {dialog.translator.format("settings.freshnessVerifyButton")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function FreshnessModal({
  freshUntil,
  onReload,
}: {
  readonly freshUntil: string | null | undefined;
  readonly onReload: () => Promise<void>;
}): ReactElement {
  const dialog = useFreshnessDialog(onReload);
  const isFresh = isFutureTimestamp(freshUntil);

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>
            {dialog.translator.format("settings.freshnessTitle")}
          </CardTitle>
          {isFresh ? (
            <StatusChip
              tone="good"
              label={dialog.translator.format("settings.freshnessActiveBadge")}
            />
          ) : null}
        </div>
        <CardDescription>
          {dialog.translator.format("settings.freshnessDescription", {
            minutes: limits.auth.recentAuthMinutes,
          })}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <StatusFlash message={dialog.verifiedNotice} />
      </CardContent>
      <CardFooter>
        <FreshnessModalDialog dialog={dialog} />
      </CardFooter>
    </Card>
  );
}

function ExportStatusPanel({
  latestExport,
}: {
  readonly latestExport: ExportView | null;
}): ReactElement | null {
  const translator = useWebTranslator();
  const { formatters } = useWebI18n();
  if (latestExport === null) {
    return null;
  }
  return (
    <QuietPanel className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-control font-semibold text-ink">
          {translator.format("settings.exportStatusLabel")}
        </span>
        <StatusChip
          tone={EXPORT_STATUS_TONE[latestExport.status]}
          label={translator.format(EXPORT_STATUS_KEY[latestExport.status])}
        />
      </div>
      <p className="text-help text-muted">
        {translator.format("settings.exportRequestedAt", {
          date: formatters.formatDateTime(latestExport.requestedAt),
        })}
      </p>
      {latestExport.expiresAt !== null ? (
        <p className="text-help text-muted">
          {translator.format("settings.exportExpiresAt", {
            date: formatters.formatDateTime(latestExport.expiresAt),
          })}
        </p>
      ) : null}
    </QuietPanel>
  );
}

function ExportCard({
  latestExport,
  onReload,
  isLoading,
  error,
  onRetry,
}: {
  readonly latestExport: ExportView | null;
  readonly onReload: () => Promise<void>;
  readonly isLoading: boolean;
  readonly error: unknown;
  readonly onRetry: (() => void) | undefined;
}): ReactElement {
  const action = useAsyncActionState();

  function handleRequestExport(): void {
    void action.run(async () => {
      await apiClient.account.requestExport({});
      await onReload();
      return action.translator.format("settings.exportRequestedNotice");
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {action.translator.format("settings.exportHeading")}
        </CardTitle>
        <CardDescription>
          {action.translator.format("settings.exportThrottleNote", {
            hours: limits.auth.exportThrottleHours,
          })}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <FormRootError message={action.error} />
        <StatusFlash message={action.notice} />
        <QueryStateView
          isLoading={isLoading}
          error={error}
          onRetry={onRetry}
          isEmpty={latestExport === null}
          emptyTitle={action.translator.format("settings.exportEmptyNotice")}
          emptyDescription=""
        >
          <ExportStatusPanel latestExport={latestExport} />
        </QueryStateView>
      </CardContent>
      <CardFooter>
        <Button
          variant="secondary"
          loading={action.pending}
          onClick={handleRequestExport}
        >
          {action.translator.format("settings.requestExportButton")}
        </Button>
      </CardFooter>
    </Card>
  );
}

function DeletionCard(): ReactElement {
  const action = useAsyncActionState();
  const navigate = useNavigate();

  async function handleConfirmDeletion(): Promise<void> {
    await action.run(async () => {
      await apiClient.account.requestDeletion({ confirm: true });
      await navigate(routes.app.reactivate());
      return null;
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {action.translator.format("settings.deletionHeading")}
        </CardTitle>
        <CardDescription>
          {action.translator.format("settings.deletionWarning", {
            days: limits.deletionGraceDays,
          })}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <FormRootError message={action.error} />
      </CardContent>
      <CardFooter>
        <TypedConfirmDialog
          trigger={
            <Button variant="destructive">
              {action.translator.format("settings.requestDeletionButton")}
            </Button>
          }
          title={action.translator.format("settings.deletionConfirmTitle", {
            productName: site.name,
          })}
          description={action.translator.format(
            "settings.deletionConfirmDescription",
            { days: limits.deletionGraceDays },
          )}
          requiredPhrase={action.translator.format(
            "feedback.typedConfirmPhrase",
          )}
          confirmLabel={action.translator.format(
            "settings.deletionConfirmButton",
          )}
          pending={action.pending}
          onConfirm={handleConfirmDeletion}
        />
      </CardFooter>
    </Card>
  );
}

export function LifecycleSection({
  latestExport,
  onReload,
  freshUntil = null,
  exportLoading = false,
  exportError = null,
  onRetryExport,
}: {
  readonly latestExport: ExportView | null;
  readonly onReload: () => Promise<void>;
  readonly freshUntil?: string | null | undefined;
  readonly exportLoading?: boolean | undefined;
  readonly exportError?: unknown;
  readonly onRetryExport?: (() => void) | undefined;
}): ReactElement {
  return (
    <div className="flex flex-col gap-6">
      <FreshnessModal freshUntil={freshUntil} onReload={onReload} />
      <ExportCard
        latestExport={latestExport}
        onReload={onReload}
        isLoading={exportLoading}
        error={exportError}
        onRetry={onRetryExport}
      />
      <DeletionCard />
    </div>
  );
}
