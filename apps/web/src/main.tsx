import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { App } from "./app";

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
