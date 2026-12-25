import type { CSSProperties } from "react";

import { escapeCssCustomPropertyValue } from "./escaping.ts";

/**
 * Safe CSS-variable seam for creator themes (Spec 7, T07.01 handoff to
 * T08.01). T08.01 owns the theme JSON schema and presets; until it lands this
 * seam accepts only the allowlisted variable names below and falls back to the
 * shared `@saas/ui` tokens. No palette or preset is invented here.
 */
export const themeVariableNames = [
  "--spr-theme-bg",
  "--spr-theme-surface",
  "--spr-theme-text",
  "--spr-theme-muted",
  "--spr-theme-accent",
  "--spr-theme-accent-text",
  "--spr-theme-border",
  "--spr-theme-radius",
  "--spr-theme-font-heading",
  "--spr-theme-font-body",
] as const;

export type ThemeVariableName = (typeof themeVariableNames)[number];

export type ThemeVariables = Partial<Record<ThemeVariableName, string>>;

const ALLOWED_THEME_NAMES: ReadonlySet<string> = new Set(themeVariableNames);

/**
 * Converts untrusted host theme input into a React style object containing
 * only allowlisted custom properties with validated values.
 */
export function themeStyle(
  theme: ThemeVariables | undefined,
): CSSProperties | undefined {
  if (theme === undefined) {
    return undefined;
  }
  const style: Record<string, string> = {};
  for (const [name, rawValue] of Object.entries(theme)) {
    if (!ALLOWED_THEME_NAMES.has(name) || typeof rawValue !== "string") {
      continue;
    }
    const safe = escapeCssCustomPropertyValue(rawValue);
    if (safe !== undefined) {
      style[name] = safe;
    }
  }
  return Object.keys(style).length === 0 ? undefined : style;
}
