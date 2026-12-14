import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "./styles/app.css";
import { App } from "./app";
import { loadWebEnv } from "./env";
import { initSentry } from "./observability/sentry";

// Validate the injected browser environment before anything renders.
const env = loadWebEnv();
const isLoopback =
  window.location.hostname === "localhost" ||
  window.location.hostname === "127.0.0.1";
initSentry(
  env.VITE_SENTRY_DSN,
  env.VITE_SENTRY_RELEASE ?? "unknown",
  import.meta.env.PROD && !isLoopback,
);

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
