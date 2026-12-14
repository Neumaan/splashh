import { routes } from "@saas/config/routes";
import { site } from "@saas/config/site";
import { useState, type FormEvent } from "react";
import { Link } from "react-router";

import { useAuthFormSubmit } from "../components/auth-guard";
import { TurnstileField } from "../components/turnstile";
import { authHttp } from "../lib/client";
import { messages } from "../messages/en";

function TotpChallengeForm({
  code,
  error,
  submitting,
  onCodeChange,
  onSubmit,
}: {
  readonly code: string;
  readonly error: string | null;
  readonly submitting: boolean;
  readonly onCodeChange: (value: string) => void;
  readonly onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <form onSubmit={onSubmit}>
      <div>
        <label htmlFor="totp-code">{messages.auth.totpCodeLabel}</label>
        <input
          id="totp-code"
          type="text"
          autoComplete="one-time-code"
          required
          value={code}
          onChange={(e) => onCodeChange(e.target.value)}
        />
      </div>
      {error !== null ? <p role="alert">{error}</p> : null}
      <button type="submit" disabled={submitting}>
        {messages.auth.totpVerifySubmit}
      </button>
    </form>
  );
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
}: {
  readonly email: string;
  readonly password: string;
  readonly error: string | null;
  readonly submitting: boolean;
  readonly onEmailChange: (value: string) => void;
  readonly onPasswordChange: (value: string) => void;
  readonly onTurnstile: (token: string) => void;
  readonly onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <form onSubmit={onSubmit}>
      <div>
        <label htmlFor="signin-email">{messages.auth.emailLabel}</label>
        <input
          id="signin-email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => onEmailChange(e.target.value)}
        />
      </div>
      <div>
        <label htmlFor="signin-password">{messages.auth.passwordLabel}</label>
        <input
          id="signin-password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => onPasswordChange(e.target.value)}
        />
      </div>
      <TurnstileField onToken={onTurnstile} />
      {error !== null ? <p role="alert">{error}</p> : null}
      <button type="submit" disabled={submitting}>
        {messages.auth.signInSubmit}
      </button>
    </form>
  );
}

function SignInCardBody({
  needsTotp,
  totpCode,
  email,
  password,
  error,
  submitting,
  onTotpCodeChange,
  onEmailChange,
  onPasswordChange,
  onTurnstile,
  onSubmit,
}: {
  readonly needsTotp: boolean;
  readonly totpCode: string;
  readonly email: string;
  readonly password: string;
  readonly error: string | null;
  readonly submitting: boolean;
  readonly onTotpCodeChange: (v: string) => void;
  readonly onEmailChange: (v: string) => void;
  readonly onPasswordChange: (v: string) => void;
  readonly onTurnstile: (v: string) => void;
  readonly onSubmit: (e: FormEvent<HTMLFormElement>) => void;
}) {
  if (needsTotp) {
    return (
      <TotpChallengeForm
        code={totpCode}
        error={error}
        submitting={submitting}
        onCodeChange={onTotpCodeChange}
        onSubmit={onSubmit}
      />
    );
  }
  return (
    <CredentialsSignInForm
      email={email}
      password={password}
      error={error}
      submitting={submitting}
      onEmailChange={onEmailChange}
      onPasswordChange={onPasswordChange}
      onTurnstile={onTurnstile}
      onSubmit={onSubmit}
    />
  );
}

export function SignInPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [needsTotp, setNeedsTotp] = useState(false);
  const {
    turnstileToken,
    setTurnstileToken,
    error,
    submitting,
    submitAuthAction,
  } = useAuthFormSubmit(routes.app.home());

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    void submitAuthAction(
      () =>
        needsTotp
          ? authHttp.verifyTotp(totpCode)
          : authHttp.signInEmail({ email, password, turnstileToken }),
      (res) => {
        if (!needsTotp && res.twoFactorRedirect === true) {
          setNeedsTotp(true);
          return true;
        }
        return false;
      },
    );
  }

  return (
    <main>
      <h1>{needsTotp ? messages.auth.totpPromptTitle : messages.auth.signInTitle}</h1>
      <SignInCardBody
        needsTotp={needsTotp}
        totpCode={totpCode}
        email={email}
        password={password}
        error={error}
        submitting={submitting}
        onTotpCodeChange={setTotpCode}
        onEmailChange={setEmail}
        onPasswordChange={setPassword}
        onTurnstile={setTurnstileToken}
        onSubmit={(e) => void handleSubmit(e)}
      />
      <button type="button" onClick={() => void authHttp.startGoogleSignIn(`${site.urls.app}${routes.app.home()}`)}>
        {messages.auth.googleSignIn}
      </button>
      <nav aria-label={messages.auth.signInTitle}>
        <Link to={routes.app.forgotPassword()}>{messages.auth.forgotPasswordLink}</Link>
        <Link to={routes.app.signUp()}>{messages.auth.needAccountLink}</Link>
      </nav>
    </main>
  );
}
export default SignInPage;
