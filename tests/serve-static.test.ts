import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

/**
 * The preview server used by Playwright must mirror the Worker's unknown-route
 * behaviour: a navigation request gets the built 404 document and status 404,
 * while a missing asset gets an empty 404. This is real HTTP against a real
 * child process, not a mocked handler.
 */
const children: ChildProcessWithoutNullStreams[] = [];
const directories: string[] = [];

function startServer(root: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      ["scripts/serve-static.mjs", root, "0"],
      { cwd: process.cwd() },
    );
    children.push(child);
    child.stdout.setEncoding("utf8");

    let output = "";
    const timer = setTimeout(() => {
      reject(new Error("serve-static did not start in time"));
    }, 10_000);

    child.stdout.on("data", (chunk: string) => {
      output += chunk;
      const match = /http:\/\/localhost:(?<port>\d+)/u.exec(output);
      const port = match?.groups?.["port"];
      if (port !== undefined) {
        clearTimeout(timer);
        resolve(`http://127.0.0.1:${port}`);
      }
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

afterEach(() => {
  for (const child of children.splice(0)) {
    child.kill("SIGTERM");
  }
  for (const directory of directories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("serve-static 404 fallback", () => {
  it("serves the built 404 document for an unknown navigation", async () => {
    const root = mkdtempSync(join(tmpdir(), "splashh-static-"));
    directories.push(root);
    writeFileSync(
      join(root, "index.html"),
      "<!doctype html><html><body><h1>Home fixture</h1></body></html>",
    );
    writeFileSync(
      join(root, "404.html"),
      "<!doctype html><html><body><h1>Not found fixture</h1></body></html>",
    );

    const baseUrl = await startServer(root);
    const home = await fetch(`${baseUrl}/`, {
      headers: { accept: "text/html" },
    });
    expect(home.status).toBe(200);
    expect(await home.text()).toContain("Home fixture");

    const missing = await fetch(`${baseUrl}/does-not-exist`, {
      headers: { accept: "text/html" },
    });
    expect(missing.status).toBe(404);
    expect(missing.headers.get("content-type")).toBe(
      "text/html; charset=utf-8",
    );
    expect(await missing.text()).toContain("Not found fixture");
  });

  it("keeps a missing asset an empty 404", async () => {
    const root = mkdtempSync(join(tmpdir(), "splashh-static-"));
    directories.push(root);
    writeFileSync(
      join(root, "404.html"),
      "<!doctype html><html><body>Not found fixture</body></html>",
    );

    const baseUrl = await startServer(root);
    const missing = await fetch(`${baseUrl}/assets/missing.js`, {
      headers: { accept: "*/*" },
    });
    expect(missing.status).toBe(404);
    expect(await missing.text()).toHaveLength(0);
  });
});
