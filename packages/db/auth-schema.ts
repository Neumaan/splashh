import {
  account,
  session,
  twoFactor,
  user,
  verification,
} from "./lib/schema/auth";

/**
 * Auth-only entry point consumed exclusively by `@saas/auth` for the Better Auth
 * Drizzle adapter. Blocked from `apps/*` by `.dependency-cruiser.cjs`.
 */
export const authSchema = {
  user,
  session,
  account,
  verification,
  twoFactor,
};
