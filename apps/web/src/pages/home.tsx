import type {
  AuthProvider,
  OnboardingStep,
  SessionView,
} from "@saas/api-contract";
import { routes } from "@saas/config/routes";
import { site } from "@saas/config/site";
import {
  AlertBanner,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  EmptyState,
  ListRow,
  PageHeader,
  Progress,
  QuietPanel,
  StatusChip,
  buttonVariants,
  type BadgeTone,
} from "@saas/ui";
import { useId } from "react";
import { Link } from "react-router";

import { useSession } from "../components/app-shell";
import {
  useWebTranslator,
  type WebMessageKey,
  type WebTranslator,
} from "../lib/i18n";
import { ONBOARDING_STEPS } from "../lib/onboarding-steps";

type WizardStep = (typeof ONBOARDING_STEPS)[number];
type ChecklistStepStatus = "done" | "current" | "upcoming";

const STEP_LABEL_KEYS: Record<WizardStep, WebMessageKey> = {
  account: "onboarding.stepAccount",
  slug: "onboarding.stepSlug",
  theme: "onboarding.stepTheme",
  links: "onboarding.stepLinks",
  publish: "onboarding.stepPublish",
};

const STEP_STATUS_META: Record<
  ChecklistStepStatus,
  { readonly labelKey: WebMessageKey; readonly tone: BadgeTone }
> = {
  done: { labelKey: "home.onboardingStepCompleted", tone: "good" },
  current: { labelKey: "home.onboardingStepCurrent", tone: "info" },
  upcoming: { labelKey: "home.onboardingStepUpcoming", tone: "neutral" },
};

const PROVIDER_LABEL_KEYS: Record<AuthProvider, WebMessageKey> = {
  credential: "settings.passwordHeading",
  google: "settings.googleHeading",
};

interface OnboardingSummary {
  readonly isDone: boolean;
  readonly completedCount: number;
  readonly total: number;
  readonly steps: readonly {
    readonly id: WizardStep;
    readonly status: ChecklistStepStatus;
  }[];
}

function resolveStepStatus(
  index: number,
  currentIndex: number,
  isDone: boolean,
): ChecklistStepStatus {
  if (isDone || index < currentIndex) {
    return "done";
  }
  return index === currentIndex ? "current" : "upcoming";
}

function resolveOnboardingSummary(
  onboardingStep: OnboardingStep,
  onboardingCompletedAt: string | null,
): OnboardingSummary {
  const total = ONBOARDING_STEPS.length;
  const isDone =
    onboardingCompletedAt !== null || onboardingStep === "completed";
  const currentIndex =
    onboardingStep === "completed"
      ? total
      : ONBOARDING_STEPS.indexOf(onboardingStep);
  const completedCount = isDone ? total : Math.max(0, currentIndex);

  return {
    isDone,
    completedCount,
    total,
    steps: ONBOARDING_STEPS.map((id, index) => ({
      id,
      status: resolveStepStatus(index, currentIndex, isDone),
    })),
  };
}

function OnboardingStepList({
  steps,
  translator,
}: {
  readonly steps: OnboardingSummary["steps"];
  readonly translator: WebTranslator;
}) {
  return (
    <ul aria-label={translator.format("onboarding.stepsLabel")}>
      {steps.map((step) => {
        const meta = STEP_STATUS_META[step.status];
        return (
          <ListRow
            key={step.id}
            title={translator.format(STEP_LABEL_KEYS[step.id])}
            trailing={
              <StatusChip
                tone={meta.tone}
                label={translator.format(meta.labelKey)}
              />
            }
          />
        );
      })}
    </ul>
  );
}

function OnboardingProgressHeader({
  headingId,
  progressLabel,
  isDone,
  translator,
}: {
  readonly headingId: string;
  readonly progressLabel: string;
  readonly isDone: boolean;
  readonly translator: WebTranslator;
}) {
  return (
    <CardHeader>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle id={headingId}>
          {translator.format("home.onboardingPromptTitle")}
        </CardTitle>
        <StatusChip
          tone={isDone ? "good" : "info"}
          label={translator.format(
            isDone
              ? "home.onboardingStatusDone"
              : "home.onboardingStatusInProgress",
          )}
        />
      </div>
      <CardDescription>{progressLabel}</CardDescription>
    </CardHeader>
  );
}

function OnboardingProgressCard({
  session,
  translator,
}: {
  readonly session: SessionView;
  readonly translator: WebTranslator;
}) {
  const headingId = useId();
  const summary = resolveOnboardingSummary(
    session.onboardingStep,
    session.onboardingCompletedAt,
  );
  const progressLabel = translator.format("home.onboardingProgressLabel", {
    completed: summary.completedCount,
    total: summary.total,
  });

  return (
    <section aria-labelledby={headingId}>
      <Card>
        <OnboardingProgressHeader
          headingId={headingId}
          progressLabel={progressLabel}
          isDone={summary.isDone}
          translator={translator}
        />
        <CardContent>
          <Progress
            value={summary.completedCount}
            max={summary.total}
            label={progressLabel}
          />
          {summary.isDone ? (
            <AlertBanner tone="good">
              {translator.format("home.onboardingDoneNotice")}
            </AlertBanner>
          ) : null}
          <OnboardingStepList steps={summary.steps} translator={translator} />
        </CardContent>
        {!summary.isDone ? (
          <CardFooter>
            <Link
              to={routes.app.onboarding()}
              className={buttonVariants({ variant: "brand", size: "md" })}
            >
              {translator.format("home.onboardingPromptAction")}
            </Link>
          </CardFooter>
        ) : null}
      </Card>
    </section>
  );
}

function AccountSummaryRows({
  session,
  translator,
}: {
  readonly session: SessionView;
  readonly translator: WebTranslator;
}) {
  return (
    <ul>
      <ListRow
        title={translator.format("home.accountTimezoneLabel")}
        trailing={
          <span className="text-control font-semibold text-ink">
            {session.timezone}
          </span>
        }
      />
      <ListRow
        title={translator.format("home.accountTwoFactorLabel")}
        trailing={
          <StatusChip
            tone={session.twoFactorEnabled ? "good" : "neutral"}
            label={translator.format(
              session.twoFactorEnabled
                ? "home.accountTwoFactorOn"
                : "home.accountTwoFactorOff",
            )}
          />
        }
      />
      <ListRow
        title={translator.format("home.accountSignInMethodsLabel")}
        trailing={
          <div className="flex flex-wrap items-center gap-1.5">
            {session.linkedProviders.map((provider) => (
              <StatusChip
                key={provider}
                tone="neutral"
                label={translator.format(PROVIDER_LABEL_KEYS[provider])}
              />
            ))}
          </div>
        }
      />
    </ul>
  );
}

function AccountSummaryCard({
  session,
  translator,
}: {
  readonly session: SessionView;
  readonly translator: WebTranslator;
}) {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId}>
      <Card>
        <CardHeader>
          <CardTitle id={headingId}>
            {translator.format("home.accountStatusCardTitle")}
          </CardTitle>
          <CardDescription>
            {translator.format("home.accountStatusCardDescription")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <AccountSummaryRows session={session} translator={translator} />
          <QuietPanel className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-0.5">
              <p className="text-body font-semibold text-ink">
                {translator.format("home.quickActionsTitle")}
              </p>
              <p className="text-help text-muted">
                {translator.format("home.quickActionsDescription")}
              </p>
            </div>
            <Link
              to={routes.app.settings()}
              className={buttonVariants({ variant: "secondary", size: "sm" })}
            >
              {translator.format("home.manageSecurityLink")}
            </Link>
          </QuietPanel>
        </CardContent>
      </Card>
    </section>
  );
}

/**
 * Authenticated home. M0 presents the real onboarding progress and account
 * context; page tools and activity arrive only with their owning contracts (D216).
 */
export function HomePage() {
  const session = useSession();
  const translator = useWebTranslator();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={translator.format("home.title", { productName: site.name })}
        subtitle={translator.format("home.greeting", { email: session.email })}
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <OnboardingProgressCard session={session} translator={translator} />
        <AccountSummaryCard session={session} translator={translator} />
      </div>
      <EmptyState
        title={translator.format("home.emptyModulesTitle")}
        description={translator.format("home.emptyModulesDescription")}
      />
    </div>
  );
}
