import {
  account,
  session,
  twoFactor,
  user,
  verification,
} from "./lib/schema/auth";
import { dataExports } from "./lib/schema/data-exports";
import {
  exportStatus,
  jobRunStatus,
  onboardingStep,
  pageLifecycleStatus,
  slugClaimStatus,
  userRole,
  webhookProvider,
  webhookStatus,
} from "./lib/schema/enums";
import { jobRuns } from "./lib/schema/job-runs";
import { pages } from "./lib/schema/pages";
import { reauthChallenges } from "./lib/schema/reauth-challenges";
import { settings } from "./lib/schema/settings";
import { slugClaims } from "./lib/schema/slug-claims";
import { webhookEvents } from "./lib/schema/webhook-events";

/**
 * Complete workspace schema. Auth tables remain private to `@saas/auth` and
 * `@saas/db`; `apps/api` consumes typed scoped helpers rather than raw Drizzle.
 */
export const schema = {
  exportStatus,
  jobRunStatus,
  onboardingStep,
  pageLifecycleStatus,
  slugClaimStatus,
  userRole,
  webhookProvider,
  webhookStatus,
  jobRuns,
  settings,
  webhookEvents,
  user,
  session,
  account,
  verification,
  twoFactor,
  pages,
  slugClaims,
  dataExports,
  reauthChallenges,
};
