import {
  createTemplateProjects,
  createTemplateWebServer,
} from "./template-server";

/** Run the pricing template contract across Chromium, Firefox, and WebKit. */
export const pricingProjects = createTemplateProjects(
  "pricing",
  "pricing.spec.ts",
);

/** Test-only build: fixtures never enter the production source route tree. */
export const pricingWebServer = createTemplateWebServer({
  fixture: "pricing",
  port: 4325,
  readyPath: "/pricing/",
});
