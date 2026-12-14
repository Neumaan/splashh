import { formatGreeting } from "./lib/impl.ts";

/**
 * Public entry point. The caller sees one small function; how it is built is
 * an implementation detail living in `lib/`.
 */
export function greet(name: string): string {
  return formatGreeting(name);
}
