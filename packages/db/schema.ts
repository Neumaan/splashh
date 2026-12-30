import {
  abuseCases,
  abuseReportDecisions,
  abuseReports,
  abuseReportTotals,
  pageSuspensions,
} from "./lib/schema/abuse-reports";
import {
  account,
  session,
  twoFactor,
  user,
  verification,
} from "./lib/schema/auth";
import { dataExports } from "./lib/schema/data-exports";
import {
  abuseReportCaseStatus,
  abuseReportCategory,
  abuseReportDecision,
  abuseReportOutcome,
  abuseReportRevisionStatus,
  abuseReportSubmissionKind,
  abuseReportTargetKind,
  exportStatus,
  jobRunStatus,
  mediaAssetKind,
  mediaAssetStatus,
  mediaHoldReleaseMode,
  mediaHoldScopeKind,
  mediaReferenceKind,
  onboardingStep,
  pageLifecycleStatus,
  pagePublicationStatus,
  pagePublicationStepKind,
  pagePublicationStepStatus,
  slugClaimStatus,
  linkSafetyStatus,
  safetyAppealStatus,
  safetyFeedKind,
  shortLinkStatus,
  userRole,
  webhookProvider,
  webhookStatus,
} from "./lib/schema/enums";
import { jobRuns } from "./lib/schema/job-runs";
import {
  mediaAssetVariants,
  mediaAssets,
  mediaHolds,
  mediaPlacements,
} from "./lib/schema/media";
import {
  pagePublicationSteps,
  pagePublications,
  pageRevisions,
  pages,
} from "./lib/schema/pages";
import { reauthChallenges } from "./lib/schema/reauth-challenges";
import {
  destinationSafetyVerdicts,
  linkSafetyAppeals,
  safetyFeedEntries,
  safetyFeedState,
} from "./lib/schema/safety";
import { settings } from "./lib/schema/settings";
import { themeAssetReferences, themeSnapshots } from "./lib/schema/themes";
import {
  clickCount,
  shortCodeReservations,
  shortLink,
} from "./lib/schema/short-links";
import { slugClaims } from "./lib/schema/slug-claims";
import { webhookEvents } from "./lib/schema/webhook-events";

/**
 * Complete workspace schema. Auth tables remain private to `@saas/auth` and
 * `@saas/db`; `apps/api` consumes typed scoped helpers rather than raw Drizzle.
 */
export const schema = {
  abuseReportCaseStatus,
  abuseReportCategory,
  abuseReportDecision,
  abuseReportOutcome,
  abuseReportRevisionStatus,
  abuseReportSubmissionKind,
  abuseReportTargetKind,
  abuseReportDecisions,
  abuseReports,
  abuseReportTotals,
  abuseCases,
  pageSuspensions,
  exportStatus,
  jobRunStatus,
  mediaAssetKind,
  mediaAssetStatus,
  mediaHoldReleaseMode,
  mediaHoldScopeKind,
  mediaReferenceKind,
  onboardingStep,
  pageLifecycleStatus,
  pagePublicationStatus,
  pagePublicationStepKind,
  pagePublicationStepStatus,
  shortLinkStatus,
  linkSafetyStatus,
  safetyAppealStatus,
  safetyFeedKind,
  slugClaimStatus,
  userRole,
  webhookProvider,
  webhookStatus,
  shortLink,
  clickCount,
  shortCodeReservations,
  destinationSafetyVerdicts,
  linkSafetyAppeals,
  safetyFeedState,
  safetyFeedEntries,
  jobRuns,
  mediaAssets,
  mediaAssetVariants,
  mediaPlacements,
  mediaHolds,
  settings,
  webhookEvents,
  user,
  session,
  account,
  verification,
  twoFactor,
  pages,
  pageRevisions,
  pagePublications,
  pagePublicationSteps,
  slugClaims,
  dataExports,
  reauthChallenges,
  themeSnapshots,
  themeAssetReferences,
};
