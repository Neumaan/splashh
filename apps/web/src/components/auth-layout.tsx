import { limits } from "@saas/config/limits";
import { site } from "@saas/config/site";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CopyButton,
  QuietPanel,
  Separator,
  ThemeSelector,
} from "@saas/ui";
import type { ReactElement, ReactNode } from "react";

import { useWebTranslator, type WebTranslator } from "../lib/i18n";
import { useTheme } from "../lib/theme";

export const AUTH_TEXT_LINK_CLASSES =
  "inline-flex min-h-target items-center rounded-xs text-control font-semibold text-forest underline underline-offset-4 hover:opacity-80";

export interface AuthLayoutProps {
  readonly title: string;
  readonly subtitle?: ReactNode | undefined;
  readonly footer?: ReactNode | undefined;
  readonly showEmbeddedBrowserGuidance?: boolean | undefined;
  readonly children: ReactNode;
}

function AuthWordmark(): ReactElement {
  const wordmark = site.assets.wordmark;
  if (wordmark === null) {
    return (
      <span className="font-heading text-h2 font-bold tracking-tight text-ink">
        {site.name}
      </span>
    );
  }
  return (
    <img
      src={wordmark.src}
      width={wordmark.width}
      height={wordmark.height}
      alt={site.name}
      className="h-8 w-auto"
    />
  );
}

function EmbeddedBrowserNotice({
  translator,
}: {
  readonly translator: WebTranslator;
}): ReactElement {
  const currentUrl =
    typeof window !== "undefined" ? window.location.href : site.urls.app;

  return (
    <QuietPanel className="flex flex-col gap-3 border border-line">
      <div className="flex flex-col gap-1">
        <p className="text-control font-semibold text-ink">
          {translator.format("auth.embeddedBrowserTitle")}
        </p>
        <p className="text-help text-muted">
          {translator.format("auth.embeddedBrowserDescription")}
        </p>
      </div>
      <div>
        <CopyButton
          value={currentUrl}
          label={translator.format("auth.copyPageLink")}
          copiedLabel={translator.format("auth.copiedPageLink")}
          errorLabel={translator.format("common.copyFailed")}
        />
      </div>
    </QuietPanel>
  );
}

/**
 * Centered notebook card layout for unauthenticated and gate screens
 * (`design-system.md` §§3.1, 3.13, `D207`, `D222`).
 */
export function AuthLayout({
  title,
  subtitle,
  footer,
  showEmbeddedBrowserGuidance = false,
  children,
}: AuthLayoutProps): ReactElement {
  const translator = useWebTranslator();
  const { mode, setMode } = useTheme();

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-bg px-4 py-8 text-ink sm:px-6">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-toast focus:rounded-sm focus:bg-card focus:px-4 focus:py-2 focus:text-control focus:font-semibold focus:text-ink"
      >
        {translator.format("shell.skipToContent")}
      </a>

      <div className="flex w-full max-w-md flex-col gap-5">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <AuthWordmark />
          <ThemeSelector
            label={translator.format("shell.themeLabel")}
            value={mode}
            onValueChange={setMode}
            labels={{
              system: translator.format("shell.themeSystem"),
              light: translator.format("shell.themeLight"),
              dark: translator.format("shell.themeDark"),
            }}
          />
        </header>

        <main id="main-content" className="flex w-full flex-col gap-4">
          <Card>
            <CardHeader>
              <h1 className="font-heading text-h1 font-bold tracking-tight text-ink">
                {title}
              </h1>
              {subtitle !== undefined && subtitle !== null ? (
                <CardDescription>{subtitle}</CardDescription>
              ) : null}
            </CardHeader>
            <CardContent>{children}</CardContent>
            {footer !== undefined && footer !== null ? (
              <CardFooter className="flex-wrap justify-between gap-x-4 gap-y-1 border-t border-divider pt-4">
                {footer}
              </CardFooter>
            ) : null}
          </Card>

          {showEmbeddedBrowserGuidance ? (
            <EmbeddedBrowserNotice translator={translator} />
          ) : null}
        </main>
      </div>
    </div>
  );
}

/**
 * Horizontal divider separating Google OAuth from email/password fields.
 */
export function AuthEmailDivider(): ReactElement {
  const translator = useWebTranslator();
  return (
    <div className="flex items-center gap-3">
      <Separator className="flex-1" />
      <span className="shrink-0 text-help text-muted">
        {translator.format("auth.orWithEmail")}
      </span>
      <Separator className="flex-1" />
    </div>
  );
}

/**
 * Validates the shared 15–128 character password policy (`D188`).
 */
export function validatePasswordLength(
  password: string,
  translator: WebTranslator,
): string | undefined {
  if (password.length < limits.auth.passwordMinLength) {
    return translator.format("auth.passwordTooShort", {
      minLength: limits.auth.passwordMinLength,
    });
  }
  if (password.length > limits.auth.passwordMaxLength) {
    return translator.format("auth.passwordTooLong", {
      maxLength: limits.auth.passwordMaxLength,
    });
  }
  return undefined;
}
