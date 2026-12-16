import type { MarketingMessageKey } from "./i18n";

/**
 * Phase-one public utility pages share one lightweight, neutral design (D218).
 * They never inherit creator themes or branding; a consuming flow supplies any
 * page-specific action and, once approved, its legal/report links. This module
 * owns the state vocabulary and its catalog pointers so the layout, the state
 * panel and the tests agree on one source of truth (D226).
 */

export const UTILITY_STATES = [
  "success",
  "expired",
  "used",
  "error",
  "rateLimited",
] as const;

export type UtilityState = (typeof UTILITY_STATES)[number];

/** Tone selects a token-backed text colour; it never carries a raw value. */
export type UtilityTone = "good" | "warn" | "neutral" | "danger" | "caution";

export interface UtilityStateCopy {
  readonly labelKey: MarketingMessageKey;
  readonly titleKey: MarketingMessageKey;
  readonly descriptionKey: MarketingMessageKey;
  readonly tone: UtilityTone;
}

export const UTILITY_STATE_COPY: Readonly<
  Record<UtilityState, UtilityStateCopy>
> = {
  success: {
    labelKey: "utility.states.success.label",
    titleKey: "utility.states.success.title",
    descriptionKey: "utility.states.success.description",
    tone: "good",
  },
  expired: {
    labelKey: "utility.states.expired.label",
    titleKey: "utility.states.expired.title",
    descriptionKey: "utility.states.expired.description",
    tone: "warn",
  },
  used: {
    labelKey: "utility.states.used.label",
    titleKey: "utility.states.used.title",
    descriptionKey: "utility.states.used.description",
    tone: "neutral",
  },
  error: {
    labelKey: "utility.states.error.label",
    titleKey: "utility.states.error.title",
    descriptionKey: "utility.states.error.description",
    tone: "danger",
  },
  rateLimited: {
    labelKey: "utility.states.rateLimited.label",
    titleKey: "utility.states.rateLimited.title",
    descriptionKey: "utility.states.rateLimited.description",
    tone: "caution",
  },
};

/**
 * Text-colour classes reference the shared `@theme` tokens (`tokens.css`) so a
 * state can never introduce a literal colour (UI AGENTS "tokens, not literals").
 */
export const UTILITY_TONE_TEXT_CLASSES: Readonly<Record<UtilityTone, string>> =
  {
    good: "text-good-fg",
    warn: "text-warn-fg",
    neutral: "text-neutral-fg",
    danger: "text-danger",
    caution: "text-caution-fg",
  };

export function isUtilityState(value: string): value is UtilityState {
  return (UTILITY_STATES as readonly string[]).includes(value);
}

/** Resolves the tone text class for a state without duplicating the mapping. */
export function utilityToneTextClass(state: UtilityState): string {
  return UTILITY_TONE_TEXT_CLASSES[UTILITY_STATE_COPY[state].tone];
}
