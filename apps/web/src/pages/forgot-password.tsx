import { routes } from "@saas/config/routes";
import { site } from "@saas/config/site";
import { useState, type FormEvent } from "react";
import { Link } from "react-router";

import { TurnstileField } from "../components/turnstile";
import { authHttp } from "../lib/client";
import { messages } from "../messages/en";

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    const result = await authHttp.requestPasswordReset({
      email,
      redirectTo: `${site.urls.app}${routes.app.resetPassword()}`,
      turnstileToken,
    });
    if (!result.ok) {
      setError(result.message ?? messages.common.submitError);
      return;
    }
    setSent(true);
  }

  return (
    <main>
      <h1>{messages.auth.forgotPasswordTitle}</h1>
      <form onSubmit={(e) => void handleSubmit(e)}>
        <div>
          <label htmlFor="forgot-email">{messages.auth.emailLabel}</label>
          <input
            id="forgot-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <TurnstileField onToken={setTurnstileToken} />
        {error !== null ? <p role="alert">{error}</p> : null}
        {sent ? <p role="status">{messages.auth.resetSentNotice}</p> : null}
        <button type="submit">{messages.auth.requestResetSubmit}</button>
      </form>
      <Link to={routes.app.signIn()}>{messages.auth.haveAccountLink}</Link>
    </main>
  );
}
export default ForgotPasswordPage;
