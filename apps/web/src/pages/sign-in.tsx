import { SignIn } from "@clerk/react";
import { routes } from "@saas/config/routes";
import { site } from "@saas/config/site";
import { AlertBanner } from "@saas/ui";
import type { ReactElement } from "react";
import { Link } from "react-router";

import { AUTH_TEXT_LINK_CLASSES, AuthLayout } from "../components/auth-layout";
import { resolveClerkPublishableKey } from "../env";
import { useWebTranslator } from "../lib/i18n";

export function SignInPage(): ReactElement {
  const translator = useWebTranslator();
  const clerkEnabled = resolveClerkPublishableKey() !== undefined;

  return (
    <AuthLayout
      title={translator.format("auth.signInTitle", { productName: site.name })}
      subtitle={translator.format("auth.signInSubtitle", {
        productName: site.name,
      })}
      showEmbeddedBrowserGuidance
      footer={
        <Link to={routes.app.signUp()} className={AUTH_TEXT_LINK_CLASSES}>
          {translator.format("auth.needAccountLink")}
        </Link>
      }
    >
      {clerkEnabled ? (
        <div className="flex justify-center">
          <SignIn
            routing="path"
            path={routes.app.signIn()}
            signUpUrl={routes.app.signUp()}
            fallbackRedirectUrl={routes.app.home()}
          />
        </div>
      ) : (
        <AlertBanner
          tone="info"
          title={translator.format("auth.signInTitle", {
            productName: site.name,
          })}
        >
          {translator.format("shell.errorDescription")}
        </AlertBanner>
      )}
    </AuthLayout>
  );
}

export default SignInPage;
