/**
 * Readiness is a function, not a route (D154). The provisioning script and the
 * database suite call it against real ports; `/health` stays a zero-query
 * liveness probe. It reports both results and never throws.
 */
export interface ReadinessDbPort {
  execute(query: string): Promise<unknown>;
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
    probe(() => ports.db.execute("select 1")),
    probe(() => ports.redis.ping()),
  ]);
  return { db, redis };
}
