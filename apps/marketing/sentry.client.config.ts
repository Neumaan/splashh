import { site } from "@saas/config/site";

import { initSentry } from "./src/observability/sentry";

// A production build served from the real host must have a DSN. The same build
// served from localhost by the smoke test is a preview, not a deployment, so
// it stays optional there. The Worker side is enforced by `provision-check`.
const deployed =
  import.meta.env.PROD &&
  typeof window !== "undefined" &&
  window.location.hostname === new URL(site.urls.marketing).hostname;

initSentry(deployed);
