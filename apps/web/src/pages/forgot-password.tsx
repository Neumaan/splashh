import { routes } from "@saas/config/routes";
import type { ReactElement } from "react";
import { Navigate } from "react-router";

/** Clerk handles password reset directly on the hosted sign-in flow. */
export function ForgotPasswordPage(): ReactElement {
  return <Navigate to={routes.app.signIn()} replace />;
}

export default ForgotPasswordPage;
