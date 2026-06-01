import { randomBytes } from "crypto";
import { describe, it, expect } from "vitest";
import { decryptApiKey, encryptApiKey } from "./apiKeyCrypto";

function makeKey(): string {
  return randomBytes(32).toString("base64");
}

describe("LLM API key crypto", () => {
  it("round-trips an API key", () => {
    const key = makeKey();
    const encrypted = encryptApiKey("sk-secret-12345", key);

    expect(decryptApiKey(encrypted, key)).toBe("sk-secret-12345");
  });

  it("uses a different IV for repeated encryption", () => {
    const key = makeKey();

    expect(encryptApiKey("sk-repeat", key)).not.toBe(encryptApiKey("sk-repeat", key));
  });

  it("fails when decrypting with a different key", () => {
    const encrypted = encryptApiKey("sk-secret", makeKey());

    expect(() => decryptApiKey(encrypted, makeKey())).toThrow();
  });

  it("rejects invalid encryption keys", () => {
    expect(() => encryptApiKey("sk-secret", "tooshort")).toThrow(/LLM_KEY_ENCRYPTION_KEY/);
    expect(() => decryptApiKey("ciphertext", "tooshort")).toThrow(/LLM_KEY_ENCRYPTION_KEY/);
  });
});
