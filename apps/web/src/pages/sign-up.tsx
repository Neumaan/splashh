import { defaults } from "@saas/config/defaults";
import { limits } from "@saas/config/limits";
import { routes } from "@saas/config/routes";
import { site } from "@saas/config/site";
import { Button, Checkbox, FormField, Input, PasswordInput } from "@saas/ui";
import { useState, type FormEvent, type ReactElement } from "react";
import { Link } from "react-router";

import { useAuthFormSubmit } from "../components/auth-guard";
import {
  AUTH_TEXT_LINK_CLASSES,
  AuthEmailDivider,
  AuthLayout,
  validatePasswordLength,
} from "../components/auth-layout";
import { FormRootError, FormSubmitButton } from "../components/forms";
import { TurnstileField } from "../components/turnstile";
import { authHttp, browserTimezone } from "../lib/client";
import { useWebTranslator, type WebTranslator } from "../lib/i18n";

interface SignUpFieldErrors {
  readonly name?: string | undefined;
  readonly email?: string | undefined;
  readonly password?: string | undefined;
}

interface SignUpFieldsProps {
  readonly name: string;
  readonly email: string;
  readonly password: string;
  readonly errors: SignUpFieldErrors;
  readonly onName: (value: string) => void;
  readonly onEmail: (value: string) => void;
  readonly onPassword: (value: string) => void;
}

function SignUpFields({
  name,
  email,
  password,
  errors,
  onName,
  onEmail,
  onPassword,
}: SignUpFieldsProps): ReactElement {
  const translator = useWebTranslator();

  return (
    <>
      <FormField
        id="signup-name"
        label={translator.format("auth.nameLabel")}
        error={errors.name}
        required
      >
        <Input
          type="text"
          autoComplete="name"
          required
          value={name}
          onChange={(event) => onName(event.target.value)}
        />
      </FormField>
      <FormField
        id="signup-email"
        label={translator.format("auth.emailLabel")}
        error={errors.email}
        required
      >
        <Input
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => onEmail(event.target.value)}
        />
      </FormField>
      <FormField
        id="signup-password"
        label={translator.format("auth.passwordLabel")}
        hint={translator.format("auth.passwordHint", {
          minLength: limits.auth.passwordMinLength,
          maxLength: limits.auth.passwordMaxLength,
        })}
        error={errors.password}
        required
      >
        <PasswordInput
          autoComplete="new-password"
          minLength={limits.auth.passwordMinLength}
          maxLength={limits.auth.passwordMaxLength}
          required
          showLabel={translator.format("auth.showPassword")}
          hideLabel={translator.format("auth.hidePassword")}
          value={password}
          onChange={(event) => onPassword(event.target.value)}
        />
      </FormField>
    </>
  );
}

interface SignUpFormProps extends SignUpFieldsProps {
  readonly accepted: boolean;
  readonly error: string | null;
  readonly submitting: boolean;
  readonly onAccepted: (accepted: boolean) => void;
  readonly onTurnstile: (token: string) => void;
  readonly onGoogleSignUp: () => void;
  readonly onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

function SignUpForm({
  name,
  email,
  password,
  errors,
  accepted,
  error,
  submitting,
  onName,
  onEmail,
  onPassword,
  onAccepted,
  onTurnstile,
  onGoogleSignUp,
  onSubmit,
}: SignUpFormProps): ReactElement {
  const translator = useWebTranslator();

  return (
    <div className="flex flex-col gap-4">
      <Button
        type="button"
        variant="secondary"
        className="w-full"
        disabled={submitting}
        onClick={onGoogleSignUp}
      >
        {translator.format("auth.googleSignUp")}
      </Button>
      <AuthEmailDivider />
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        <SignUpFields
          name={name}
          email={email}
          password={password}
          errors={errors}
          onName={onName}
          onEmail={onEmail}
          onPassword={onPassword}
        />
        <Checkbox
          id="signup-terms"
          checked={accepted}
          onCheckedChange={(checked) => onAccepted(checked === true)}
          label={translator.format("auth.termsLabel", {
            minAge: defaults.legal.minimumAge,
          })}
        />
        <TurnstileField onToken={onTurnstile} />
        <FormRootError message={error} />
        <FormSubmitButton
          variant="brand"
          className="w-full"
          isSubmitting={submitting}
        >
          {translator.format("auth.signUpSubmit")}
        </FormSubmitButton>
      </form>
    </div>
  );
}

function validateSignUpFields(
  name: string,
  email: string,
  password: string,
  translator: WebTranslator,
): SignUpFieldErrors {
  const fieldInvalid = translator.format("errors.fieldInvalid");
  return {
    name: name.trim().length === 0 ? fieldInvalid : undefined,
    email: email.trim().length === 0 ? fieldInvalid : undefined,
    password: validatePasswordLength(password, translator),
  };
}

function hasFieldErrors(errors: SignUpFieldErrors): boolean {
  return (
    errors.name !== undefined ||
    errors.email !== undefined ||
    errors.password !== undefined
  );
}

export function SignUpPage(): ReactElement {
  const translator = useWebTranslator();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<SignUpFieldErrors>({});
  const {
    turnstileToken,
    setTurnstileToken,
    error,
    setError,
    submitting,
    submitAuthAction,
  } = useAuthFormSubmit(routes.app.onboarding());

  const termsError = translator.format("auth.termsRequiredError", {
    minAge: defaults.legal.minimumAge,
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setError(null);
    const nextErrors = validateSignUpFields(name, email, password, translator);
    setFieldErrors(nextErrors);
    if (hasFieldErrors(nextErrors)) {
      return;
    }
    if (!accepted) {
      setError(termsError);
      return;
    }
    void submitAuthAction(() =>
      authHttp.signUpEmail({
        name,
        email,
        password,
        termsVersion: defaults.legal.termsVersion,
        timezone: browserTimezone(),
        turnstileToken,
      }),
    ).catch(() => setError(translator.format("common.submitError")));
  }

  function handleGoogleSignUp(): void {
    if (!accepted) {
      setError(termsError);
      return;
    }
    setError(null);
    void authHttp.startGoogleSignIn(
      `${site.urls.app}${routes.app.onboarding()}`,
    );
  }

  return (
    <AuthLayout
      title={translator.format("auth.signUpTitle", { productName: site.name })}
      subtitle={translator.format("auth.signUpSubtitle")}
      showEmbeddedBrowserGuidance
      footer={
        <Link to={routes.app.signIn()} className={AUTH_TEXT_LINK_CLASSES}>
          {translator.format("auth.haveAccountLink")}
        </Link>
      }
    >
      <SignUpForm
        name={name}
        email={email}
        password={password}
        errors={fieldErrors}
        accepted={accepted}
        error={error}
        submitting={submitting}
        onName={setName}
        onEmail={setEmail}
        onPassword={setPassword}
        onAccepted={(next) => {
          setAccepted(next);
          setError(null);
        }}
        onTurnstile={setTurnstileToken}
        onGoogleSignUp={handleGoogleSignUp}
        onSubmit={handleSubmit}
      />
    </AuthLayout>
  );
}

export default SignUpPage;
