import { SLUG_MAX_LENGTH, routes } from "@saas/config/routes";
import { site } from "@saas/config/site";
import { FormField, Input, StatusChip, type BadgeTone } from "@saas/ui";
import { type ReactElement } from "react";

import { useWebTranslator, type WebMessageKey } from "../lib/i18n";

export interface SlugClaimFieldProps {
  /** The catalog label naming the field on the owning screen. */
  readonly labelKey: WebMessageKey;
  readonly slug: string;
  readonly onSlugChange: (value: string) => void;
  readonly statusText: string | null;
  readonly statusTone: BadgeTone;
}

/**
 * The shared slug claim field (T06.02): the public address is always composed
 * from `site.urls` + `routes.public.creator()` — never a hardcoded host or
 * prefix — followed by the live availability status chip.
 */
export function SlugClaimField({
  labelKey,
  slug,
  onSlugChange,
  statusText,
  statusTone,
}: SlugClaimFieldProps): ReactElement {
  const translator = useWebTranslator();
  const slugPrefix = `${site.urls.marketing}${routes.public.creator("")}`;

  return (
    <>
      <FormField label={translator.format(labelKey)}>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <span className="text-control font-medium text-muted">
            {slugPrefix}
          </span>
          <Input
            type="text"
            required
            maxLength={SLUG_MAX_LENGTH}
            autoComplete="off"
            spellCheck={false}
            value={slug}
            onChange={(event) => onSlugChange(event.target.value)}
          />
        </div>
      </FormField>
      {statusText !== null ? (
        <div role="status" className="flex items-center">
          <StatusChip tone={statusTone} label={statusText} />
        </div>
      ) : null}
    </>
  );
}
