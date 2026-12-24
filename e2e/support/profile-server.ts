import {
  createTemplateProjects,
  createTemplateWebServer,
} from "./template-server";

/** Run the public-profile rendering and beacon contract across all engines. */
export const profileProjects = createTemplateProjects(
  "profile",
  "profile.spec.ts",
);

/** Test-only build: fixtures never enter the production source route tree. */
export const profileWebServer = createTemplateWebServer({
  fixture: "profile",
  port: 4329,
  readyPath: "/@asha",
});
