/**
 * The platform schema. All three tables are ownerless by design; the
 * `ownedBy` helper exists for the user-owned tables future specs add.
 */
import { webhookEvents } from "./lib/schema/webhook-events";
import { settings } from "./lib/schema/settings";
import { jobRuns } from "./lib/schema/job-runs";
import {
  jobRunStatus,
  webhookProvider,
  webhookStatus,
} from "./lib/schema/enums";

export const schema = {
  jobRunStatus,
  webhookProvider,
  webhookStatus,
  jobRuns,
  settings,
  webhookEvents,
};
