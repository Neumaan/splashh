import { useEffect, useId, useRef } from "react";

import { loadWebEnv } from "../env";

declare global {
  interface Window {
    turnstile?: {
      render(
        container: HTMLElement,
        options: {
          readonly sitekey: string;
          readonly callback: (token: string) => void;
          readonly "expired-callback"?: () => void;
        },
      ): string;
      remove?(widgetId: string): void;
    };
  }
}

function resolveSiteKey(): string | undefined {
  try {
    return loadWebEnv().VITE_TURNSTILE_SITE_KEY;
  } catch {
    return undefined;
  }
}

export interface TurnstileFieldProps {
  readonly onToken: (token: string) => void;
}

/**
 * Renders Cloudflare Turnstile only when `VITE_TURNSTILE_SITE_KEY` is configured
 * (D159). Locally without a key, the widget stays inert.
 */
export function TurnstileField({ onToken }: TurnstileFieldProps) {
  const siteKey = resolveSiteKey();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const labelId = useId();

  useEffect(() => {
    const container = containerRef.current;
    if (
      siteKey === undefined ||
      container === null ||
      window.turnstile === undefined
    ) {
      return undefined;
    }
    const widgetId = window.turnstile.render(container, {
      sitekey: siteKey,
      callback: onToken,
      "expired-callback": () => onToken(""),
    });
    return () => {
      window.turnstile?.remove?.(widgetId);
    };
  }, [siteKey, onToken]);

  if (siteKey === undefined) {
    return null;
  }
  return <div id={labelId} ref={containerRef} data-testid="turnstile-widget" />;
}
