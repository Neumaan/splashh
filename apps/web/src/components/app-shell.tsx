import { useClerk, UserButton } from "@clerk/react";
import type { Role, SessionView } from "@saas/api-contract";
import { routes } from "@saas/config/routes";
import { site } from "@saas/config/site";
import {
  AlertBanner,
  Button,
  SidebarShell,
  ThemeSelector,
  buttonVariants,
  type SidebarLinkRenderer,
  type SidebarNavGroup,
  type SidebarNavItem,
} from "@saas/ui";
import { SignOut, UiIcon } from "@saas/ui/icons";
import { useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  type ReactElement,
  type ReactNode,
} from "react";
import {
  isRouteErrorResponse,
  Link,
  Outlet,
  ScrollRestoration,
  useBlocker,
  useLocation,
  useMatches,
  useNavigate,
  useRouteError,
} from "react-router";

import { loadWebEnv } from "../env";
import { authHttp } from "../lib/client";
import {
  DirtyWorkProvider,
  useDirtyWork,
  useOptionalDirtyWork,
} from "../lib/dirty-work";
import {
  WebI18nProvider,
  useOptionalWebI18n,
  useWebTranslator,
  type WebTranslator,
} from "../lib/i18n";
import {
  APP_ACCOUNT_ITEMS,
  canShowNavItem,
  isNavItemActive,
  visibleNavGroups,
  type AppNavItem,
} from "../lib/navigation";
import { useTheme } from "../lib/theme";
import { SESSION_QUERY_KEY } from "./auth-guard";
import { DirtyLeaveDialog } from "./feedback";

const SessionContext = createContext<SessionView | null>(null);

/**
 * The authenticated session supplied by the shell's route guard. Pages inside
 * the shell read this instead of duplicating the session query or guard.
 */
export function useSession(): SessionView {
  const session = useContext(SessionContext);
  if (session === null) {
    throw new Error("useSession must be used within the authenticated shell.");
  }
  return session;
}

export interface AppRouteHandle {
  readonly title?: ((translator: WebTranslator) => string) | undefined;
}

const HTTP_NOT_FOUND = 404;

function isTitleResolver(
  value: unknown,
): value is (translator: WebTranslator) => string {
  return typeof value === "function";
}

function readRouteTitle(
  handle: unknown,
): ((translator: WebTranslator) => string) | undefined {
  if (handle === null || typeof handle !== "object" || !("title" in handle)) {
    return undefined;
  }
  const title: unknown = handle.title;
  return isTitleResolver(title) ? title : undefined;
}

/**
 * Applies a route-owned, catalog-backed document title after navigation.
 * The fallback is the product name, never a raw route or hardcoded string.
 */
export function DocumentTitle(): null {
  const matches = useMatches();
  const translator = useWebTranslator();
  const titleResolver = [...matches]
    .toReversed()
    .map((match) => readRouteTitle(match.handle))
    .find((resolver) => resolver !== undefined);

  const documentTitle =
    titleResolver === undefined
      ? site.name
      : translator.format("shell.documentTitle", {
          pageTitle: titleResolver(translator),
          productName: site.name,
        });

  useEffect(() => {
    document.title = documentTitle;
  }, [documentTitle]);

  return null;
}

function toSidebarItem(
  item: AppNavItem,
  pathname: string,
  translator: WebTranslator,
): SidebarNavItem {
  return {
    id: item.id,
    label: translator.format(item.labelKey),
    href: item.href,
    icon: <UiIcon icon={item.icon} size={20} />,
    active: isNavItemActive(item, pathname),
  };
}

export function buildSidebarGroups(
  role: Role,
  pathname: string,
  translator: WebTranslator,
): readonly SidebarNavGroup[] {
  return visibleNavGroups(role).map((group) => ({
    id: group.id,
    label:
      group.labelKey === null ? undefined : translator.format(group.labelKey),
    items: group.items.map((item) => toSidebarItem(item, pathname, translator)),
  }));
}

export function buildAccountItems(
  role: Role,
  pathname: string,
  translator: WebTranslator,
): readonly SidebarNavItem[] {
  return APP_ACCOUNT_ITEMS.filter((item) => canShowNavItem(item, role)).map(
    (item) => toSidebarItem(item, pathname, translator),
  );
}

function AppBrand(): ReactElement {
  const translator = useWebTranslator();
  const wordmark = site.assets.wordmark;
  return (
    <Link
      to={routes.app.home()}
      aria-label={translator.format("shell.homeLabel", {
        productName: site.name,
      })}
      className="flex items-center gap-2.5 rounded-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
    >
      {wordmark === null ? (
        <span className="font-heading text-section font-bold tracking-tight">
          {site.name}
        </span>
      ) : (
        <img
          src={wordmark.src}
          width={wordmark.width}
          height={wordmark.height}
          alt=""
          className="h-8 w-auto"
        />
      )}
    </Link>
  );
}

/**
 * Router-aware link renderer shared by the desktop sidebar and mobile drawer.
 * Dirty-work confirmation is handled once for every navigation by
 * `NavigationBlocker`, so registry links stay ordinary router links (D214).
 */
export function useShellLinkRenderer(): SidebarLinkRenderer {
  return useCallback<SidebarLinkRenderer>(
    (item, className, onSelect, content) => {
      return (
        <Link
          to={item.href}
          aria-current={item.active === true ? "page" : undefined}
          className={className}
          onClick={() => {
            onSelect?.();
          }}
        >
          {content}
        </Link>
      );
    },
    [],
  );
}

/**
 * Central navigation guard for every in-app route change that would discard
 * unsaved edits, pending saves or failed saves (D214). The dialog defaults to
 * keeping edits, matching `DirtyWorkProvider`'s page-level confirmation.
 */
function NavigationBlocker({
  isBypassed,
}: {
  readonly isBypassed: () => boolean;
}): ReactElement | null {
  const { snapshot } = useDirtyWork();
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      !isBypassed() &&
      snapshot.hasUnresolvedWork &&
      currentLocation.pathname !== nextLocation.pathname,
  );

  if (blocker.state !== "blocked") {
    return null;
  }

  return (
    <DirtyLeaveDialog
      open
      onKeepEditing={() => {
        blocker.reset();
      }}
      onDiscardAndLeave={() => {
        blocker.proceed();
      }}
    />
  );
}

function hasClerkKey(): boolean {
  try {
    const key = loadWebEnv().VITE_CLERK_PUBLISHABLE_KEY;
    return key !== undefined && key.length > 0;
  } catch {
    return false;
  }
}

function SidebarFooterControls({
  email,
  onSignOut,
}: {
  readonly email: string;
  readonly onSignOut: () => void;
}): ReactElement {
  const translator = useWebTranslator();
  const { mode, setMode } = useTheme();
  const clerkEnabled = hasClerkKey();

  return (
    <div className="flex flex-col gap-4 px-2 pb-2">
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
      <div className="flex min-w-0 flex-col gap-2 border-t border-line pt-3">
        {clerkEnabled ? (
          <div className="px-1">
            <UserButton showName />
          </div>
        ) : (
          <>
            <p className="truncate text-help text-muted" title={email}>
              {email}
            </p>
            <Button
              variant="ghost"
              size="sm"
              className="justify-start"
              onClick={onSignOut}
            >
              <UiIcon icon={SignOut} size={18} />
              {translator.format("shell.signOutLabel")}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

function ClerkSignOutBridge({
  onReady,
}: {
  readonly onReady: (signOut: () => Promise<void>) => void;
}): null {
  const clerk = useClerk();
  useEffect(() => {
    onReady(() => clerk.signOut());
  }, [clerk, onReady]);
  return null;
}

function AuthenticatedShell({
  session,
  children,
}: {
  readonly session: SessionView;
  readonly children: ReactNode;
}): ReactElement {
  const translator = useWebTranslator();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { requestNavigation } = useDirtyWork();
  const { pathname } = useLocation();
  const renderLink = useShellLinkRenderer();
  const signingOutRef = useRef(false);
  const clerkSignOutRef = useRef<(() => Promise<void>) | null>(null);
  const registerClerkSignOut = useCallback((fn: () => Promise<void>) => {
    clerkSignOutRef.current = fn;
  }, []);

  const handleSignOut = useCallback(async (): Promise<void> => {
    signingOutRef.current = true;
    try {
      if (clerkSignOutRef.current !== null) {
        await clerkSignOutRef.current();
      } else {
        await authHttp.signOut();
      }
      queryClient.setQueryData(SESSION_QUERY_KEY, null);
      await navigate(routes.app.signIn());
    } finally {
      signingOutRef.current = false;
    }
  }, [navigate, queryClient]);

  return (
    <SessionContext.Provider value={session}>
      {hasClerkKey() ? (
        <ClerkSignOutBridge onReady={registerClerkSignOut} />
      ) : null}
      <SidebarShell
        brand={<AppBrand />}
        groups={buildSidebarGroups(session.role, pathname, translator)}
        footerItems={buildAccountItems(session.role, pathname, translator)}
        sidebarFooter={
          <SidebarFooterControls
            email={session.email}
            onSignOut={() => {
              requestNavigation(() => {
                void handleSignOut();
              });
            }}
          />
        }
        navAriaLabel={translator.format("nav.sidebarLabel")}
        menuButtonLabel={translator.format("nav.openMenu")}
        drawerTitle={translator.format("nav.sidebarLabel")}
        closeDrawerLabel={translator.format("nav.closeMenu")}
        skipToContentLabel={translator.format("shell.skipToContent")}
        renderLink={renderLink}
      >
        {children}
      </SidebarShell>
      <NavigationBlocker isBypassed={() => signingOutRef.current} />
    </SessionContext.Provider>
  );
}

function DirtyWorkBoundary({
  children,
}: {
  readonly children: ReactNode;
}): ReactElement {
  const existing = useOptionalDirtyWork();
  if (existing !== null) {
    return <>{children}</>;
  }
  return <DirtyWorkProvider>{children}</DirtyWorkProvider>;
}

/**
 * Wraps authenticated routes in the shared shell and the dirty-work coordinator
 * (D213, D214). The caller supplies the already-guarded session.
 */
export function AppShell({
  session,
  children,
}: {
  readonly session: SessionView;
  readonly children: ReactNode;
}): ReactElement {
  const outerI18n = useOptionalWebI18n();

  return (
    <WebI18nProvider
      {...(outerI18n !== null
        ? {
            translator: outerI18n.translator,
            formattingLocale: outerI18n.formattingLocale,
            direction: outerI18n.direction,
          }
        : {})}
      timeZone={session.timezone}
    >
      <DirtyWorkBoundary>
        <AuthenticatedShell session={session}>{children}</AuthenticatedShell>
      </DirtyWorkBoundary>
    </WebI18nProvider>
  );
}

export function RootRoute(): ReactElement {
  return (
    <>
      <ScrollRestoration />
      <DocumentTitle />
      <Outlet />
    </>
  );
}

/**
 * Friendly route-level failure boundary. Raw error text and stack traces never
 * reach the interface; the message is catalog copy with a retry and a safe exit.
 */
export function RouteErrorBoundary(): ReactElement {
  const translator = useWebTranslator();
  const error = useRouteError();
  const isNotFound =
    isRouteErrorResponse(error) && error.status === HTTP_NOT_FOUND;

  useEffect(() => {
    document.title = translator.format("shell.documentTitle", {
      pageTitle: isNotFound
        ? translator.format("shell.pageNotFoundTitle")
        : translator.format("shell.errorTitle"),
      productName: site.name,
    });
  }, [isNotFound, translator]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-bg px-5 py-10">
      <div className="flex w-full max-w-xl flex-col gap-4 rounded-lg border border-line bg-surface p-6">
        <AlertBanner
          tone={isNotFound ? "info" : "danger"}
          title={
            isNotFound
              ? translator.format("shell.pageNotFoundTitle")
              : translator.format("shell.errorTitle")
          }
        >
          {isNotFound
            ? translator.format("shell.pageNotFoundDescription")
            : translator.format("shell.errorDescription")}
        </AlertBanner>
        <div className="flex flex-wrap gap-2.5">
          <Link
            to={routes.app.home()}
            className={buttonVariants({ variant: "primary" })}
          >
            {translator.format("shell.backToDashboard")}
          </Link>
          <Button variant="secondary" onClick={() => window.location.reload()}>
            {translator.format("shell.errorReload")}
          </Button>
        </div>
      </div>
    </main>
  );
}

export function NotFoundPage(): ReactElement {
  const translator = useWebTranslator();

  return (
    <main className="flex min-h-screen items-center justify-center bg-bg px-5 py-10">
      <div className="flex w-full max-w-xl flex-col items-center gap-3 rounded-lg border border-line bg-surface px-6 py-10 text-center">
        <p className="text-overline font-semibold uppercase tracking-wider text-muted-2">
          {site.name}
        </p>
        <h1 className="font-heading text-h1 font-bold tracking-tight text-ink">
          {translator.format("shell.pageNotFoundTitle")}
        </h1>
        <p className="max-w-md text-body text-muted">
          {translator.format("shell.pageNotFoundDescription")}
        </p>
        <Link
          to={routes.app.home()}
          className={buttonVariants({ variant: "primary" })}
        >
          {translator.format("shell.backToDashboard")}
        </Link>
      </div>
    </main>
  );
}
