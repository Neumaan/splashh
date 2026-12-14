import { routes } from "@saas/config/routes";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { createBrowserRouter, Link, RouterProvider, useNavigate } from "react-router";

import { ProtectedRoute, SESSION_QUERY_KEY } from "./components/auth-guard";
import { authHttp } from "./lib/client";
import { messages } from "./messages/en";
import { ConsentPage } from "./pages/consent";
import { ForgotPasswordPage } from "./pages/forgot-password";
import { OnboardingPage } from "./pages/onboarding";
import { ReactivatePage } from "./pages/reactivate";
import { ResetPasswordPage } from "./pages/reset-password";
import { SettingsPage } from "./pages/settings";
import { SignInPage } from "./pages/sign-in";
import { SignUpPage } from "./pages/sign-up";

const queryClient = new QueryClient();

function DashboardHome() {
  const navigate = useNavigate();
  const qc = useQueryClient();

  async function handleSignOut(): Promise<void> {
    await authHttp.signOut();
    qc.setQueryData(SESSION_QUERY_KEY, null);
    await navigate(routes.app.signIn());
  }

  return (
    <ProtectedRoute>
      {(session) => (
        <main>
          <h1>{messages.nav.dashboard}</h1>
          <p>{session.email}</p>
          <nav aria-label={messages.nav.dashboard}>
            <Link to={routes.app.onboarding()}>{messages.nav.onboarding}</Link>
            <Link to={routes.app.settings()}>{messages.nav.settings}</Link>
            <button type="button" onClick={() => void handleSignOut()}>
              {messages.common.signOut}
            </button>
          </nav>
        </main>
      )}
    </ProtectedRoute>
  );
}

const router = createBrowserRouter([
  { path: routes.app.home(), Component: DashboardHome },
  { path: routes.app.signIn(), Component: SignInPage },
  { path: routes.app.signUp(), Component: SignUpPage },
  { path: routes.app.forgotPassword(), Component: ForgotPasswordPage },
  { path: routes.app.resetPassword(), Component: ResetPasswordPage },
  { path: routes.app.consent(), Component: ConsentPage },
  { path: routes.app.reactivate(), Component: ReactivatePage },
  { path: routes.app.onboarding(), Component: OnboardingPage },
  { path: routes.app.settings(), Component: SettingsPage },
]);

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}
