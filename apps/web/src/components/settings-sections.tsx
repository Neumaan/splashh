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
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  CopyButton,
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
  PasswordInput,
  QuietPanel,
  StatusChip,
  type BadgeTone,
} from "@saas/ui";
import { useState, type FormEvent, type ReactElement } from "react";
import { useNavigate } from "react-router";

import { apiClient, authHttp } from "../lib/client";
import { useDirtyWorkEntry } from "../lib/dirty-work";
import { parseApiError } from "../lib/error-map";
import {
  useWebI18n,
  useWebTranslator,
  type WebMessageKey,
  type WebTranslator,
} from "../lib/i18n";
import { QueryStateView, StatusFlash, TypedConfirmDialog } from "./feedback";
import { FormRootError } from "./forms";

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

function validatePasswordLength(
  password: string,
  translator: WebTranslator,
): string | null {
  if (password.length < limits.auth.passwordMinLength) {
    return translator.format("auth.passwordTooShort", {
      minLength: limits.auth.passwordMinLength,
    });
  }
  if (password.length > limits.auth.passwordMaxLength) {
    return translator.format("auth.passwordTooLong", {
      maxLength: limits.auth.passwordMaxLength,
    });
  }
  return null;
}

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

function useEmailChangeForm(
  session: SessionView,
  onUpdated: (next: SessionView) => void,
) {
  const action = useAsyncActionState();
  const [newEmail, setNewEmail] = useState(session.email);
  const [emailError, setEmailError] = useState<string | null>(null);

  async function handleEmailChange(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    setEmailError(null);
    const trimmed = newEmail.trim();
    if (trimmed.length === 0) {
      setEmailError(action.translator.format("errors.fieldInvalid"));
      return;
    }
    await action.run(async () => {
      const updated = await apiClient.account.changeEmail({
        newEmail: trimmed,
      });
      setNewEmail(updated.email);
      onUpdated(updated);
      return action.translator.format("settings.emailSaved");
    });
  }

  return { ...action, newEmail, emailError, setNewEmail, handleEmailChange };
}

function EmailChangeCard({
  session,
  onUpdated,
}: {
  readonly session: SessionView;
  readonly onUpdated: (next: SessionView) => void;
}): ReactElement {
  const form = useEmailChangeForm(session, onUpdated);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{form.translator.format("settings.emailHeading")}</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={(event) => void form.handleEmailChange(event)}
          noValidate
          className="flex flex-col gap-4"
        >
          <FormRootError message={form.error} />
          <StatusFlash message={form.notice} />
          <FormField
            id="settings-email"
            label={form.translator.format("settings.newEmailLabel")}
            error={form.emailError}
            required
          >
            <Input
              type="email"
              autoComplete="email"
              value={form.newEmail}
              onChange={(event) => form.setNewEmail(event.target.value)}
            />
          </FormField>
          <div>
            <Button type="submit" variant="secondary" loading={form.pending}>
              {form.translator.format("settings.changeEmailButton")}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function useGoogleProviderActions(onUpdated: (next: SessionView) => void) {
  const action = useAsyncActionState();

  function handleUnlink(): void {
    void action.run(async () => {
      await apiClient.account.unlinkGoogle({});
      const refreshed = await apiClient.auth.session({});
      if (refreshed !== null) {
        onUpdated(refreshed);
      }
      return null;
    });
  }

  function handleLink(): void {
    void action.run(async () => {
      await authHttp.linkGoogle(`${site.urls.app}${routes.app.settings()}`);
      return null;
    });
  }

  return { ...action, handleUnlink, handleLink };
}

function GoogleProviderControls({
  session,
  onUpdated,
}: {
  readonly session: SessionView;
  readonly onUpdated: (next: SessionView) => void;
}): ReactElement {
  const google = useGoogleProviderActions(onUpdated);
  const hasGoogle = session.linkedProviders.includes("google");

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>
            {google.translator.format("settings.googleHeading")}
          </CardTitle>
          <StatusChip
            tone={hasGoogle ? "good" : "neutral"}
            label={google.translator.format(
              hasGoogle ? "settings.googleLinked" : "settings.googleNotLinked",
            )}
          />
        </div>
      </CardHeader>
      <CardContent>
        <FormRootError message={google.error} />
        {hasGoogle && !session.hasPassword ? (
          <p className="text-help text-muted">
            {google.translator.format("settings.googleUnlinkNeedsPassword")}
          </p>
        ) : null}
      </CardContent>
      <CardFooter>
        {hasGoogle ? (
          <Button
            variant="secondary"
            disabled={!session.hasPassword || google.pending}
            loading={google.pending}
            onClick={google.handleUnlink}
          >
            {google.translator.format("settings.unlinkGoogleButton")}
          </Button>
        ) : (
          <Button
            variant="secondary"
            loading={google.pending}
            onClick={google.handleLink}
          >
            {google.translator.format("settings.linkGoogleButton")}
          </Button>
        )}
      </CardFooter>
    </Card>
  );
}

export function EmailAndGoogleSection({
  session,
  onUpdated,
}: {
  readonly session: SessionView;
  readonly onUpdated: (next: SessionView) => void;
}): ReactElement {
  return (
    <div className="flex flex-col gap-6">
      <EmailChangeCard session={session} onUpdated={onUpdated} />
      <GoogleProviderControls session={session} onUpdated={onUpdated} />
    </div>
  );
}

function usePasswordForm(hasPassword: boolean, onReload: () => Promise<void>) {
  const action = useAsyncActionState();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [currentError, setCurrentError] = useState<string | null>(null);
  const [newError, setNewError] = useState<string | null>(null);

  async function submitUpdate(): Promise<string | null> {
    if (hasPassword) {
      const res = await authHttp.changePassword({
        currentPassword,
        newPassword,
      });
      if (!res.ok) {
        action.setError(
          parseApiError({ status: res.status }, action.translator).message,
        );
        return null;
      }
    } else {
      await apiClient.account.setPassword({ newPassword });
    }
    setCurrentPassword("");
    setNewPassword("");
    await onReload();
    return action.translator.format("settings.passwordUpdatedNotice");
  }

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    setCurrentError(null);
    setNewError(null);
    if (hasPassword && currentPassword.length === 0) {
      setCurrentError(action.translator.format("errors.fieldInvalid"));
      return;
    }
    const lengthIssue = validatePasswordLength(newPassword, action.translator);
    if (lengthIssue !== null) {
      setNewError(lengthIssue);
      return;
    }
    await action.run(submitUpdate);
  }

  return {
    ...action,
    currentPassword,
    newPassword,
    currentError,
    newError,
    setCurrentPassword,
    setNewPassword,
    handleSubmit,
  };
}

function PasswordFields({
  hasPassword,
  form,
}: {
  readonly hasPassword: boolean;
  readonly form: ReturnType<typeof usePasswordForm>;
}): ReactElement {
  return (
    <>
      {hasPassword ? (
        <FormField
          id="settings-current-password"
          label={form.translator.format("settings.currentPasswordLabel")}
          error={form.currentError}
          required
        >
          <PasswordInput
            autoComplete="current-password"
            showLabel={form.translator.format("auth.showPassword")}
            hideLabel={form.translator.format("auth.hidePassword")}
            value={form.currentPassword}
            onChange={(event) => form.setCurrentPassword(event.target.value)}
          />
        </FormField>
      ) : null}
      <FormField
        id="settings-new-password"
        label={form.translator.format("settings.newPasswordLabel")}
        hint={form.translator.format("auth.passwordHint", {
          minLength: limits.auth.passwordMinLength,
          maxLength: limits.auth.passwordMaxLength,
        })}
        error={form.newError}
        required
      >
        <PasswordInput
          autoComplete="new-password"
          minLength={limits.auth.passwordMinLength}
          maxLength={limits.auth.passwordMaxLength}
          showLabel={form.translator.format("auth.showPassword")}
          hideLabel={form.translator.format("auth.hidePassword")}
          value={form.newPassword}
          onChange={(event) => form.setNewPassword(event.target.value)}
        />
      </FormField>
    </>
  );
}

export function PasswordSection({
  hasPassword,
  onReload,
}: {
  readonly hasPassword: boolean;
  readonly onReload: () => Promise<void>;
}): ReactElement {
  const form = usePasswordForm(hasPassword, onReload);

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {form.translator.format("settings.passwordHeading")}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={(event) => void form.handleSubmit(event)}
          noValidate
          className="flex flex-col gap-4"
        >
          <FormRootError message={form.error} />
          <StatusFlash message={form.notice} />
          <PasswordFields hasPassword={hasPassword} form={form} />
          <div>
            <Button type="submit" variant="secondary" loading={form.pending}>
              {form.translator.format(
                hasPassword
                  ? "settings.changePasswordButton"
                  : "settings.setPasswordButton",
              )}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function TwoFactorEnrollControls({
  hasPassword,
  password,
  pending,
  onPassword,
  onEnable,
}: {
  readonly hasPassword: boolean;
  readonly password: string;
  readonly pending: boolean;
  readonly onPassword: (value: string) => void;
  readonly onEnable: () => void;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <div className="flex flex-col gap-4">
      {hasPassword ? (
        <FormField
          id="settings-2fa-enable-password"
          label={translator.format("auth.passwordLabel")}
        >
          <PasswordInput
            autoComplete="current-password"
            showLabel={translator.format("auth.showPassword")}
            hideLabel={translator.format("auth.hidePassword")}
            value={password}
            onChange={(event) => onPassword(event.target.value)}
          />
        </FormField>
      ) : null}
      <div>
        <Button variant="brand" loading={pending} onClick={onEnable}>
          {translator.format("settings.enableTwoFactorButton")}
        </Button>
      </div>
    </div>
  );
}

function TwoFactorConfirmPanel({
  totpUri,
  code,
  pending,
  onCode,
  onVerify,
}: {
  readonly totpUri: string;
  readonly code: string;
  readonly pending: boolean;
  readonly onCode: (value: string) => void;
  readonly onVerify: () => void;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <div className="flex flex-col gap-4">
      <QuietPanel className="flex flex-col gap-2">
        <span className="text-control font-semibold text-ink">
          {translator.format("settings.twoFactorUriLabel")}
        </span>
        <code className="break-all text-help text-ink">{totpUri}</code>
        <div>
          <CopyButton
            value={totpUri}
            label={translator.format("settings.twoFactorUriCopy")}
            copiedLabel={translator.format("settings.twoFactorUriCopied")}
            errorLabel={translator.format("common.copyFailed")}
          />
        </div>
      </QuietPanel>
      <FormField
        id="settings-2fa-confirm-code"
        label={translator.format("auth.totpCodeLabel", {
          digits: limits.auth.totpDigits,
        })}
      >
        <Input
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          value={code}
          onChange={(event) => onCode(event.target.value)}
        />
      </FormField>
      <div>
        <Button variant="brand" loading={pending} onClick={onVerify}>
          {translator.format("settings.confirmTwoFactorButton")}
        </Button>
      </div>
    </div>
  );
}

function TwoFactorActiveControls({
  hasPassword,
  password,
  code,
  pending,
  onPassword,
  onCode,
  onDisable,
  onRegen,
}: {
  readonly hasPassword: boolean;
  readonly password: string;
  readonly code: string;
  readonly pending: boolean;
  readonly onPassword: (value: string) => void;
  readonly onCode: (value: string) => void;
  readonly onDisable: () => void;
  readonly onRegen: () => void;
}): ReactElement {
  const translator = useWebTranslator();
  return (
    <div className="flex flex-col gap-4">
      {hasPassword ? (
        <FormField
          id="settings-2fa-active-password"
          label={translator.format("settings.currentPasswordLabel")}
        >
          <PasswordInput
            autoComplete="current-password"
            showLabel={translator.format("auth.showPassword")}
            hideLabel={translator.format("auth.hidePassword")}
            value={password}
            onChange={(event) => onPassword(event.target.value)}
          />
        </FormField>
      ) : null}
      <FormField
        id="settings-2fa-active-code"
        label={translator.format("auth.totpCodeLabel", {
          digits: limits.auth.totpDigits,
        })}
      >
        <Input
          type="text"
          autoComplete="one-time-code"
          value={code}
          onChange={(event) => onCode(event.target.value)}
        />
      </FormField>
      <div className="flex flex-wrap gap-2">
        <Button variant="destructive" loading={pending} onClick={onDisable}>
          {translator.format("settings.disableTwoFactorButton")}
        </Button>
        <Button variant="secondary" loading={pending} onClick={onRegen}>
          {translator.format("settings.regenerateBackupCodesButton")}
        </Button>
      </div>
    </div>
  );
}

function BackupCodesPanel({
  codes,
  onClear,
}: {
  readonly codes: readonly string[];
  readonly onClear: () => void;
}): ReactElement | null {
  const translator = useWebTranslator();
  if (codes.length === 0) {
    return null;
  }
  return (
    <QuietPanel className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h3 className="text-body font-bold text-ink">
          {translator.format("settings.backupCodesTitle")}
        </h3>
        <p className="text-help text-muted">
          {translator.format("settings.twoFactorBackupOneTimeHint")}
        </p>
      </div>
      <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        {codes.map((entry) => (
          <li key={entry}>
            <code className="text-control font-semibold text-ink">{entry}</code>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        <CopyButton
          value={codes.join("\n")}
          label={translator.format("settings.twoFactorBackupCopyAll")}
          copiedLabel={translator.format("settings.twoFactorBackupCopied")}
          errorLabel={translator.format("common.copyFailed")}
        />
        <Button variant="secondary" size="sm" onClick={onClear}>
          {translator.format("common.close")}
        </Button>
      </div>
    </QuietPanel>
  );
}

interface TwoFactorActionFields {
  readonly password: string;
  readonly code: string;
  readonly resetInputs: () => void;
  readonly setTotpUri: (uri: string | null) => void;
  readonly setBackupCodes: (codes: readonly string[]) => void;
}

function useTwoFactorEnrollmentActions(
  session: SessionView,
  onReload: () => Promise<void>,
  action: ReturnType<typeof useAsyncActionState>,
  fields: TwoFactorActionFields,
) {
  function handleEnable(): void {
    void action.run(async () => {
      const res = await authHttp.enableTwoFactor(
        session.hasPassword ? fields.password : undefined,
      );
      if (!res.ok) {
        action.setError(
          parseApiError({ status: res.status }, action.translator).message,
        );
        return null;
      }
      fields.setTotpUri(res.totpUri ?? null);
      fields.setBackupCodes(res.backupCodes ?? []);
      return null;
    });
  }

  function handleVerify(): void {
    void action.run(async () => {
      const res = await authHttp.verifyTotp(fields.code);
      if (!res.ok) {
        action.setError(
          parseApiError({ status: res.status }, action.translator).message,
        );
        return null;
      }
      fields.setTotpUri(null);
      fields.resetInputs();
      await onReload();
      return action.translator.format("settings.twoFactorEnabledNotice");
    });
  }

  return { handleEnable, handleVerify };
}

function useTwoFactorActions(
  session: SessionView,
  onReload: () => Promise<void>,
  action: ReturnType<typeof useAsyncActionState>,
  fields: TwoFactorActionFields,
) {
  const enrollment = useTwoFactorEnrollmentActions(
    session,
    onReload,
    action,
    fields,
  );

  function handleDisable(): void {
    void action.run(async () => {
      await apiClient.auth.disableTwoFactor({ code: fields.code });
      fields.setBackupCodes([]);
      fields.resetInputs();
      await onReload();
      return action.translator.format("settings.twoFactorDisabledNotice");
    });
  }

  function handleRegenerate(): void {
    void action.run(async () => {
      const res = await apiClient.auth.regenerateBackupCodes(
        session.hasPassword
          ? { password: fields.password }
          : { code: fields.code },
      );
      fields.setBackupCodes(res.backupCodes);
      fields.resetInputs();
      return null;
    });
  }

  return { ...enrollment, handleDisable, handleRegenerate };
}

function useTwoFactorState(
  session: SessionView,
  onReload: () => Promise<void>,
) {
  const action = useAsyncActionState();
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [totpUri, setTotpUri] = useState<string | null>(null);
  const [backupCodes, setBackupCodes] = useState<readonly string[]>([]);
  const handlers = useTwoFactorActions(session, onReload, action, {
    password,
    code,
    resetInputs: () => {
      setCode("");
      setPassword("");
    },
    setTotpUri,
    setBackupCodes,
  });

  return {
    ...action,
    password,
    code,
    totpUri,
    backupCodes,
    setPassword,
    setCode,
    clearBackupCodes: () => setBackupCodes([]),
    ...handlers,
  };
}

function TwoFactorHeader({
  enabled,
  translator,
}: {
  readonly enabled: boolean;
  readonly translator: ReturnType<typeof useAsyncActionState>["translator"];
}): ReactElement {
  return (
    <CardHeader>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle>{translator.format("settings.twoFactorHeading")}</CardTitle>
        <StatusChip
          tone={enabled ? "good" : "neutral"}
          label={translator.format(
            enabled
              ? "settings.twoFactorEnabled"
              : "settings.twoFactorDisabled",
          )}
        />
      </div>
    </CardHeader>
  );
}

export function TwoFactorSection({
  session,
  onReload,
}: {
  readonly session: SessionView;
  readonly onReload: () => Promise<void>;
}): ReactElement {
  const state = useTwoFactorState(session, onReload);

  return (
    <Card>
      <TwoFactorHeader
        enabled={session.twoFactorEnabled}
        translator={state.translator}
      />
      <CardContent>
        <FormRootError message={state.error} />
        <StatusFlash message={state.notice} />
        {!session.twoFactorEnabled && state.totpUri === null ? (
          <TwoFactorEnrollControls
            hasPassword={session.hasPassword}
            password={state.password}
            pending={state.pending}
            onPassword={state.setPassword}
            onEnable={state.handleEnable}
          />
        ) : null}
        {state.totpUri !== null ? (
          <TwoFactorConfirmPanel
            totpUri={state.totpUri}
            code={state.code}
            pending={state.pending}
            onCode={state.setCode}
            onVerify={state.handleVerify}
          />
        ) : null}
        {session.twoFactorEnabled ? (
          <TwoFactorActiveControls
            hasPassword={session.hasPassword}
            password={state.password}
            code={state.code}
            pending={state.pending}
            onPassword={state.setPassword}
            onCode={state.setCode}
            onDisable={state.handleDisable}
            onRegen={state.handleRegenerate}
          />
        ) : null}
        <BackupCodesPanel
          codes={state.backupCodes}
          onClear={state.clearBackupCodes}
        />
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
