/**
 * Readiness is a function, not a route (D154). The provisioning script and the
 * database suite call it against real ports; `/health` stays a zero-query
 * liveness probe. It reports both results and never throws.
 */
export interface ReadinessDbPort {
  /** The API passes `@saas/db`'s `pingDb`, never a raw statement (D139). */
  ping(): Promise<unknown>;
}

export interface ReadinessRedisPort {
  ping(): Promise<unknown>;
}

export interface ReadinessPorts {
  db: ReadinessDbPort;
  redis: ReadinessRedisPort;
}

export interface ReadinessResult {
  db: boolean;
  redis: boolean;
}

async function probe(call: () => Promise<unknown>): Promise<boolean> {
  try {
    await call();
    return true;
  } catch {
    return false;
  }
}

export async function checkReadiness(
  ports: ReadinessPorts,
): Promise<ReadinessResult> {
  const [db, redis] = await Promise.all([
    probe(() => ports.db.ping()),
    probe(() => ports.redis.ping()),
  ]);
  return { db, redis };
}
