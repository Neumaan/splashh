import {
  createTemplateProjects,
  createTemplateWebServer,
} from "./template-server";

/** Run the legal/contact template contract across Chromium, Firefox, and WebKit. */
export const legalProjects = createTemplateProjects("legal", "legal.spec.ts");

/** Test-only build: fixtures never enter the production source route tree. */
export const legalWebServer = createTemplateWebServer({
  fixture: "legal",
  port: 4326,
  readyPath: "/terms/",
});
