import { ClerkProvider, useAuth } from "@clerk/react";
import { routes } from "@saas/config/routes";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useRef, type ReactNode } from "react";
import { createBrowserRouter, Outlet, RouterProvider } from "react-router";

import {
  AppShell,
  NotFoundPage,
  RootRoute,
  RouteErrorBoundary,
  type AppRouteHandle,
} from "./components/app-shell";
import { ProtectedRoute } from "./components/auth-guard";
import { PwaNotices } from "./components/pwa-notices";
import { ToastHost } from "./components/toast-host";
import { resolveClerkPublishableKey } from "./env";
import { setAuthTokenGetter } from "./lib/client";
import { DirtyWorkProvider } from "./lib/dirty-work";
import { WebI18nProvider } from "./lib/i18n";
import { PwaProvider } from "./lib/pwa";
import { ThemeProvider } from "./lib/theme";
import { HomePage } from "./pages/home";

const queryClient = new QueryClient();

/**
 * Authenticated routes load on demand so the cold dashboard bundle stays under
 * the D223 250 KiB JS ceiling. Home is the only eagerly imported screen.
 */
const lazyConsentPage = async () => ({
  Component: (await import("./pages/consent")).ConsentPage,
});
const lazyForgotPasswordPage = async () => ({
  Component: (await import("./pages/forgot-password")).ForgotPasswordPage,
});
const lazyOnboardingPage = async () => ({
  Component: (await import("./pages/onboarding")).OnboardingPage,
});
const lazyPagesPage = async () => ({
  Component: (await import("./pages/pages")).PagesPage,
});
const lazyEditorPage = async () => ({
  Component: (await import("./pages/editor")).EditorPage,
});
const lazyMediaPage = async () => ({
  Component: (await import("./pages/media")).MediaPage,
});
const lazyReactivatePage = async () => ({
  Component: (await import("./pages/reactivate")).ReactivatePage,
});
const lazyResetPasswordPage = async () => ({
  Component: (await import("./pages/reset-password")).ResetPasswordPage,
});
const lazySettingsPage = async () => ({
  Component: (await import("./pages/settings")).SettingsPage,
});
const lazySignInPage = async () => ({
  Component: (await import("./pages/sign-in")).SignInPage,
});
const lazySignUpPage = async () => ({
  Component: (await import("./pages/sign-up")).SignUpPage,
});

const HOME_HANDLE = {
  title: (translator) => translator.format("nav.home"),
} satisfies AppRouteHandle;

const SETTINGS_HANDLE = {
  title: (translator) => translator.format("settings.title"),
} satisfies AppRouteHandle;

const SIGN_IN_HANDLE = {
  title: (translator) => translator.format("auth.signInDocumentTitle"),
} satisfies AppRouteHandle;

const SIGN_UP_HANDLE = {
  title: (translator) => translator.format("auth.signUpDocumentTitle"),
} satisfies AppRouteHandle;

const FORGOT_PASSWORD_HANDLE = {
  title: (translator) => translator.format("auth.forgotPasswordTitle"),
} satisfies AppRouteHandle;

const RESET_PASSWORD_HANDLE = {
  title: (translator) => translator.format("auth.resetPasswordTitle"),
} satisfies AppRouteHandle;

const CONSENT_HANDLE = {
  title: (translator) => translator.format("consent.title"),
} satisfies AppRouteHandle;

const REACTIVATE_HANDLE = {
  title: (translator) => translator.format("reactivate.title"),
} satisfies AppRouteHandle;

const ONBOARDING_HANDLE = {
  title: (translator) => translator.format("onboarding.title"),
} satisfies AppRouteHandle;

const PAGES_HANDLE = {
  title: (translator) => translator.format("pages.documentTitle"),
} satisfies AppRouteHandle;

const EDITOR_HANDLE = {
  title: (translator) => translator.format("editor.documentTitle"),
} satisfies AppRouteHandle;

const MEDIA_HANDLE = {
  title: (translator) => translator.format("nav.media"),
} satisfies AppRouteHandle;

const NOT_FOUND_HANDLE = {
  title: (translator) => translator.format("shell.pageNotFoundTitle"),
} satisfies AppRouteHandle;

function AuthenticatedLayout() {
  return (
    <ProtectedRoute>
      {(session) => (
        <AppShell session={session}>
          <Outlet />
        </AppShell>
      )}
    </ProtectedRoute>
  );
}

const router = createBrowserRouter([
  {
    Component: RootRoute,
    ErrorBoundary: RouteErrorBoundary,
    children: [
      {
        path: routes.app.home(),
        Component: AuthenticatedLayout,
        children: [
          { index: true, Component: HomePage, handle: HOME_HANDLE },
          {
            path: routes.app.settings(),
            lazy: lazySettingsPage,
            handle: SETTINGS_HANDLE,
          },
          {
            path: routes.app.pages(),
            lazy: lazyPagesPage,
            handle: PAGES_HANDLE,
          },
          {
            path: routes.app.pageEditorPattern(),
            lazy: lazyEditorPage,
            handle: EDITOR_HANDLE,
          },
          {
            path: routes.app.media(),
            lazy: lazyMediaPage,
            handle: MEDIA_HANDLE,
          },
        ],
      },
      {
        path: `${routes.app.signIn()}/*`,
        lazy: lazySignInPage,
        handle: SIGN_IN_HANDLE,
      },
      {
        path: `${routes.app.signUp()}/*`,
        lazy: lazySignUpPage,
        handle: SIGN_UP_HANDLE,
      },
      {
        path: routes.app.forgotPassword(),
        lazy: lazyForgotPasswordPage,
        handle: FORGOT_PASSWORD_HANDLE,
      },
      {
        path: routes.app.resetPassword(),
        lazy: lazyResetPasswordPage,
        handle: RESET_PASSWORD_HANDLE,
      },
      {
        path: routes.app.consent(),
        lazy: lazyConsentPage,
        handle: CONSENT_HANDLE,
      },
      {
        path: routes.app.reactivate(),
        lazy: lazyReactivatePage,
        handle: REACTIVATE_HANDLE,
      },
      {
        path: routes.app.onboarding(),
        lazy: lazyOnboardingPage,
        handle: ONBOARDING_HANDLE,
      },
      ...(import.meta.env.DEV
        ? [
            {
              path: "/dev-gallery",
              lazy: async () => ({
                Component: (await import("./pages/dev-gallery")).DevGalleryPage,
              }),
              handle: {
                title: () => "Component & token gallery",
              } satisfies AppRouteHandle,
            },
          ]
        : []),
      {
        path: "*",
        Component: NotFoundPage,
        handle: NOT_FOUND_HANDLE,
      },
    ],
  },
]);

function ClerkTokenBridge({ children }: { readonly children: ReactNode }) {
  const { getToken } = useAuth();
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  const getter = () => getTokenRef.current();
  // Register synchronously for first render and re-register in useEffect so
  // React StrictMode's simulated unmount/remount leaves the getter active.
  setAuthTokenGetter(getter);
  useEffect(() => {
    setAuthTokenGetter(getter);
    return () => {
      setAuthTokenGetter(null);
    };
  }, []);
  return <>{children}</>;
}

export function App() {
  const clerkKey = resolveClerkPublishableKey();
  const content = (
    <WebI18nProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <DirtyWorkProvider>
            <PwaProvider>
              <RouterProvider router={router} />
              <PwaNotices />
              <ToastHost />
            </PwaProvider>
          </DirtyWorkProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </WebI18nProvider>
  );

  if (clerkKey === undefined) {
    return content;
  }

  return (
    <ClerkProvider publishableKey={clerkKey}>
      <ClerkTokenBridge>{content}</ClerkTokenBridge>
    </ClerkProvider>
  );
}
