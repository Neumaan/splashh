import { defaults } from "@saas/config/defaults";
import { routes } from "@saas/config/routes";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";

import { ProtectedRoute, SESSION_QUERY_KEY } from "../components/auth-guard";
import { apiClient, browserTimezone } from "../lib/client";
import { messages } from "../messages/en";

function ConsentGateForm() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleAccept(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!accepted) {
      setError(messages.auth.termsRequiredError);
      return;
    }
    const updated = await apiClient.auth.completeConsent({
      ageConfirmed: true,
      termsAccepted: true,
      termsVersion: defaults.legal.termsVersion,
      timezone: browserTimezone(),
    });
    queryClient.setQueryData(SESSION_QUERY_KEY, updated);
    await navigate(routes.app.onboarding());
  }

  async function handleDecline(): Promise<void> {
    await apiClient.auth.declineConsent({});
    queryClient.setQueryData(SESSION_QUERY_KEY, null);
    await navigate(routes.app.signIn());
  }

  return (
    <main>
      <h1>{messages.consent.title}</h1>
      <p>{messages.consent.description}</p>
      <form onSubmit={(e) => void handleAccept(e)}>
        <div>
          <input
            id="consent-checkbox"
            type="checkbox"
            checked={accepted}
            onChange={(e) => setAccepted(e.target.checked)}
          />
          <label htmlFor="consent-checkbox">{messages.auth.termsLabel}</label>
        </div>
        {error !== null ? <p role="alert">{error}</p> : null}
        <button type="submit">{messages.consent.acceptButton}</button>
        <button type="button" onClick={() => void handleDecline()}>
          {messages.consent.declineButton}
        </button>
      </form>
    </main>
  );
}

export function ConsentPage() {
  return (
    <ProtectedRoute allowConsentGate>
      {() => <ConsentGateForm />}
    </ProtectedRoute>
  );
}
export default ConsentPage;
