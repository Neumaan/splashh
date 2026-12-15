import { limits } from "@saas/config/limits";
import { routes } from "@saas/config/routes";
import { site } from "@saas/config/site";
import { Button, FormField, Input, PasswordInput } from "@saas/ui";
import { useState, type FormEvent, type ReactElement } from "react";
import { Link } from "react-router";

import { useAuthFormSubmit } from "../components/auth-guard";
import {
  AUTH_TEXT_LINK_CLASSES,
  AuthEmailDivider,
  AuthLayout,
} from "../components/auth-layout";
import { FormRootError, FormSubmitButton } from "../components/forms";
import { TurnstileField } from "../components/turnstile";
import { authHttp } from "../lib/client";
import { useWebTranslator, type WebTranslator } from "../lib/i18n";

interface TotpChallengeFormProps {
  readonly code: string;
  readonly useRecoveryCode: boolean;
  readonly error: string | null;
  readonly submitting: boolean;
  readonly onCodeChange: (value: string) => void;
  readonly onToggleMode: () => void;
  readonly onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

function TotpChallengeForm({
  code,
  useRecoveryCode,
  error,
  submitting,
  onCodeChange,
  onToggleMode,
  onSubmit,
}: TotpChallengeFormProps): ReactElement {
  const translator = useWebTranslator();
  const codeLabel = useRecoveryCode
    ? translator.format("auth.recoveryCodeLabel")
    : translator.format("auth.totpCodeLabel", {
        digits: limits.auth.totpDigits,
      });

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
      <FormField id="totp-code" label={codeLabel} required>
        <Input
          type="text"
          autoComplete="one-time-code"
          required
          value={code}
          onChange={(event) => onCodeChange(event.target.value)}
        />
      </FormField>
      <FormRootError message={error} />
      <FormSubmitButton
        variant="brand"
        className="w-full"
        isSubmitting={submitting}
      >
        {translator.format("auth.totpVerifySubmit")}
      </FormSubmitButton>
      <Button
        type="button"
        variant="ghost"
        className="w-full"
        onClick={onToggleMode}
      >
        {useRecoveryCode
          ? translator.format("auth.useAuthenticatorCode")
          : translator.format("auth.useRecoveryCode")}
      </Button>
    </form>
  );
}

interface CredentialsSignInFormProps {
  readonly email: string;
  readonly password: string;
  readonly error: string | null;
  readonly submitting: boolean;
  readonly onEmailChange: (value: string) => void;
  readonly onPasswordChange: (value: string) => void;
  readonly onTurnstile: (token: string) => void;
  readonly onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

function CredentialsSignInForm({
  email,
  password,
  error,
  submitting,
  onEmailChange,
  onPasswordChange,
  onTurnstile,
  onSubmit,
}: CredentialsSignInFormProps): ReactElement {
  const translator = useWebTranslator();

  return (
    <div className="flex flex-col gap-4">
      <Button
        type="button"
        variant="secondary"
        className="w-full"
        disabled={submitting}
        onClick={() =>
          void authHttp.startGoogleSignIn(
            `${site.urls.app}${routes.app.home()}`,
          )
        }
      >
        {translator.format("auth.googleSignIn")}
      </Button>
      <AuthEmailDivider />
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        <FormField
          id="signin-email"
          label={translator.format("auth.emailLabel")}
          required
        >
          <Input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => onEmailChange(event.target.value)}
          />
        </FormField>
        <FormField
          id="signin-password"
          label={translator.format("auth.passwordLabel")}
          required
        >
          <PasswordInput
            autoComplete="current-password"
            required
            showLabel={translator.format("auth.showPassword")}
            hideLabel={translator.format("auth.hidePassword")}
            value={password}
            onChange={(event) => onPasswordChange(event.target.value)}
          />
        </FormField>
        <TurnstileField onToken={onTurnstile} />
        <FormRootError message={error} />
        <FormSubmitButton
          variant="brand"
          className="w-full"
          isSubmitting={submitting}
        >
          {translator.format("auth.signInSubmit")}
        </FormSubmitButton>
      </form>
    </div>
  );
}

function SignInFooter({
  translator,
}: {
  readonly translator: WebTranslator;
}): ReactElement {
  return (
    <nav
      aria-label={translator.format("auth.signInDocumentTitle")}
      className="flex w-full flex-wrap items-center justify-between gap-2"
    >
      <Link to={routes.app.forgotPassword()} className={AUTH_TEXT_LINK_CLASSES}>
        {translator.format("auth.forgotPasswordLink")}
      </Link>
      <Link to={routes.app.signUp()} className={AUTH_TEXT_LINK_CLASSES}>
        {translator.format("auth.needAccountLink")}
      </Link>
    </nav>
  );
}

function resolveSignInHeader(
  needsTotp: boolean,
  useRecoveryCode: boolean,
  translator: WebTranslator,
): { readonly title: string; readonly subtitle: string | undefined } {
  if (!needsTotp) {
    return {
      title: translator.format("auth.signInTitle", { productName: site.name }),
      subtitle: translator.format("auth.signInSubtitle", {
        productName: site.name,
      }),
    };
  }
  return {
    title: useRecoveryCode
      ? translator.format("auth.recoveryCodePromptTitle")
      : translator.format("auth.totpPromptTitle"),
    subtitle: undefined,
  };
}

export function SignInPage(): ReactElement {
  const translator = useWebTranslator();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [needsTotp, setNeedsTotp] = useState(false);
  const [useRecoveryCode, setUseRecoveryCode] = useState(false);
  const {
    turnstileToken,
    setTurnstileToken,
    error,
    setError,
    submitting,
    submitAuthAction,
  } = useAuthFormSubmit(routes.app.home());

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const run = () => {
      if (!needsTotp) {
        return authHttp.signInEmail({ email, password, turnstileToken });
      }
      return useRecoveryCode
        ? authHttp.verifyBackupCode(totpCode)
        : authHttp.verifyTotp(totpCode);
    };
    void submitAuthAction(run, (res) => {
      if (!needsTotp && res.twoFactorRedirect === true) {
        setNeedsTotp(true);
        return true;
      }
      return false;
    }).catch(() => {
      setError(translator.format("common.submitError"));
    });
  }

  function handleToggleMode(): void {
    setUseRecoveryCode((prev) => !prev);
    setTotpCode("");
    setError(null);
  }

  const header = resolveSignInHeader(needsTotp, useRecoveryCode, translator);

  return (
    <AuthLayout
      title={header.title}
      subtitle={header.subtitle}
      showEmbeddedBrowserGuidance={!needsTotp}
      footer={<SignInFooter translator={translator} />}
    >
      {needsTotp ? (
        <TotpChallengeForm
          code={totpCode}
          useRecoveryCode={useRecoveryCode}
          error={error}
          submitting={submitting}
          onCodeChange={setTotpCode}
          onToggleMode={handleToggleMode}
          onSubmit={handleSubmit}
        />
      ) : (
        <CredentialsSignInForm
          email={email}
          password={password}
          error={error}
          submitting={submitting}
          onEmailChange={setEmail}
          onPasswordChange={setPassword}
          onTurnstile={setTurnstileToken}
          onSubmit={handleSubmit}
        />
      )}
    </AuthLayout>
  );
}

export default SignInPage;
