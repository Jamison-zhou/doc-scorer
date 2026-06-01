export type DbHealthStatus = "ok" | "error";

export interface QueueSnapshot {
  size: number;
  active: number;
  pending: number;
}

export interface HealthEnv {
  [key: string]: string | undefined;
  XIAOMI_API_KEY?: string;
  MOONSHOT_API_KEY?: string;
}

export function isHealthOk(dbStatus: DbHealthStatus): boolean {
  return dbStatus === "ok";
}

export function getHealthStatus(dbStatus: DbHealthStatus): 200 | 503 {
  return isHealthOk(dbStatus) ? 200 : 503;
}

export function isLlmConfigured(env: HealthEnv): boolean {
  return Boolean(env.XIAOMI_API_KEY || env.MOONSHOT_API_KEY);
}

export function buildHealthBody(
  dbStatus: DbHealthStatus,
  queue: QueueSnapshot | null,
  env: HealthEnv,
) {
  return {
    ok: isHealthOk(dbStatus),
    db: dbStatus,
    queue,
    llmConfigured: isLlmConfigured(env),
  };
}
