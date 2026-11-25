import type { PoolConfig } from "./pool";

const LOCAL_HOSTS = ["localhost", "127.0.0.1"];
const PRODUCTION = "production";

/** `db:seed` is a development command: it must never reach a real database. */
export class SeedTargetError extends Error {
  readonly code = "SEED_TARGET_REFUSED";

  constructor(reason: string) {
    super(`db:seed refused: ${reason}`);
    this.name = "SeedTargetError";
  }
}

/**
 * Refuses before any query when the target is production or not a local host.
 * Kept pure so the refusal is proven in the offline unit project.
 */
export function assertLocalSeedTarget(
  config: PoolConfig,
  nodeEnv: string,
): void {
  if (nodeEnv === PRODUCTION) {
    throw new SeedTargetError("NODE_ENV is production");
  }
  const host = new URL(config.connectionString).hostname;
  if (!LOCAL_HOSTS.includes(host)) {
    throw new SeedTargetError("the URL host is not local");
  }
}
