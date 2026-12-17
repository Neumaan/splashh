import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { PreviewApp } from "./preview-app";

// `preview.html` owns this node; a missing one is a build mistake, not a
// state the entry can recover from, so fail before React mounts anything.
const container = document.getElementById("root");
if (container === null) {
  throw new Error("Missing #root container");
}

createRoot(container).render(
  <StrictMode>
    <PreviewApp />
  </StrictMode>,
);
