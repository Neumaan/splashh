import {
  createTemplateProjects,
  createTemplateWebServer,
} from "./template-server";

/** Run the blog template contract across Chromium, Firefox, and WebKit. */
export const blogProjects = createTemplateProjects("blog", "blog.spec.ts");

/** Test-only build: fixtures never enter the production source route tree. */
export const blogWebServer = createTemplateWebServer({
  fixture: "blog",
  port: 4326,
  readyPath: "/blog/",
});
