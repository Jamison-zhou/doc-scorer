import { describe, it, expect } from "vitest";
import {
  EXTRACTOR_CONTRACT_VERSION,
  EXTRACTOR_JSON_SCHEMA,
  parseExtractorResult,
} from "./extractor";

describe("extractor LLM contract", () => {
  it("exports a stable version and JSON schema", () => {
    expect(EXTRACTOR_CONTRACT_VERSION).toBe("extractor.v1");
    expect(EXTRACTOR_JSON_SCHEMA.type).toBe("object");
    expect(EXTRACTOR_JSON_SCHEMA.required).toContain("requirements");
  });

  it("normalizes loose but valid extractor JSON", () => {
    const result = parseExtractorResult({
      project_name: 123,
      delivery_date: "2026-12-31",
      client_contact: { name: "Alice", contact_info: 456 },
      requirements: [
        {
          name: "Login",
          platforms: ["web", "invalid", "mobile"],
          description: "Admin login",
          reason: "Access control",
        },
        {
          seq: 7,
          name: "Device sync",
          platforms: ["device"],
          description: "Sync devices",
          reason: "Offline operation",
        },
      ],
    });

    expect(result).toEqual({
      project_name: "123",
      delivery_date: "2026-12-31",
      client_contact: { name: "Alice", contact_info: "456" },
      requirements: [
        {
          seq: 1,
          name: "Login",
          platforms: ["web", "mobile"],
          description: "Admin login",
          reason: "Access control",
        },
        {
          seq: 7,
          name: "Device sync",
          platforms: ["device"],
          description: "Sync devices",
          reason: "Offline operation",
        },
      ],
    });
  });

  it("rejects non-object JSON", () => {
    expect(() => parseExtractorResult(null)).toThrow(/did not return JSON/i);
    expect(() => parseExtractorResult("not-json")).toThrow(/did not return JSON/i);
  });

  it("rejects missing or empty requirements", () => {
    expect(() => parseExtractorResult({ project_name: "x" })).toThrow(/no requirements/i);
    expect(() => parseExtractorResult({ project_name: "x", requirements: [] })).toThrow(/no requirements/i);
  });

  it("rejects malformed requirement entries", () => {
    expect(() =>
      parseExtractorResult({
        project_name: "x",
        requirements: ["not-an-object"],
      }),
    ).toThrow(/validation failed/i);
  });
});
