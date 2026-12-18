#!/usr/bin/env node
/**
 * Serves the built marketing output for the Playwright smoke spec. Deliberately
 * tiny: it has no dependency and no framework behaviour, so a green smoke run
 * says something about the built files rather than about a dev server.
 */
import { createServer } from "node:http";
import { createReadStream, readFileSync, statSync } from "node:fs";
import { extname, join, resolve, sep } from "node:path";

const ARGUMENTS_BEFORE_OPTIONS = 2;
const OK = 200;
const FORBIDDEN = 403;
const NOT_FOUND = 404;
const NOT_FOUND_PAGE = "404.html";
const HTML_TYPE = "text/html; charset=utf-8";
const [directory = "apps/marketing/dist", portArgument = "4321"] =
  process.argv.slice(ARGUMENTS_BEFORE_OPTIONS);
const root = resolve(directory);
const port = Number(portArgument);
const notFoundPage = join(root, NOT_FOUND_PAGE);

const TYPES = {
  ".html": HTML_TYPE,
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
};

/**
 * Prefer the built 404 page for a navigation request, mirroring the Worker's
 * unknown-route behaviour; a missing asset still gets an empty 404.
 */
function writeNotFound(request, response) {
  const acceptsHtml =
    typeof request.headers.accept === "string" &&
    request.headers.accept.includes("text/html");
  if (!acceptsHtml) {
    response.writeHead(NOT_FOUND).end();
    return;
  }
  try {
    const body = readFileSync(notFoundPage);
    response.writeHead(NOT_FOUND, { "content-type": HTML_TYPE });
    response.end(body);
  } catch {
    response.writeHead(NOT_FOUND).end();
  }
}

const server = createServer((request, response) => {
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
    writeNotFound(request, response);
    return;
  }

  response.writeHead(OK, {
    "content-type": TYPES[extname(file)] ?? "application/octet-stream",
  });
  createReadStream(file).pipe(response);
});

server.listen(port, () => {
  const address = server.address();
  const boundPort =
    typeof address === "object" && address !== null ? address.port : port;
  console.log(`Serving ${root} on http://localhost:${boundPort}`);
});
