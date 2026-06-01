export interface SettingsEnv {
  NODE_ENV: string;
  MAX_UPLOAD_BYTES: string;
  DEFAULT_DAILY_QUOTA: string;
  RATE_LIMIT_LLM_PER_MIN: string;
  LLM_PROVIDER: string;
  XIAOMI_DEFAULT_MODEL: string;
  DATABASE_URL: string;
  UPLOAD_DIR: string;
}

export interface SettingsActiveLlm {
  id: string;
  name: string;
  provider: string;
  model: string;
  base_url: string | null;
  temperature: number;
  timeout_ms: number;
}

export interface SettingsInfo {
  activeLlm: SettingsActiveLlm | null;
  userCount: number;
  caseCount: number;
  runCount: number;
  llmCfgCount: number;
  env: SettingsEnv;
}
