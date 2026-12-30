import { contract } from "@saas/api-contract";
import { implement } from "@orpc/server";

import { buildAccountHandlers } from "./account-handlers";
import { buildAuthHandlers } from "./auth-handlers";
import type { RpcContext, RpcDeps } from "./context";
import { buildLinksHandlers } from "./links-handlers";
import { buildSlugAndOnboardingHandlers } from "./onboarding-handlers";
import { buildMediaHandlers } from "./media-handlers";
import { buildModerationHandlers } from "./moderation-handlers";
import { buildPagesHandlers } from "./pages-handlers";
import { buildSafetyHandlers } from "./safety-handlers";
import { buildQrHandlers } from "./qr-handlers";
import { buildThemesHandlers } from "./themes-handlers";

const base = implement(contract).$context<RpcContext>();

export function createRpcRouter(deps: RpcDeps) {
  const { slug, onboarding } = buildSlugAndOnboardingHandlers(deps);
  return {
    system: {
      info: base.system.info.handler(() => ({
        version: deps.version,
        commit: deps.commit,
      })),
    },
    auth: buildAuthHandlers(deps),
    account: buildAccountHandlers(deps),
    slug,
    onboarding,
    pages: buildPagesHandlers(deps),
    media: buildMediaHandlers(deps),
    links: buildLinksHandlers(deps),
    safety: buildSafetyHandlers(deps),
    moderation: buildModerationHandlers(deps),
    qr: buildQrHandlers(deps),
    themes: buildThemesHandlers(deps),
  };
}
