import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, readdirSync } from "node:fs";

/**
 * Shared process helpers for the guardrail, hook and template tests. pnpm is a
 * `.cmd` shim on Windows, which Node cannot spawn without a shell; quoting the
 * arguments here keeps the behaviour identical on both machines.
 */

export interface CommandResult {
  status: number | null;
  output: string;
}

export function posix(path: string): string {
  return path.split("\\").join("/");
}

export function run(
  executable: string,
  args: string[],
  cwd: string,
  env: NodeJS.ProcessEnv = {},
): CommandResult {
  const command = [executable, ...args]
    .map((part) =>
      /\s/u.test(part) ? `"${part.replaceAll('"', '\\"')}"` : part,
    )
    .join(" ");
  const result = spawnSync(command, {
    shell: true,
    cwd,
    encoding: "utf8",
    env: { ...process.env, ...env },
    maxBuffer: 20_000_000,
  });
  return {
    status: result.status,
    output: `${result.stdout}\n${result.stderr}\n${result.error?.message ?? ""}`,
  };
}

export function runNode(
  script: string,
  args: string[],
  cwd: string = process.cwd(),
  env: NodeJS.ProcessEnv = {},
): CommandResult {
  const result = spawnSync(process.execPath, [script, ...args], {
    cwd,
    encoding: "utf8",
    env: { ...process.env, ...env },
    maxBuffer: 20_000_000,
  });
  return {
    status: result.status,
    output: `${result.stdout}\n${result.stderr}\n${result.error?.message ?? ""}`,
  };
}

export function copyTree(source: string, destination: string): void {
  mkdirSync(destination, { recursive: true });
  for (const entry of readdirSync(source, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".git") {
      continue;
    }
    const from = `${source}/${entry.name}`;
    const to = `${destination}/${entry.name}`;
    if (entry.isDirectory()) {
      copyTree(from, to);
    } else {
      copyFileSync(from, to);
    }
  }
}
