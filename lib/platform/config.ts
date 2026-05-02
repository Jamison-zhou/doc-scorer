export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

export interface AppConfig {
  database: { url: string };
  moonshot: { apiKey: string; baseUrl: string; defaultModel: string };
  llmEncryption: { key: string };
  seedAdmin: { email: string; password: string; name: string };
  nodeEnv: "development" | "production" | "test";
}

function require_(name: string): string {
  const v = process.env[name];
  if (!v || v.trim() === "") {
    throw new ConfigError(`Missing required env: ${name}`);
  }
  return v;
}

function optional(name: string, fallback: string): string {
  return process.env[name] ?? fallback;
}

export function loadConfig(): AppConfig {
  const databaseUrl = require_("DATABASE_URL");
  const moonShotApiKey = require_("MOONSHOT_API_KEY");
  const llmKey = require_("LLM_KEY_ENCRYPTION_KEY");
  const seedAdminEmail = require_("SEED_ADMIN_EMAIL");
  const seedAdminPassword = require_("SEED_ADMIN_PASSWORD");
  const seedAdminName = require_("SEED_ADMIN_NAME");

  if (llmKey.length < 40) {
    throw new ConfigError(
      `LLM_KEY_ENCRYPTION_KEY must be ≥40 chars (32-byte base64). Got ${llmKey.length}.`
    );
  }

  return {
    database: { url: databaseUrl },
    moonshot: {
      apiKey: moonShotApiKey,
      baseUrl: optional("MOONSHOT_BASE_URL", "https://api.moonshot.cn/v1"),
      defaultModel: optional("MOONSHOT_DEFAULT_MODEL", "moonshot-v1-32k"),
    },
    llmEncryption: { key: llmKey },
    seedAdmin: {
      email: seedAdminEmail,
      password: seedAdminPassword,
      name: seedAdminName,
    },
    nodeEnv: (process.env.NODE_ENV ?? "development") as AppConfig["nodeEnv"],
  };
}

// 模块级单例：首次访问自动加载并缓存。测试可通过重置 process.env + 再调 loadConfig() 绕过
let cached: AppConfig | null = null;
export function getConfig(): AppConfig {
  if (!cached) cached = loadConfig();
  return cached;
}
export function resetConfigCache_FORTESTONLY(): void {
  cached = null;
}
