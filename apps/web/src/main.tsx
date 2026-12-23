import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { App } from "./app";
import { loadWebEnv } from "./env";
import { assertSentryDsn } from "./observability/sentry-guard";

// Validate the injected browser environment before anything renders.
const env = loadWebEnv();
const isLoopback =
  window.location.hostname === "localhost" ||
  window.location.hostname === "127.0.0.1";
const sentryRequired = import.meta.env.PROD && !isLoopback;
if (
  import.meta.env.PROD &&
  !isLoopback &&
  (env.VITE_CLERK_PUBLISHABLE_KEY === undefined ||
    env.VITE_CLERK_PUBLISHABLE_KEY.length === 0)
) {
  throw new Error(
    "Missing required environment variable: VITE_CLERK_PUBLISHABLE_KEY",
  );
}
const sentryDsn = assertSentryDsn(env.VITE_SENTRY_DSN, sentryRequired);
if (sentryDsn !== undefined) {
  void (async () => {
    const { initSentry } = await import("./observability/sentry");
    initSentry(sentryDsn, env.VITE_SENTRY_RELEASE ?? "unknown", sentryRequired);
  })();
}

// `index.html` owns this node; a missing one is a build mistake, not a state
// the app can recover from, so fail before React mounts anything.
const container = document.getElementById("root");
if (container === null) {
  throw new Error("Missing #root container");
}

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
