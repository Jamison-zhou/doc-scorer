export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

export type LLMProvider = "moonshot" | "xiaomi";

export interface AppConfig {
  database: { url: string };
  moonshot?: { apiKey: string; baseUrl: string; defaultModel: string };
  xiaomi?: { apiKey: string; baseUrl: string; defaultModel: string };
  defaultProvider: LLMProvider;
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
  const llmKey = require_("LLM_KEY_ENCRYPTION_KEY");
  const seedAdminEmail = require_("SEED_ADMIN_EMAIL");
  const seedAdminPassword = require_("SEED_ADMIN_PASSWORD");
  const seedAdminName = require_("SEED_ADMIN_NAME");

  if (llmKey.length < 40) {
    throw new ConfigError(
      `LLM_KEY_ENCRYPTION_KEY must be ≥40 chars (32-byte base64). Got ${llmKey.length}.`
    );
  }

  // LLM 提供商：至少要有一个（moonshot 或 xiaomi）。两者协议都是 OpenAI-compatible。
  const moonshotKey = process.env.MOONSHOT_API_KEY?.trim();
  const xiaomiKey = process.env.XIAOMI_API_KEY?.trim();
  if (!moonshotKey && !xiaomiKey) {
    throw new ConfigError(
      "Missing LLM API key: set at least one of MOONSHOT_API_KEY or XIAOMI_API_KEY"
    );
  }

  const moonshot = moonshotKey
    ? {
        apiKey: moonshotKey,
        baseUrl: optional("MOONSHOT_BASE_URL", "https://api.moonshot.cn/v1"),
        defaultModel: optional("MOONSHOT_DEFAULT_MODEL", "moonshot-v1-32k"),
      }
    : undefined;

  const xiaomi = xiaomiKey
    ? {
        apiKey: xiaomiKey,
        baseUrl: optional("XIAOMI_BASE_URL", "https://api.xiaomimimo.com/v1"),
        defaultModel: optional("XIAOMI_DEFAULT_MODEL", "mimo-v2.5-pro"),
      }
    : undefined;

  // 默认提供商：优先 LLM_PROVIDER 环境变量；否则首选已配置的（xiaomi 优先，因为大上下文）
  const explicit = process.env.LLM_PROVIDER?.trim();
  let defaultProvider: LLMProvider;
  if (explicit === "moonshot" || explicit === "xiaomi") {
    if (explicit === "moonshot" && !moonshot) {
      throw new ConfigError("LLM_PROVIDER=moonshot but MOONSHOT_API_KEY not set");
    }
    if (explicit === "xiaomi" && !xiaomi) {
      throw new ConfigError("LLM_PROVIDER=xiaomi but XIAOMI_API_KEY not set");
    }
    defaultProvider = explicit;
  } else {
    defaultProvider = xiaomi ? "xiaomi" : "moonshot";
  }

  return {
    database: { url: databaseUrl },
    moonshot,
    xiaomi,
    defaultProvider,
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
