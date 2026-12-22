import { SignUp } from "@clerk/react";
import { routes } from "@saas/config/routes";
import { site } from "@saas/config/site";
import { AlertBanner } from "@saas/ui";
import type { ReactElement } from "react";
import { Link } from "react-router";

import { AUTH_TEXT_LINK_CLASSES, AuthLayout } from "../components/auth-layout";
import { resolveClerkPublishableKey } from "../env";
import { useWebTranslator } from "../lib/i18n";

export function SignUpPage(): ReactElement {
  const translator = useWebTranslator();
  const clerkEnabled = resolveClerkPublishableKey() !== undefined;

  return (
    <AuthLayout
      title={translator.format("auth.signUpTitle", { productName: site.name })}
      subtitle={translator.format("auth.signUpSubtitle")}
      showEmbeddedBrowserGuidance
      footer={
        <Link to={routes.app.signIn()} className={AUTH_TEXT_LINK_CLASSES}>
          {translator.format("auth.haveAccountLink")}
        </Link>
      }
    >
      {clerkEnabled ? (
        <div className="flex justify-center">
          <SignUp
            routing="path"
            path={routes.app.signUp()}
            signInUrl={routes.app.signIn()}
            fallbackRedirectUrl={routes.app.onboarding()}
          />
        </div>
      ) : (
        <AlertBanner
          tone="info"
          title={translator.format("auth.signUpTitle", {
            productName: site.name,
          })}
        >
          {translator.format("shell.errorDescription")}
        </AlertBanner>
      )}
    </AuthLayout>
  );
}

export default SignUpPage;
