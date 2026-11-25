import { initSentry } from "./src/observability/sentry";

// The Worker config also runs during static prerender, where the runtime DSN is
// not present. Production enforcement for this side is `provision-check`, which
// requires PUBLIC_SENTRY_DSN before deploy; the browser config refuses directly.
initSentry();
