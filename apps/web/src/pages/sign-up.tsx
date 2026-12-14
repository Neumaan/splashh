import { defaults } from "@saas/config/defaults";
import { limits } from "@saas/config/limits";
import { routes } from "@saas/config/routes";
import { site } from "@saas/config/site";
import { useState, type FormEvent } from "react";
import { Link } from "react-router";

import { useAuthFormSubmit } from "../components/auth-guard";
import { TurnstileField } from "../components/turnstile";
import { authHttp, browserTimezone } from "../lib/client";
import { messages } from "../messages/en";

function SignUpFields({
  name,
  email,
  password,
  onName,
  onEmail,
  onPassword,
}: {
  readonly name: string;
  readonly email: string;
  readonly password: string;
  readonly onName: (v: string) => void;
  readonly onEmail: (v: string) => void;
  readonly onPassword: (v: string) => void;
}) {
  return (
    <>
      <div>
        <label htmlFor="signup-name">{messages.auth.nameLabel}</label>
        <input id="signup-name" type="text" autoComplete="name" required value={name} onChange={(e) => onName(e.target.value)} />
      </div>
      <div>
        <label htmlFor="signup-email">{messages.auth.emailLabel}</label>
        <input id="signup-email" type="email" autoComplete="email" required value={email} onChange={(e) => onEmail(e.target.value)} />
      </div>
      <div>
        <label htmlFor="signup-password">{messages.auth.passwordLabel}</label>
        <input
          id="signup-password"
          type="password"
          autoComplete="new-password"
          minLength={limits.auth.passwordMinLength}
          maxLength={limits.auth.passwordMaxLength}
          required
          value={password}
          onChange={(e) => onPassword(e.target.value)}
        />
      </div>
    </>
  );
}

function SignUpForm({
  name,
  email,
  password,
  accepted,
  error,
  submitting,
  onName,
  onEmail,
  onPassword,
  onAccepted,
  onTurnstile,
  onSubmit,
}: {
  readonly name: string;
  readonly email: string;
  readonly password: string;
  readonly accepted: boolean;
  readonly error: string | null;
  readonly submitting: boolean;
  readonly onName: (v: string) => void;
  readonly onEmail: (v: string) => void;
  readonly onPassword: (v: string) => void;
  readonly onAccepted: (v: boolean) => void;
  readonly onTurnstile: (v: string) => void;
  readonly onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <form onSubmit={onSubmit}>
      <SignUpFields name={name} email={email} password={password} onName={onName} onEmail={onEmail} onPassword={onPassword} />
      <div>
        <input id="signup-terms" type="checkbox" checked={accepted} onChange={(e) => onAccepted(e.target.checked)} />
        <label htmlFor="signup-terms">{messages.auth.termsLabel}</label>
      </div>
      <TurnstileField onToken={onTurnstile} />
      {error !== null ? <p role="alert">{error}</p> : null}
      <button type="submit" disabled={submitting}>
        {messages.auth.signUpSubmit}
      </button>
    </form>
  );
}

export function SignUpPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [accepted, setAccepted] = useState(false);
  const {
    turnstileToken,
    setTurnstileToken,
    error,
    setError,
    submitting,
    submitAuthAction,
  } = useAuthFormSubmit(routes.app.onboarding());

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setError(null);
    if (!accepted) {
      setError(messages.auth.termsRequiredError);
      return;
    }
    if (password.length < limits.auth.passwordMinLength) {
      setError(messages.auth.passwordTooShort);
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
    );
  }

  return (
    <main>
      <h1>{messages.auth.signUpTitle}</h1>
      <SignUpForm name={name} email={email} password={password} accepted={accepted} error={error} submitting={submitting} onName={setName} onEmail={setEmail} onPassword={setPassword} onAccepted={setAccepted} onTurnstile={setTurnstileToken} onSubmit={(e) => void handleSubmit(e)} />
      <button type="button" onClick={() => { if (!accepted) { setError(messages.auth.termsRequiredError); return; } void authHttp.startGoogleSignIn(`${site.urls.app}${routes.app.onboarding()}`); }}>
        {messages.auth.googleSignUp}
      </button>
      <Link to={routes.app.signIn()}>{messages.auth.haveAccountLink}</Link>
    </main>
  );
}
export default SignUpPage;
