import type { SlugUnavailableReason } from "@saas/api-contract";
import { limits } from "@saas/config/limits";
import {
  SLUG_MAX_LENGTH,
  SLUG_MIN_LENGTH,
  validateSlug,
} from "@saas/config/routes";
import type { BadgeTone } from "@saas/ui";
import { useQuery } from "@tanstack/react-query";
import { useDeferredValue } from "react";

import { apiClient } from "./client";
import { parseApiError } from "./error-map";
import type { WebTranslator } from "./i18n";
import { queryKeys } from "./query-keys";

export interface SlugAvailabilityState {
  readonly statusText: string | null;
  readonly statusTone: BadgeTone;
  readonly available: boolean;
}

function slugUnavailableText(
  reason: SlugUnavailableReason | undefined,
  translator: WebTranslator,
): string {
  if (reason === undefined) {
    return translator.format("slug.available");
  }
  if (reason === "taken") {
    return translator.format("slug.taken");
  }
  if (reason === "cooldown") {
    return translator.format("slug.cooldown", {
      days: limits.auth.slugCooldownDays,
    });
  }
  return translator.format("slug.invalid", {
    minLength: SLUG_MIN_LENGTH,
    maxLength: SLUG_MAX_LENGTH,
  });
}

/**
 * Live slug availability with the deferred-value debounce pattern (T06.02):
 * local `validateSlug` runs first so a locally invalid slug never hits the
 * API, and only settled input reaches `slug.checkAvailability`.
 */
export function useSlugAvailability(
  slug: string,
  translator: WebTranslator,
): SlugAvailabilityState {
  const trimmed = slug.trim().toLowerCase();
  const deferredSlug = useDeferredValue(trimmed);
  const local = trimmed.length > 0 ? validateSlug(trimmed) : undefined;
  const localValid = local?.valid === true;

  const checkQuery = useQuery({
    queryKey: queryKeys.slug.availability(deferredSlug),
    queryFn: () => apiClient.slug.checkAvailability({ slug: deferredSlug }),
    enabled: localValid && deferredSlug === trimmed && trimmed.length > 0,
  });

  if (local === undefined) {
    return { statusText: null, statusTone: "neutral", available: false };
  }
  if (!local.valid) {
    return {
      statusText: slugUnavailableText(local.reason, translator),
      statusTone: "warn",
      available: false,
    };
  }
  if (deferredSlug !== trimmed || checkQuery.isPending) {
    return {
      statusText: translator.format("slug.checking"),
      statusTone: "info",
      available: false,
    };
  }
  if (checkQuery.isError) {
    return {
      statusText: parseApiError(checkQuery.error, translator).message,
      statusTone: "warn",
      available: false,
    };
  }
  const available = checkQuery.data.available;
  return {
    statusText: slugUnavailableText(checkQuery.data.reason, translator),
    statusTone: available ? "good" : "warn",
    available,
  };
}
