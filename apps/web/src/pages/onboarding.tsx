import type {
  OnboardingStep,
  SessionView,
  SlugUnavailableReason,
} from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import { plans } from "@saas/config/plans";
import {
  SLUG_MAX_LENGTH,
  SLUG_MIN_LENGTH,
  routes,
  validateSlug,
} from "@saas/config/routes";
import { site } from "@saas/config/site";
import {
  AlertBanner,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  FormField,
  Input,
  StatusChip,
  Stepper,
  buttonVariants,
  type BadgeTone,
  type StepperStatus,
  type StepperStep,
} from "@saas/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMachine } from "@xstate/react";
import { useDeferredValue, useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";

import { ProtectedRoute, SESSION_QUERY_KEY } from "../components/auth-guard";
import { apiClient } from "../lib/client";
import { parseApiError } from "../lib/error-map";
import {
  useWebTranslator,
  type WebMessageKey,
  type WebTranslator,
} from "../lib/i18n";
import { ONBOARDING_STEPS, onboardingMachine } from "../lib/onboarding-machine";
import { queryKeys } from "../lib/query-keys";

type WizardStep = (typeof ONBOARDING_STEPS)[number];

const STEP_LABEL_KEYS: Record<WizardStep, WebMessageKey> = {
  account: "onboarding.stepAccount",
  slug: "onboarding.stepSlug",
  theme: "onboarding.stepTheme",
  links: "onboarding.stepLinks",
  publish: "onboarding.stepPublish",
};

function resolveStepperStatus(
  index: number,
  currentIndex: number,
  isCompleted: boolean,
): StepperStatus {
  if (isCompleted || index < currentIndex) {
    return "done";
  }
  return index === currentIndex ? "current" : "upcoming";
}

function buildStepperSteps(
  currentStep: OnboardingStep,
  translator: WebTranslator,
): readonly StepperStep[] {
  const isCompleted = currentStep === "completed";
  const currentIndex = isCompleted
    ? ONBOARDING_STEPS.length
    : ONBOARDING_STEPS.indexOf(currentStep);

  return ONBOARDING_STEPS.map((step, index) => ({
    id: step,
    label: translator.format(STEP_LABEL_KEYS[step]),
    status: resolveStepperStatus(index, currentIndex, isCompleted),
  }));
}

function reasonText(
  reason: SlugUnavailableReason | undefined,
  translator: WebTranslator,
): string {
  if (reason === undefined) {
    return translator.format("onboarding.slugAvailable");
  }
  if (reason === "taken") {
    return translator.format("onboarding.slugTaken");
  }
  if (reason === "cooldown") {
    return translator.format("onboarding.slugCooldown", {
      days: limits.auth.slugCooldownDays,
    });
  }
  return translator.format("onboarding.slugInvalid", {
    minLength: SLUG_MIN_LENGTH,
    maxLength: SLUG_MAX_LENGTH,
  });
}

interface SlugAvailabilityState {
  readonly statusText: string | null;
  readonly statusTone: BadgeTone;
  readonly available: boolean;
}

function useSlugAvailability(
  slug: string,
  translator: WebTranslator,
): SlugAvailabilityState {
  const trimmed = slug.trim().toLowerCase();
  const deferredSlug = useDeferredValue(trimmed);
  const local = trimmed.length > 0 ? validateSlug(trimmed) : undefined;
  const localValid = local?.valid === true;

  const checkQuery = useQuery({
    queryKey: queryKeys.slug.availability(deferredSlug),
    queryFn: () => apiClient.slug.checkAvailability({ slug: deferredSlug }),
    enabled: localValid && deferredSlug === trimmed && trimmed.length > 0,
  });

  if (local === undefined) {
    return { statusText: null, statusTone: "neutral", available: false };
  }
  if (!local.valid) {
    return {
      statusText: reasonText(local.reason, translator),
      statusTone: "warn",
      available: false,
    };
  }
  if (deferredSlug !== trimmed || checkQuery.isPending) {
    return {
      statusText: translator.format("onboarding.slugChecking"),
      statusTone: "info",
      available: false,
    };
  }
  if (checkQuery.isError) {
    return {
      statusText: parseApiError(checkQuery.error, translator).message,
      statusTone: "warn",
      available: false,
    };
  }
  const available = checkQuery.data.available;
  return {
    statusText: reasonText(checkQuery.data.reason, translator),
    statusTone: available ? "good" : "warn",
    available,
  };
}

function SlugStepFields({
  slug,
  onSlugChange,
  statusText,
  statusTone,
  error,
}: {
  readonly slug: string;
  readonly onSlugChange: (value: string) => void;
  readonly statusText: string | null;
  readonly statusTone: BadgeTone;
  readonly error: string | null;
}) {
  const translator = useWebTranslator();
  const slugPrefix = `${site.urls.marketing}${routes.public.creator("")}`;

  return (
    <CardContent>
      <FormField label={translator.format("onboarding.slugLabel")}>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <span className="text-control font-medium text-muted">
            {slugPrefix}
          </span>
          <Input
            type="text"
            required
            maxLength={SLUG_MAX_LENGTH}
            autoComplete="off"
            spellCheck={false}
            value={slug}
            onChange={(event) => onSlugChange(event.target.value)}
          />
        </div>
      </FormField>
      {statusText !== null ? (
        <div role="status" className="flex items-center">
          <StatusChip tone={statusTone} label={statusText} />
        </div>
      ) : null}
      {error !== null ? <AlertBanner tone="danger">{error}</AlertBanner> : null}
    </CardContent>
  );
}

function SlugStep({
  onClaimed,
}: {
  readonly onClaimed: (slug: string, updated: SessionView) => void;
}) {
  const translator = useWebTranslator();
  const [slug, setSlug] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { statusText, statusTone, available } = useSlugAvailability(
    slug,
    translator,
  );

  async function handleClaim(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const result = await apiClient.onboarding.claimSlug({
        slug: slug.trim().toLowerCase(),
      });
      onClaimed(result.slug, result.session);
    } catch (err) {
      setError(parseApiError(err, translator).message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={(event) => void handleClaim(event)}
      className="flex flex-col gap-4"
    >
      <CardHeader>
        <CardTitle>{translator.format("onboarding.slugHeading")}</CardTitle>
      </CardHeader>
      <SlugStepFields
        slug={slug}
        onSlugChange={setSlug}
        statusText={statusText}
        statusTone={statusTone}
        error={error}
      />
      <CardFooter>
        <Button
          type="submit"
          variant="brand"
          disabled={!available || submitting}
          loading={submitting}
        >
          {translator.format("onboarding.slugClaimButton")}
        </Button>
      </CardFooter>
    </form>
  );
}

function SkippableStep({
  heading,
  description,
  submitting,
  skipLabel,
  onSkip,
}: {
  readonly heading: string;
  readonly description: string;
  readonly submitting: boolean;
  readonly skipLabel: string;
  readonly onSkip: () => void;
}) {
  return (
    <section>
      <CardHeader>
        <CardTitle>{heading}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardFooter>
        <Button
          variant="secondary"
          disabled={submitting}
          loading={submitting}
          onClick={onSkip}
        >
          {skipLabel}
        </Button>
      </CardFooter>
    </section>
  );
}

function PublishStep({
  submitting,
  onComplete,
}: {
  readonly submitting: boolean;
  readonly onComplete: () => void;
}) {
  const translator = useWebTranslator();
  return (
    <section>
      <CardHeader>
        <CardTitle>{translator.format("onboarding.publishHeading")}</CardTitle>
        <CardDescription>
          {translator.format("onboarding.publishDescription", {
            planName: plans.pro.name,
          })}
        </CardDescription>
      </CardHeader>
      <CardFooter>
        <Button
          variant="brand"
          disabled={submitting}
          loading={submitting}
          onClick={onComplete}
        >
          {translator.format("onboarding.finishButton")}
        </Button>
      </CardFooter>
    </section>
  );
}

function CompletedStep() {
  const translator = useWebTranslator();
  return (
    <section>
      <CardHeader>
        <CardTitle>{translator.format("onboarding.stepCompleted")}</CardTitle>
        <CardDescription>
          {translator.format("home.onboardingDoneNotice")}
        </CardDescription>
      </CardHeader>
      <CardFooter>
        <Link
          to={routes.app.home()}
          className={buttonVariants({ variant: "primary" })}
        >
          {translator.format("common.backToDashboard")}
        </Link>
      </CardFooter>
    </section>
  );
}

function OnboardingStepBody({
  step,
  submitting,
  onClaimed,
  onSkip,
  onComplete,
}: {
  readonly step: OnboardingStep;
  readonly submitting: boolean;
  readonly onClaimed: (slug: string, updated: SessionView) => void;
  readonly onSkip: (step: "theme" | "links") => void;
  readonly onComplete: () => void;
}) {
  const translator = useWebTranslator();

  if (step === "slug" || step === "account") {
    return <SlugStep onClaimed={onClaimed} />;
  }
  if (step === "theme") {
    return (
      <SkippableStep
        heading={translator.format("onboarding.themeHeading")}
        description={translator.format("onboarding.themeDescription")}
        submitting={submitting}
        skipLabel={translator.format("onboarding.skipButton")}
        onSkip={() => onSkip("theme")}
      />
    );
  }
  if (step === "links") {
    return (
      <SkippableStep
        heading={translator.format("onboarding.linksHeading")}
        description={translator.format("onboarding.linksDescription")}
        submitting={submitting}
        skipLabel={translator.format("onboarding.skipButton")}
        onSkip={() => onSkip("links")}
      />
    );
  }
  if (step === "publish") {
    return <PublishStep submitting={submitting} onComplete={onComplete} />;
  }
  return <CompletedStep />;
}

function OnboardingHeader({
  currentStep,
  translator,
}: {
  readonly currentStep: OnboardingStep;
  readonly translator: WebTranslator;
}) {
  return (
    <header className="flex flex-col gap-4">
      <p className="text-overline font-semibold uppercase tracking-wider text-muted-2">
        {site.name}
      </p>
      <h1 className="font-heading text-h1 font-bold tracking-tight text-ink">
        {translator.format("onboarding.title")}
      </h1>
      <Stepper
        label={translator.format("onboarding.stepsLabel")}
        steps={buildStepperSteps(currentStep, translator)}
      />
    </header>
  );
}

function useOnboardingWizardState(session: SessionView) {
  const translator = useWebTranslator();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [state, send] = useMachine(onboardingMachine);
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    send({ type: "HYDRATE", step: session.onboardingStep });
  }, [session.onboardingStep, send]);

  async function handleSkip(step: "theme" | "links"): Promise<void> {
    setActionError(null);
    setSubmitting(true);
    try {
      const updated = await apiClient.onboarding.skipStep({ step });
      queryClient.setQueryData(SESSION_QUERY_KEY, updated);
      send({ type: "SKIP", next: updated.onboardingStep });
    } catch (err) {
      setActionError(parseApiError(err, translator).message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleComplete(): Promise<void> {
    setActionError(null);
    setSubmitting(true);
    try {
      const updated = await apiClient.onboarding.advanceStep({
        step: "completed",
      });
      queryClient.setQueryData(SESSION_QUERY_KEY, updated);
      send({ type: "ADVANCE", next: "completed" });
      await navigate(routes.app.home());
    } catch (err) {
      setActionError(parseApiError(err, translator).message);
    } finally {
      setSubmitting(false);
    }
  }

  function handleClaimed(claimedSlug: string, updated: SessionView): void {
    setActionError(null);
    queryClient.setQueryData(SESSION_QUERY_KEY, updated);
    send({ type: "CLAIM_SLUG", slug: claimedSlug });
  }

  return {
    translator,
    currentStep: state.context.step,
    submitting,
    actionError,
    handleSkip,
    handleComplete,
    handleClaimed,
  };
}

function OnboardingWizard({ session }: { readonly session: SessionView }) {
  const wizard = useOnboardingWizardState(session);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-bg px-5 py-10">
      <div className="flex w-full max-w-2xl flex-col gap-6">
        <OnboardingHeader
          currentStep={wizard.currentStep}
          translator={wizard.translator}
        />
        {wizard.actionError !== null ? (
          <AlertBanner tone="danger">{wizard.actionError}</AlertBanner>
        ) : null}
        <Card>
          <OnboardingStepBody
            step={wizard.currentStep}
            submitting={wizard.submitting}
            onClaimed={wizard.handleClaimed}
            onSkip={(step) => void wizard.handleSkip(step)}
            onComplete={() => void wizard.handleComplete()}
          />
        </Card>
      </div>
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
