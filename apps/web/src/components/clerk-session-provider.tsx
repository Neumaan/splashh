import {
  ClerkProvider,
  SignIn,
  SignUp,
  useAuth,
  useClerk,
  UserButton,
  UserProfile,
} from "@clerk/react";
import { routes } from "@saas/config/routes";
import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  type ReactElement,
  type ReactNode,
} from "react";

import { setAuthTokenGetter } from "../lib/client";
import { ClerkSessionBridgeContext } from "./auth-guard";

function ClerkTokenBridge({
  children,
}: {
  readonly children: ReactNode;
}): ReactElement {
  const { getToken, isLoaded } = useAuth();
  const clerk = useClerk();
  const getTokenRef = useRef(getToken);
  const getter = useCallback(() => getTokenRef.current(), []);
  // Keep ref and module token bridge updated before paint/effects without
  // mutating global state during render; StrictMode re-runs layout effect.
  useLayoutEffect(() => {
    getTokenRef.current = getToken;
    setAuthTokenGetter(getter);
    return () => {
      setAuthTokenGetter(null);
    };
  }, [getToken, getter]);
  const signOut = useCallback(() => clerk.signOut(), [clerk]);
  const bridgeValue = useMemo(
    () => ({ isLoaded, signOut }),
    [isLoaded, signOut],
  );
  return (
    <ClerkSessionBridgeContext.Provider value={bridgeValue}>
      {children}
    </ClerkSessionBridgeContext.Provider>
  );
}

export function ClerkSessionProvider({
  publishableKey,
  children,
}: {
  readonly publishableKey: string;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <ClerkProvider publishableKey={publishableKey}>
      <ClerkTokenBridge>{children}</ClerkTokenBridge>
    </ClerkProvider>
  );
}

export function ClerkUserButton(): ReactElement {
  return <UserButton showName />;
}

export function ClerkSignIn(): ReactElement {
  return (
    <SignIn
      routing="path"
      path={routes.app.signIn()}
      signUpUrl={routes.app.signUp()}
      fallbackRedirectUrl={routes.app.home()}
    />
  );
}

export function ClerkSignUp(): ReactElement {
  return (
    <SignUp
      routing="path"
      path={routes.app.signUp()}
      signInUrl={routes.app.signIn()}
      fallbackRedirectUrl={routes.app.onboarding()}
    />
  );
}

export function ClerkUserProfile(): ReactElement {
  return <UserProfile routing="hash" />;
}
