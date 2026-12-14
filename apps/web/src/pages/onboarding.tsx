import type {
  OnboardingStep,
  SessionView,
  SlugUnavailableReason,
} from "@saas/api-contract";
import { routes, validateSlug } from "@saas/config/routes";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMachine } from "@xstate/react";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";

import { ProtectedRoute, SESSION_QUERY_KEY } from "../components/auth-guard";
import { apiClient } from "../lib/client";
import { ONBOARDING_STEPS, onboardingMachine } from "../lib/onboarding-machine";
import { messages } from "../messages/en";

const SLUG_DEBOUNCE_MS = 300;

function reasonText(reason: SlugUnavailableReason | undefined): string {
  if (reason === undefined) {
    return messages.onboarding.slugAvailable;
  }
  if (reason === "taken") {
    return messages.onboarding.slugTaken;
  }
  if (reason === "cooldown") {
    return messages.onboarding.slugCooldown;
  }
  return messages.onboarding.slugInvalid;
}

function useSlugAvailability(slug: string) {
  const trimmed = slug.trim().toLowerCase();
  const [debouncedSlug, setDebouncedSlug] = useState("");
  const local = trimmed.length > 0 ? validateSlug(trimmed) : undefined;
  const localValid = local?.valid === true;

  useEffect(() => {
    if (!localValid) {
      setDebouncedSlug("");
      return undefined;
    }
    const timer = setTimeout(() => setDebouncedSlug(trimmed), SLUG_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [localValid, trimmed]);

  const checkQuery = useQuery({
    queryKey: ["slug", "availability", debouncedSlug],
    queryFn: () => apiClient.slug.checkAvailability({ slug: debouncedSlug }),
    enabled: localValid && debouncedSlug === trimmed && trimmed.length > 0,
  });

  if (local === undefined) {
    return { statusText: null, available: false };
  }
  if (!local.valid) {
    return { statusText: reasonText(local.reason), available: false };
  }
  if (debouncedSlug !== trimmed || checkQuery.isPending) {
    return { statusText: messages.onboarding.slugChecking, available: false };
  }
  if (checkQuery.isError) {
    return { statusText: messages.common.submitError, available: false };
  }
  const available = checkQuery.data?.available === true;
  return { statusText: reasonText(checkQuery.data?.reason), available };
}

function SlugStep({
  onClaimed,
}: {
  readonly onClaimed: (slug: string, updated: SessionView) => void;
}) {
  const [slug, setSlug] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { statusText, available } = useSlugAvailability(slug);

  async function handleClaim(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    try {
      const result = await apiClient.onboarding.claimSlug({
        slug: slug.trim().toLowerCase(),
      });
      onClaimed(result.slug, result.session);
    } catch {
      setError(messages.common.submitError);
    }
  }

  return (
    <form onSubmit={(e) => void handleClaim(e)}>
      <h2>{messages.onboarding.slugHeading}</h2>
      <div>
        <label htmlFor="onboarding-slug">{messages.onboarding.slugLabel}</label>
        <span>{messages.onboarding.slugPrefix}</span>
        <input
          id="onboarding-slug"
          type="text"
          required
          value={slug}
          onChange={(e) => setSlug(e.target.value)}
        />
      </div>
      {statusText !== null ? <p role="status">{statusText}</p> : null}
      {error !== null ? <p role="alert">{error}</p> : null}
      <button type="submit" disabled={!available}>
        {messages.onboarding.slugClaimButton}
      </button>
    </form>
  );
}

function OnboardingStepBody({
  step,
  onClaimed,
  onSkip,
  onComplete,
}: {
  readonly step: OnboardingStep;
  readonly onClaimed: (slug: string, updated: SessionView) => void;
  readonly onSkip: (step: "theme" | "links") => void;
  readonly onComplete: () => void;
}) {
  if (step === "slug" || step === "account") {
    return <SlugStep onClaimed={onClaimed} />;
  }
  if (step === "theme") {
    return (
      <section>
        <h2>{messages.onboarding.themeHeading}</h2>
        <p>{messages.onboarding.themeDescription}</p>
        <button type="button" onClick={() => onSkip("theme")}>
          {messages.onboarding.skipButton}
        </button>
      </section>
    );
  }
  if (step === "links") {
    return (
      <section>
        <h2>{messages.onboarding.linksHeading}</h2>
        <p>{messages.onboarding.linksDescription}</p>
        <button type="button" onClick={() => onSkip("links")}>
          {messages.onboarding.skipButton}
        </button>
      </section>
    );
  }
  if (step === "publish") {
    return (
      <section>
        <h2>{messages.onboarding.publishHeading}</h2>
        <p>{messages.onboarding.publishDescription}</p>
        <button type="button" onClick={onComplete}>
          {messages.onboarding.finishButton}
        </button>
      </section>
    );
  }
  return <Link to={routes.app.home()}>{messages.common.backToDashboard}</Link>;
}

function OnboardingWizard({ session }: { readonly session: SessionView }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [state, send] = useMachine(onboardingMachine);

  useEffect(() => {
    send({ type: "HYDRATE", step: session.onboardingStep });
  }, [session.onboardingStep, send]);

  async function handleSkip(step: "theme" | "links"): Promise<void> {
    const updated = await apiClient.onboarding.skipStep({ step });
    queryClient.setQueryData(SESSION_QUERY_KEY, updated);
    send({ type: "SKIP", next: updated.onboardingStep });
  }

  async function handleComplete(): Promise<void> {
    const updated = await apiClient.onboarding.advanceStep({ step: "completed" });
    queryClient.setQueryData(SESSION_QUERY_KEY, updated);
    send({ type: "ADVANCE", next: "completed" });
    await navigate(routes.app.home());
  }

  const currentStep = state.context.step;

  return (
    <main>
      <h1>{messages.onboarding.title}</h1>
      <ol aria-label={messages.onboarding.title}>
        {ONBOARDING_STEPS.map((step) => (
          <li key={step} aria-current={currentStep === step ? "step" : undefined}>
            {messages.onboarding.stepLabels[step]}
          </li>
        ))}
      </ol>
      <OnboardingStepBody
        step={currentStep}
        onClaimed={(claimedSlug, updated) => {
          queryClient.setQueryData(SESSION_QUERY_KEY, updated);
          send({ type: "CLAIM_SLUG", slug: claimedSlug });
        }}
        onSkip={(step) => void handleSkip(step)}
        onComplete={() => void handleComplete()}
      />
    </main>
  );
}

export function OnboardingPage() {
  return (
    <ProtectedRoute allowIncompleteOnboarding>
      {(session) => <OnboardingWizard session={session} />}
    </ProtectedRoute>
  );
}
export default OnboardingPage;
