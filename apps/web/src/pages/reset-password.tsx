import { limits } from "@saas/config/limits";
import { routes } from "@saas/config/routes";
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";

import { authHttp } from "../lib/client";
import { messages } from "../messages/en";

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get("token") ?? "";
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    if (newPassword.length < limits.auth.passwordMinLength) {
      setError(messages.auth.passwordTooShort);
      return;
    }
    const result = await authHttp.resetPassword({ newPassword, token });
    if (!result.ok) {
      setError(result.message ?? messages.common.submitError);
      return;
    }
    await navigate(routes.app.signIn());
  }

  return (
    <main>
      <h1>{messages.auth.resetPasswordTitle}</h1>
      <form onSubmit={(e) => void handleSubmit(e)}>
        <div>
          <label htmlFor="reset-password">{messages.auth.newPasswordLabel}</label>
          <input
            id="reset-password"
            type="password"
            autoComplete="new-password"
            minLength={limits.auth.passwordMinLength}
            maxLength={limits.auth.passwordMaxLength}
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
        </div>
        {error !== null ? <p role="alert">{error}</p> : null}
        <button type="submit">{messages.auth.resetConfirmSubmit}</button>
      </form>
      <Link to={routes.app.signIn()}>{messages.auth.signInSubmit}</Link>
    </main>
  );
}
export default ResetPasswordPage;
