import { site } from "@saas/config/site";
import { Inngest } from "inngest";

const SLUG = site.name.toLowerCase().replace(/[^a-z0-9]+/gu, "-");

export interface InngestEnv {
  INNGEST_EVENT_KEY?: string | undefined;
  INNGEST_SIGNING_KEY?: string | undefined;
  INNGEST_DEV?: string | undefined;
}

/** One client with a stable app id; no secret is ever logged. */
export function createInngest(env: InngestEnv): Inngest {
  return new Inngest({
    id: SLUG,
    ...(env.INNGEST_EVENT_KEY === undefined
      ? {}
      : { eventKey: env.INNGEST_EVENT_KEY }),
    ...(env.INNGEST_SIGNING_KEY === undefined
      ? {}
      : { signingKey: env.INNGEST_SIGNING_KEY }),
    isDev: env.INNGEST_DEV === "1",
  });
}

export const APP_ID = SLUG;
