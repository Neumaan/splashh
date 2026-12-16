import { limits } from "@saas/config/limits";
import { routes } from "@saas/config/routes";
import { AlertBanner, Button, FormField, PasswordInput } from "@saas/ui";
import { useState, type FormEvent, type ReactElement } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";

import {
  AUTH_TEXT_LINK_CLASSES,
  AuthLayout,
  validatePasswordLength,
} from "../components/auth-layout";
import { FormRootError, FormSubmitButton } from "../components/forms";
import { authHttp } from "../lib/client";
import { useWebTranslator } from "../lib/i18n";

function MissingResetTokenBanner(): ReactElement {
  const translator = useWebTranslator();
  return (
    <AlertBanner
      tone="danger"
      role="alert"
      action={
        <Button asChild variant="secondary" size="sm">
          <Link to={routes.app.forgotPassword()}>
            {translator.format("auth.requestResetSubmit")}
          </Link>
        </Button>
      }
    >
      {translator.format("auth.missingResetToken")}
    </AlertBanner>
  );
}

interface ResetPasswordFormProps {
  readonly newPassword: string;
  readonly passwordError: string | undefined;
  readonly error: string | null;
  readonly submitting: boolean;
  readonly onPasswordChange: (value: string) => void;
  readonly onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

function ResetPasswordForm({
  newPassword,
  passwordError,
  error,
  submitting,
  onPasswordChange,
  onSubmit,
}: ResetPasswordFormProps): ReactElement {
  const translator = useWebTranslator();

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
      <FormField
        id="reset-password"
        label={translator.format("auth.newPasswordLabel")}
        hint={translator.format("auth.passwordHint", {
          minLength: limits.auth.passwordMinLength,
          maxLength: limits.auth.passwordMaxLength,
        })}
        error={passwordError}
        required
      >
        <PasswordInput
          autoComplete="new-password"
          minLength={limits.auth.passwordMinLength}
          maxLength={limits.auth.passwordMaxLength}
          required
          showLabel={translator.format("auth.showPassword")}
          hideLabel={translator.format("auth.hidePassword")}
          value={newPassword}
          onChange={(event) => onPasswordChange(event.target.value)}
        />
      </FormField>
      <FormRootError message={error} />
      <FormSubmitButton
        variant="brand"
        className="w-full"
        isSubmitting={submitting}
      >
        {translator.format("auth.resetConfirmSubmit")}
      </FormSubmitButton>
    </form>
  );
}

export function ResetPasswordPage(): ReactElement {
  const translator = useWebTranslator();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get("token") ?? "";
  const [newPassword, setNewPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | undefined>(
    undefined,
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    setError(null);
    const validationError = validatePasswordLength(newPassword, translator);
    setPasswordError(validationError);
    if (validationError !== undefined) {
      return;
    }
    setSubmitting(true);
    try {
      const result = await authHttp.resetPassword({ newPassword, token });
      if (!result.ok) {
        setError(result.message ?? translator.format("common.submitError"));
        return;
      }
      await navigate(routes.app.signIn());
    } catch {
      setError(translator.format("common.submitError"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title={translator.format("auth.resetPasswordTitle")}
      subtitle={translator.format("auth.resetPasswordSubtitle")}
      footer={
        <Link to={routes.app.signIn()} className={AUTH_TEXT_LINK_CLASSES}>
          {translator.format("auth.signInSubmit")}
        </Link>
      }
    >
      {token.length === 0 ? (
        <MissingResetTokenBanner />
      ) : (
        <ResetPasswordForm
          newPassword={newPassword}
          passwordError={passwordError}
          error={error}
          submitting={submitting}
          onPasswordChange={setNewPassword}
          onSubmit={(event) => void handleSubmit(event)}
        />
      )}
    </AuthLayout>
  );
}

export default ResetPasswordPage;
