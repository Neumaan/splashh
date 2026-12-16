import { defaults } from "@saas/config/defaults";
import { routes } from "@saas/config/routes";
import { site } from "@saas/config/site";
import { Button, Checkbox } from "@saas/ui";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent, type ReactElement } from "react";
import { useNavigate } from "react-router";

import { ProtectedRoute, SESSION_QUERY_KEY } from "../components/auth-guard";
import { AuthLayout } from "../components/auth-layout";
import { FormRootError, FormSubmitButton } from "../components/forms";
import { apiClient, browserTimezone } from "../lib/client";
import { parseApiError } from "../lib/error-map";
import { useWebTranslator } from "../lib/i18n";

interface ConsentFormViewProps {
  readonly accepted: boolean;
  readonly submitting: boolean;
  readonly error: string | null;
  readonly onAcceptedChange: (accepted: boolean) => void;
  readonly onAccept: (event: FormEvent<HTMLFormElement>) => void;
  readonly onDecline: () => void;
}

function ConsentFormView({
  accepted,
  submitting,
  error,
  onAcceptedChange,
  onAccept,
  onDecline,
}: ConsentFormViewProps): ReactElement {
  const translator = useWebTranslator();

  return (
    <form noValidate onSubmit={onAccept} className="flex flex-col gap-4">
      <Checkbox
        id="consent-checkbox"
        checked={accepted}
        onCheckedChange={(checked) => onAcceptedChange(checked === true)}
        label={translator.format("auth.termsLabel", {
          minAge: defaults.legal.minimumAge,
        })}
      />
      <FormRootError message={error} />
      <div className="flex flex-col gap-2">
        <FormSubmitButton
          variant="brand"
          className="w-full"
          isSubmitting={submitting}
        >
          {translator.format("consent.acceptButton")}
        </FormSubmitButton>
        <Button
          type="button"
          variant="destructive"
          className="w-full"
          disabled={submitting}
          onClick={onDecline}
        >
          {translator.format("consent.declineButton")}
        </Button>
      </div>
    </form>
  );
}

function useConsentGateState() {
  const translator = useWebTranslator();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [accepted, setAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function runAction(action: () => Promise<void>): Promise<void> {
    setError(null);
    setSubmitting(true);
    try {
      await action();
    } catch (err) {
      setError(parseApiError(err, translator).message);
    } finally {
      setSubmitting(false);
    }
  }

  function handleAccept(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!accepted) {
      setError(
        translator.format("auth.termsRequiredError", {
          minAge: defaults.legal.minimumAge,
        }),
      );
      return;
    }
    void runAction(async () => {
      const updated = await apiClient.auth.completeConsent({
        ageConfirmed: true,
        termsAccepted: true,
        termsVersion: defaults.legal.termsVersion,
        timezone: browserTimezone(),
      });
      queryClient.setQueryData(SESSION_QUERY_KEY, updated);
      await navigate(routes.app.onboarding());
    });
  }

  function handleDecline(): void {
    void runAction(async () => {
      await apiClient.auth.declineConsent({});
      queryClient.setQueryData(SESSION_QUERY_KEY, null);
      await navigate(routes.app.signIn());
    });
  }

  return {
    translator,
    accepted,
    submitting,
    error,
    setAccepted,
    setError,
    handleAccept,
    handleDecline,
  };
}

function ConsentGateForm(): ReactElement {
  const gate = useConsentGateState();

  return (
    <AuthLayout
      title={gate.translator.format("consent.title")}
      subtitle={gate.translator.format("consent.description", {
        productName: site.name,
        minAge: defaults.legal.minimumAge,
      })}
    >
      <ConsentFormView
        accepted={gate.accepted}
        submitting={gate.submitting}
        error={gate.error}
        onAcceptedChange={(next) => {
          gate.setAccepted(next);
          gate.setError(null);
        }}
        onAccept={gate.handleAccept}
        onDecline={gate.handleDecline}
      />
    </AuthLayout>
  );
}

export function ConsentPage(): ReactElement {
  return (
    <ProtectedRoute allowConsentGate>
      {() => <ConsentGateForm />}
    </ProtectedRoute>
  );
}

export default ConsentPage;
