import { routes } from "@saas/config/routes";
import { site } from "@saas/config/site";
import { FormField, Input } from "@saas/ui";
import { useState, type FormEvent, type ReactElement } from "react";
import { Link } from "react-router";

import { AUTH_TEXT_LINK_CLASSES, AuthLayout } from "../components/auth-layout";
import { StatusFlash } from "../components/feedback";
import { FormRootError, FormSubmitButton } from "../components/forms";
import { TurnstileField } from "../components/turnstile";
import { authHttp } from "../lib/client";
import { useWebTranslator } from "../lib/i18n";

interface ForgotPasswordFormProps {
  readonly email: string;
  readonly emailError: string | undefined;
  readonly error: string | null;
  readonly sent: boolean;
  readonly submitting: boolean;
  readonly onEmailChange: (value: string) => void;
  readonly onTurnstile: (token: string) => void;
  readonly onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

function ForgotPasswordForm({
  email,
  emailError,
  error,
  sent,
  submitting,
  onEmailChange,
  onTurnstile,
  onSubmit,
}: ForgotPasswordFormProps): ReactElement {
  const translator = useWebTranslator();

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
      <FormField
        id="forgot-email"
        label={translator.format("auth.emailLabel")}
        error={emailError}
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
      <TurnstileField onToken={onTurnstile} />
      <FormRootError message={error} />
      <StatusFlash
        message={sent ? translator.format("auth.resetSentNotice") : null}
      />
      <FormSubmitButton
        variant="brand"
        className="w-full"
        isSubmitting={submitting}
      >
        {translator.format("auth.requestResetSubmit")}
      </FormSubmitButton>
    </form>
  );
}

export function ForgotPasswordPage(): ReactElement {
  const translator = useWebTranslator();
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | undefined>(undefined);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    setError(null);
    setSent(false);
    if (email.trim().length === 0) {
      setEmailError(translator.format("errors.fieldInvalid"));
      return;
    }
    setEmailError(undefined);
    setSubmitting(true);
    try {
      const result = await authHttp.requestPasswordReset({
        email,
        redirectTo: `${site.urls.app}${routes.app.resetPassword()}`,
        turnstileToken,
      });
      if (!result.ok) {
        setError(result.message ?? translator.format("common.submitError"));
        return;
      }
      setSent(true);
    } catch {
      setError(translator.format("common.submitError"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title={translator.format("auth.forgotPasswordTitle")}
      subtitle={translator.format("auth.forgotPasswordSubtitle")}
      footer={
        <Link to={routes.app.signIn()} className={AUTH_TEXT_LINK_CLASSES}>
          {translator.format("auth.haveAccountLink")}
        </Link>
      }
    >
      <ForgotPasswordForm
        email={email}
        emailError={emailError}
        error={error}
        sent={sent}
        submitting={submitting}
        onEmailChange={setEmail}
        onTurnstile={setTurnstileToken}
        onSubmit={(event) => void handleSubmit(event)}
      />
    </AuthLayout>
  );
}

export default ForgotPasswordPage;
