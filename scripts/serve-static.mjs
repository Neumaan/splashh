#!/usr/bin/env node
/**
 * Serves the built marketing output for the Playwright smoke spec. Deliberately
 * tiny: it has no dependency and no framework behaviour, so a green smoke run
 * says something about the built files rather than about a dev server.
 */
import { createServer } from "node:http";
import { createReadStream, statSync } from "node:fs";
import { extname, join, resolve, sep } from "node:path";

const ARGUMENTS_BEFORE_OPTIONS = 2;
const OK = 200;
const FORBIDDEN = 403;
const NOT_FOUND = 404;
const [directory = "apps/marketing/dist", portArgument = "4321"] =
  process.argv.slice(ARGUMENTS_BEFORE_OPTIONS);
const root = resolve(directory);
const port = Number(portArgument);

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
};

createServer((request, response) => {
  const pathname = decodeURIComponent(
    new URL(request.url ?? "/", "http://localhost").pathname,
  );
  const candidate = resolve(root, `.${pathname}`);
  if (candidate !== root && !candidate.startsWith(root + sep)) {
    response.writeHead(FORBIDDEN).end();
    return;
  }

  let file = candidate;
  try {
    if (statSync(file).isDirectory()) {
      file = join(file, "index.html");
    }
    statSync(file);
  } catch {
    response.writeHead(NOT_FOUND).end();
    return;
  }

  response.writeHead(OK, {
    "content-type": TYPES[extname(file)] ?? "application/octet-stream",
  });
  createReadStream(file).pipe(response);
}).listen(port, () => {
  console.log(`Serving ${root} on http://localhost:${port}`);
});
