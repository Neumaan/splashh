import {
  createTemplateProjects,
  createTemplateWebServer,
} from "./template-server";

/** Run the features template contract across Chromium, Firefox, and WebKit. */
export const featuresProjects = createTemplateProjects(
  "features",
  "features.spec.ts",
);

/** Test-only build: fixtures never enter the production source route tree. */
export const featuresWebServer = createTemplateWebServer({
  fixture: "features",
  port: 4324,
  readyPath: "/features/",
});
