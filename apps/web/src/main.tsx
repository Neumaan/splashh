import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { App } from "./app";
import { loadWebEnv } from "./env";

// Validate the injected browser environment before anything renders.
loadWebEnv();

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
