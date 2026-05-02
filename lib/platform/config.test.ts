import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { loadConfig, ConfigError } from "./config";

describe("platform/config", () => {
  const ORIGINAL_ENV = process.env;

  beforeEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  afterEach(() => {
    process.env = ORIGINAL_ENV;
  });

  it("成功加载完整配置", () => {
    process.env.DATABASE_URL = "postgresql://u:p@localhost:5432/db";
    process.env.MOONSHOT_API_KEY = "sk-xxx";
    process.env.LLM_KEY_ENCRYPTION_KEY = "a".repeat(44); // 32 bytes base64 ≈ 44 字符
    process.env.SEED_ADMIN_EMAIL = "a@b.com";
    process.env.SEED_ADMIN_PASSWORD = "ChangeMe";
    process.env.SEED_ADMIN_NAME = "Admin";

    const cfg = loadConfig();
    expect(cfg.database.url).toMatch(/^postgresql:/);
    expect(cfg.moonshot).toBeDefined();
    expect(cfg.moonshot!.apiKey).toBe("sk-xxx");
    expect(cfg.llmEncryption.key).toHaveLength(44);
    expect(cfg.seedAdmin.email).toBe("a@b.com");
  });

  it("缺少 DATABASE_URL 时抛 ConfigError", () => {
    delete process.env.DATABASE_URL;
    process.env.MOONSHOT_API_KEY = "sk-xxx";
    expect(() => loadConfig()).toThrow(ConfigError);
    expect(() => loadConfig()).toThrow(/DATABASE_URL/);
  });

  it("LLM_KEY_ENCRYPTION_KEY 长度不足时抛 ConfigError", () => {
    process.env.DATABASE_URL = "postgresql://u:p@localhost:5432/db";
    process.env.MOONSHOT_API_KEY = "sk-xxx";
    process.env.LLM_KEY_ENCRYPTION_KEY = "tooshort";
    process.env.SEED_ADMIN_EMAIL = "a@b.com";
    process.env.SEED_ADMIN_PASSWORD = "ChangeMe";
    process.env.SEED_ADMIN_NAME = "Admin";
    expect(() => loadConfig()).toThrow(/LLM_KEY_ENCRYPTION_KEY/);
  });
});
