import {
  createTemplateProjects,
  createTemplateWebServer,
} from "./template-server";

/** Run the provider embed activation contract across Chromium, Firefox, and WebKit. */
export const embedProjects = createTemplateProjects("embed", "embed.spec.ts");

/** Test-only build: fixtures never enter the production source route tree. */
export const embedWebServer = createTemplateWebServer({
  fixture: "embed",
  port: 4328,
  readyPath: "/granted/",
});
