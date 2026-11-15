/**
 * Private implementation. Reachable only through `../index.ts`; an import of
 * this file from outside the package fails the boundary check.
 */
export function formatGreeting(name: string): string {
  return `Hello, ${name}.`;
}
