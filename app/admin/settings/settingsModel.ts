import type { SettingsActiveLlm, SettingsEnv } from "./settingsTypes";

type EnvSource = Record<string, string | undefined>;

export function maskDatabaseUrl(value: string | undefined): string {
  return value?.replace(/:[^:@]+@/, ":***@") ?? "(unset)";
}

export function buildSettingsEnv(env: EnvSource): SettingsEnv {
  return {
    NODE_ENV: env.NODE_ENV ?? "(unset)",
    MAX_UPLOAD_BYTES: env.MAX_UPLOAD_BYTES ?? "10485760 (10MB default)",
    DEFAULT_DAILY_QUOTA: env.DEFAULT_DAILY_QUOTA ?? "100 (default)",
    RATE_LIMIT_LLM_PER_MIN: env.RATE_LIMIT_LLM_PER_MIN ?? "60 (default)",
    LLM_PROVIDER: env.LLM_PROVIDER ?? "(auto)",
    XIAOMI_DEFAULT_MODEL: env.XIAOMI_DEFAULT_MODEL ?? "(unset)",
    DATABASE_URL: maskDatabaseUrl(env.DATABASE_URL),
    UPLOAD_DIR: env.UPLOAD_DIR ?? "./uploads (default)",
  };
}

export function isMutedEnvValue(value: string): boolean {
  return value.includes("unset") || value.includes("default");
}

export function formatSettingsCount(count: number): string {
  return count.toLocaleString();
}

export function formatActiveLlmBaseUrl(baseUrl: string | null): string {
  return baseUrl ?? "(用服务商默认地址)";
}

export function formatActiveLlmParams(config: Pick<SettingsActiveLlm, "temperature" | "timeout_ms">): string {
  return `${config.temperature} / ${config.timeout_ms}ms`;
}
