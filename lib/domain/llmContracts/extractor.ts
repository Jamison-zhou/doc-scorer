import { z } from "zod";
import type { ExtractedDoc, Platform, Requirement } from "../types";

export const EXTRACTOR_CONTRACT_VERSION = "extractor.v1";

export const EXTRACTOR_JSON_SCHEMA = {
  type: "object",
  required: ["requirements"],
  properties: {
    project_name: { type: "string" },
    delivery_date: { type: "string" },
    client_contact: {
      type: "object",
      properties: {
        name: { type: "string" },
        contact_info: { type: "string" },
      },
    },
    requirements: {
      type: "array",
      items: {
        type: "object",
        required: ["name", "description", "reason"],
        properties: {
          seq: { type: "number" },
          name: { type: "string" },
          platforms: {
            type: "array",
            items: { type: "string" },
          },
          description: { type: "string" },
          reason: { type: "string" },
        },
      },
    },
  },
} as const;

const RawRequirementSchema = z.record(z.unknown());
const RawExtractorJsonSchema = z.object({
  project_name: z.unknown().optional(),
  delivery_date: z.unknown().optional(),
  client_contact: z.unknown().optional(),
  requirements: z.array(RawRequirementSchema),
}).passthrough();

const VALID_PLATFORMS = new Set<Platform>([
  "web",
  "mobile",
  "admin-app",
  "device",
  "web-ordering",
]);

export function parseExtractorResult(json: unknown): ExtractedDoc {
  if (!json || typeof json !== "object") {
    throw new Error("Extractor: LLM did not return JSON");
  }

  const raw = json as Record<string, unknown>;
  if (!Array.isArray(raw.requirements) || raw.requirements.length === 0) {
    throw new Error(
      `Extractor: no requirements found (got ${(raw.requirements as unknown[])?.length ?? "undefined"})`,
    );
  }

  const parsed = RawExtractorJsonSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(
      `Extractor contract ${EXTRACTOR_CONTRACT_VERSION} validation failed: ${formatZodIssues(parsed.error)}`,
    );
  }

  return {
    project_name: String(parsed.data.project_name ?? "未识别项目"),
    delivery_date: parsed.data.delivery_date ? String(parsed.data.delivery_date) : undefined,
    client_contact: toClientContact(parsed.data.client_contact),
    requirements: parsed.data.requirements.map(normalizeRequirement),
  };
}

function normalizeRequirement(r: Record<string, unknown>, idx: number): Requirement {
  return {
    seq: typeof r.seq === "number" ? r.seq : idx + 1,
    name: String(r.name ?? ""),
    platforms: Array.isArray(r.platforms)
      ? r.platforms.filter((p): p is Platform => typeof p === "string" && VALID_PLATFORMS.has(p as Platform))
      : [],
    description: String(r.description ?? ""),
    reason: String(r.reason ?? ""),
  };
}

function toClientContact(value: unknown): ExtractedDoc["client_contact"] {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Record<string, unknown>;
  return {
    name: String(raw.name ?? ""),
    contact_info: String(raw.contact_info ?? ""),
  };
}

function formatZodIssues(error: z.ZodError): string {
  return error.issues
    .map((issue) => {
      const path = issue.path.length > 0 ? issue.path.join(".") : "<root>";
      return `${path}: ${issue.message}`;
    })
    .join("; ");
}
