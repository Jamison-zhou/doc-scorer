import { describe, expect, it } from "vitest";
import {
  buildSettingsEnv,
  formatActiveLlmBaseUrl,
  formatActiveLlmParams,
  formatSettingsCount,
  isMutedEnvValue,
  maskDatabaseUrl,
} from "./settingsModel";

describe("settingsModel", () => {
  it("masks database URLs and preserves unset state", () => {
    expect(maskDatabaseUrl(undefined)).toBe("(unset)");
    expect(maskDatabaseUrl("postgres://user:secret@host:5432/db")).toBe("postgres://user:***@host:5432/db");
  });

  it("builds display environment values with defaults", () => {
    expect(buildSettingsEnv({ NODE_ENV: "test", DATABASE_URL: "postgres://u:p@h/db" }).NODE_ENV).toBe("test");
    expect(buildSettingsEnv({ NODE_ENV: "test", DATABASE_URL: "postgres://u:p@h/db" }).DATABASE_URL).toBe(
      "postgres://u:***@h/db",
    );
    expect(buildSettingsEnv({}).MAX_UPLOAD_BYTES).toBe("10485760 (10MB default)");
    expect(buildSettingsEnv({}).LLM_PROVIDER).toBe("(auto)");
  });

  it("marks default and unset environment values as muted", () => {
    expect(isMutedEnvValue("(unset)")).toBe(true);
    expect(isMutedEnvValue("100 (default)")).toBe(true);
    expect(isMutedEnvValue("production")).toBe(false);
  });

  it("formats counts and active LLM fields", () => {
    expect(formatSettingsCount(12345)).toBe("12,345");
    expect(formatActiveLlmBaseUrl(null)).toBe("(用服务商默认地址)");
    expect(formatActiveLlmBaseUrl("https://api.example.com")).toBe("https://api.example.com");
    expect(formatActiveLlmParams({ temperature: 0.2, timeout_ms: 30000 })).toBe("0.2 / 30000ms");
  });
});
