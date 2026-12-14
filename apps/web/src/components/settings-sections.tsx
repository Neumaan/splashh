import type {
  ExportView,
  SessionRecord,
  SessionView,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import { routes } from "@saas/config/routes";
import { site } from "@saas/config/site";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";

import { apiClient, authHttp } from "../lib/client";
import { messages } from "../messages/en";

export function PasswordSection({
  hasPassword,
  onReload,
}: {
  readonly hasPassword: boolean;
  readonly onReload: () => Promise<void>;
}) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setNotice(null);
    setError(null);
    if (newPassword.length < limits.auth.passwordMinLength) {
      setError(messages.auth.passwordTooShort);
      return;
    }
    try {
      if (hasPassword) {
        const res = await authHttp.changePassword({ currentPassword, newPassword });
        if (!res.ok) {
          setError(res.message ?? messages.common.submitError);
          return;
        }
      } else {
        await apiClient.account.setPassword({ newPassword });
      }
      setCurrentPassword("");
      setNewPassword("");
      setNotice(messages.settings.passwordUpdatedNotice);
      await onReload();
    } catch {
      setError(messages.common.submitError);
    }
  }

  return (
    <section>
      <h2>{messages.settings.passwordHeading}</h2>
      <form onSubmit={(e) => void handleSubmit(e)}>
        {hasPassword ? (
          <div>
            <label htmlFor="settings-current-password">{messages.settings.currentPasswordLabel}</label>
            <input id="settings-current-password" type="password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
          </div>
        ) : null}
        <div>
          <label htmlFor="settings-new-password">{messages.settings.newPasswordLabel}</label>
          <input id="settings-new-password" type="password" required minLength={limits.auth.passwordMinLength} maxLength={limits.auth.passwordMaxLength} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
        </div>
        {error !== null ? <p role="alert">{error}</p> : null}
        {notice !== null ? <p role="status">{notice}</p> : null}
        <button type="submit">
          {hasPassword ? messages.settings.changePasswordButton : messages.settings.setPasswordButton}
        </button>
      </form>
    </section>
  );
}

export function ProfileSection({
  session,
  onUpdated,
}: {
  readonly session: SessionView;
  readonly onUpdated: (next: SessionView) => void;
}) {
  const [name, setName] = useState(session.name);
  const [timezone, setTimezone] = useState(session.timezone);
  const [status, setStatus] = useState<string | null>(null);

  async function handleSave(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setStatus(null);
    const updated = await apiClient.account.updateProfile({ name, timezone });
    onUpdated(updated);
    setStatus(updated.timezone);
  }

  return (
    <section>
      <h2>{messages.settings.profileHeading}</h2>
      <form onSubmit={(e) => void handleSave(e)}>
        <label htmlFor="settings-name">{messages.auth.nameLabel}</label>
        <input
          id="settings-name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <label htmlFor="settings-timezone">{messages.settings.timezoneLabel}</label>
        <input
          id="settings-timezone"
          type="text"
          value={timezone}
          onChange={(e) => setTimezone(e.target.value)}
        />
        <button type="submit">{messages.settings.saveProfile}</button>
        {status !== null ? <span role="status">{status}</span> : null}
      </form>
    </section>
  );
}

function GoogleProviderControls({
  session,
  onUpdated,
  onError,
}: {
  readonly session: SessionView;
  readonly onUpdated: (next: SessionView) => void;
  readonly onError: (msg: string | null) => void;
}) {
  const hasGoogle = session.linkedProviders.includes("google");

  async function handleUnlink(): Promise<void> {
    onError(null);
    try {
      await apiClient.account.unlinkGoogle({});
      const refreshed = await apiClient.auth.session({});
      if (refreshed !== null) {
        onUpdated(refreshed);
      }
    } catch {
      onError(messages.common.submitError);
    }
  }

  return (
    <>
      <h2>{messages.settings.googleHeading}</h2>
      <p>
        {hasGoogle
          ? messages.settings.googleLinked
          : messages.settings.googleNotLinked}
      </p>
      {hasGoogle ? (
        <button
          type="button"
          disabled={!session.hasPassword}
          onClick={() => void handleUnlink()}
        >
          {messages.settings.unlinkGoogleButton}
        </button>
      ) : (
        <button
          type="button"
          onClick={() =>
            void authHttp.linkGoogle(`${site.urls.app}${routes.app.settings()}`)
          }
        >
          {messages.settings.linkGoogleButton}
        </button>
      )}
    </>
  );
}

export function EmailAndGoogleSection({
  session,
  onUpdated,
}: {
  readonly session: SessionView;
  readonly onUpdated: (next: SessionView) => void;
}) {
  const [newEmail, setNewEmail] = useState(session.email);
  const [error, setError] = useState<string | null>(null);

  async function handleEmailChange(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    try {
      onUpdated(await apiClient.account.changeEmail({ newEmail }));
    } catch {
      setError(messages.common.submitError);
    }
  }

  return (
    <section>
      <h2>{messages.settings.emailHeading}</h2>
      <form onSubmit={(e) => void handleEmailChange(e)}>
        <label htmlFor="settings-email">{messages.settings.newEmailLabel}</label>
        <input
          id="settings-email"
          type="email"
          value={newEmail}
          onChange={(e) => setNewEmail(e.target.value)}
        />
        <button type="submit">{messages.settings.changeEmailButton}</button>
      </form>
      <GoogleProviderControls
        session={session}
        onUpdated={onUpdated}
        onError={setError}
      />
      {error !== null ? <p role="alert">{error}</p> : null}
    </section>
  );
}

function TwoFactorEnrollControls({
  hasPassword,
  password,
  onPassword,
  onEnable,
}: {
  readonly hasPassword: boolean;
  readonly password: string;
  readonly onPassword: (v: string) => void;
  readonly onEnable: () => void;
}) {
  return (
    <div>
      {hasPassword ? (
        <input
          aria-label={messages.auth.passwordLabel}
          type="password"
          value={password}
          onChange={(e) => onPassword(e.target.value)}
        />
      ) : null}
      <button type="button" onClick={onEnable}>
        {messages.settings.enableTwoFactorButton}
      </button>
    </div>
  );
}

function TwoFactorActiveControls({
  hasPassword,
  password,
  onPassword,
  code,
  onCode,
  onDisable,
  onRegen,
}: {
  readonly hasPassword: boolean;
  readonly password: string;
  readonly onPassword: (v: string) => void;
  readonly code: string;
  readonly onCode: (v: string) => void;
  readonly onDisable: () => void;
  readonly onRegen: () => void;
}) {
  return (
    <div>
      {hasPassword ? (
        <input
          aria-label={messages.settings.currentPasswordLabel}
          type="password"
          value={password}
          onChange={(e) => onPassword(e.target.value)}
        />
      ) : null}
      <input
        aria-label={messages.auth.totpCodeLabel}
        type="text"
        value={code}
        onChange={(e) => onCode(e.target.value)}
      />
      <button type="button" onClick={onDisable}>
        {messages.settings.disableTwoFactorButton}
      </button>
      <button type="button" onClick={onRegen}>
        {messages.settings.regenerateBackupCodesButton}
      </button>
    </div>
  );
}

function TwoFactorConfirmPanel({
  totpUri,
  code,
  onCode,
  onVerify,
}: {
  readonly totpUri: string;
  readonly code: string;
  readonly onCode: (v: string) => void;
  readonly onVerify: () => void;
}) {
  return (
    <div>
      <code>{totpUri}</code>
      <input
        aria-label={messages.auth.totpCodeLabel}
        type="text"
        value={code}
        onChange={(e) => onCode(e.target.value)}
      />
      <button type="button" onClick={onVerify}>
        {messages.settings.confirmTwoFactorButton}
      </button>
    </div>
  );
}

function BackupCodesPanel({ codes }: { readonly codes: readonly string[] }) {
  if (codes.length === 0) {
    return null;
  }
  return (
    <div>
      <h3>{messages.settings.backupCodesTitle}</h3>
      <ul>
        {codes.map((entry) => (
          <li key={entry}>
            <code>{entry}</code>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function TwoFactorSection({
  session,
  onReload,
}: {
  readonly session: SessionView;
  readonly onReload: () => Promise<void>;
}) {
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [totpUri, setTotpUri] = useState<string | null>(null);
  const [backupCodes, setBackupCodes] = useState<readonly string[]>([]);
  const [error, setError] = useState<string | null>(null);

  async function handleEnable(): Promise<void> {
    setError(null);
    const res = await authHttp.enableTwoFactor(session.hasPassword ? password : undefined);
    if (!res.ok) {
      setError(res.message ?? messages.common.submitError);
      return;
    }
    setTotpUri(res.totpUri ?? null);
    setBackupCodes(res.backupCodes ?? []);
  }

  async function handleVerify(): Promise<void> {
    const res = await authHttp.verifyTotp(code);
    if (!res.ok) {
      setError(res.message ?? messages.common.submitError);
      return;
    }
    setTotpUri(null);
    setCode("");
    await onReload();
  }

  return (
    <section>
      <h2>{messages.settings.twoFactorHeading}</h2>
      <p>{session.twoFactorEnabled ? messages.settings.twoFactorEnabled : messages.settings.twoFactorDisabled}</p>
      {!session.twoFactorEnabled && totpUri === null ? (
        <TwoFactorEnrollControls hasPassword={session.hasPassword} password={password} onPassword={setPassword} onEnable={() => void handleEnable()} />
      ) : null}
      {totpUri !== null ? (
        <TwoFactorConfirmPanel totpUri={totpUri} code={code} onCode={setCode} onVerify={() => void handleVerify()} />
      ) : null}
      {session.twoFactorEnabled ? (
        <TwoFactorActiveControls
          hasPassword={session.hasPassword}
          password={password}
          onPassword={setPassword}
          code={code}
          onCode={setCode}
          onDisable={() => void apiClient.auth.disableTwoFactor({ code }).then(() => onReload())}
          onRegen={() =>
            void apiClient.auth
              .regenerateBackupCodes(
                session.hasPassword ? { password } : { code },
              )
              .then((res) => setBackupCodes(res.backupCodes))
          }
        />
      ) : null}
      <BackupCodesPanel codes={backupCodes} />
      {error !== null ? <p role="alert">{error}</p> : null}
    </section>
  );
}

export function SessionsSection({
  sessions,
  onReload,
}: {
  readonly sessions: readonly SessionRecord[];
  readonly onReload: () => Promise<void>;
}) {
  return (
    <section>
      <h2>{messages.settings.sessionsHeading}</h2>
      <button
        type="button"
        onClick={() =>
          void apiClient.auth.revokeOtherSessions({}).then(() => onReload())
        }
      >
        {messages.settings.revokeOthersButton}
      </button>
      <ul>
        {sessions.map((item) => (
          <li key={item.id}>
            <span>{item.userAgent ?? item.id}</span>
            {item.current ? (
              <span>{messages.settings.currentBadge}</span>
            ) : (
              <button
                type="button"
                onClick={() =>
                  void apiClient.auth
                    .revokeSession({ sessionId: item.id })
                    .then(() => onReload())
                }
              >
                {messages.settings.revokeSessionButton}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function FreshnessModal({ onReload }: { readonly onReload: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [freshCode, setFreshCode] = useState("");
  return (
    <section>
      <button type="button" onClick={() => setOpen(true)}>
        {messages.settings.freshnessOpenButton}
      </button>
      <dialog open={open} aria-modal={open ? "true" : undefined} aria-label={messages.settings.freshnessTitle}>
        <h2>{messages.settings.freshnessTitle}</h2>
        <button type="button" onClick={() => void apiClient.auth.requestFreshnessChallenge({})}>
          {messages.settings.freshnessOtpButton}
        </button>
        <input aria-label={messages.settings.freshnessCodeLabel} type="text" value={freshCode} onChange={(e) => setFreshCode(e.target.value)} />
        <button
          type="button"
          onClick={() =>
            void apiClient.auth.verifyFreshnessChallenge({ code: freshCode }).then(async () => {
              setOpen(false);
              setFreshCode("");
              await onReload();
            })
          }
        >
          {messages.settings.freshnessVerifyButton}
        </button>
        <button type="button" onClick={() => setOpen(false)}>
          {messages.settings.freshnessCloseButton}
        </button>
      </dialog>
    </section>
  );
}

export function LifecycleSection({
  latestExport,
  onReload,
}: {
  readonly latestExport: ExportView | null;
  readonly onReload: () => Promise<void>;
}) {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  async function runAction(action: () => Promise<void>): Promise<void> {
    setError(null);
    try {
      await action();
    } catch {
      setError(messages.common.submitError);
    }
  }

  return (
    <>
      <FreshnessModal onReload={onReload} />
      <section>
        <h2>{messages.settings.exportHeading}</h2>
        <button
          type="button"
          onClick={() =>
            void runAction(async () => {
              await apiClient.account.requestExport({});
              await onReload();
            })
          }
        >
          {messages.settings.requestExportButton}
        </button>
        {latestExport !== null ? (
          <p>
            {messages.settings.exportStatusLabel}{" "}
            {messages.settings.exportStatuses[latestExport.status]}
          </p>
        ) : null}
      </section>
      <section>
        <h2>{messages.settings.deletionHeading}</h2>
        <p>{messages.settings.deletionWarning}</p>
        <button
          type="button"
          onClick={() =>
            void runAction(async () => {
              await apiClient.account.requestDeletion({ confirm: true });
              await navigate(routes.app.reactivate());
            })
          }
        >
          {messages.settings.requestDeletionButton}
        </button>
      </section>
      {error !== null ? <p role="alert">{error}</p> : null}
    </>
  );
}
