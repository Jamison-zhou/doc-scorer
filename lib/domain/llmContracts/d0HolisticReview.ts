import { z } from "zod";
import { scoreToGrade } from "../scoring";
import type {
  HolisticReviewReport,
  ReviewItem,
  ReviewTheme,
} from "../detectors/d0_holisticReview";

export const D0_HOLISTIC_CONTRACT_VERSION = "d0_holistic.v1";

export const D0_HOLISTIC_JSON_SCHEMA = {
  type: "object",
  required: ["themes"],
  properties: {
    themes: {
      type: "array",
      items: {
        type: "object",
        required: ["title", "items"],
        properties: {
          title: { type: "string" },
          items: {
            type: "array",
            items: {
              type: "object",
              required: ["title"],
              properties: {
                title: { type: "string" },
                evidence: { type: "string" },
                consequence: { type: "string" },
                ask: { type: "string" },
                severity: { type: "string" },
                anchor_issue_ids: {
                  type: "array",
                  items: { type: "string" },
                },
              },
            },
          },
        },
      },
    },
    closing: { type: "string" },
    completeness_gaps: {
      type: "array",
      items: { type: "string" },
    },
    adjustment: { type: "number" },
    adjustment_reason: { type: "string" },
    requirement_count: { type: "number" },
  },
} as const;

const RawD0HolisticSchema = z.object({
  themes: z.array(z.unknown()),
  closing: z.unknown().optional(),
  completeness_gaps: z.unknown().optional(),
  adjustment: z.unknown().optional(),
  adjustment_reason: z.unknown().optional(),
  requirement_count: z.unknown().optional(),
  score: z.unknown().optional(),
  grade: z.unknown().optional(),
  model: z.unknown().optional(),
}).passthrough();

const ALLOWED_GAPS = ["项目背景", "干系人", "需求清单"] as const;

export function parseD0HolisticReviewResult(json: unknown): HolisticReviewReport {
  if (!json || typeof json !== "object") {
    throw new Error("D0_HOLISTIC_INVALID_JSON: LLM 返回非法 JSON 或缺少 themes");
  }

  const parsed = RawD0HolisticSchema.safeParse(json);
  if (!parsed.success) {
    throw new Error("D0_HOLISTIC_INVALID_JSON: LLM 返回非法 JSON 或缺少 themes");
  }

  const report = {
    ...(parsed.data as Record<string, unknown>),
    themes: normalizeThemes(parsed.data.themes),
  } as HolisticReviewReport;

  if (typeof report.score === "number" && !report.grade) {
    report.grade = scoreToGrade(report.score);
  }

  if (!Array.isArray(report.completeness_gaps)) {
    report.completeness_gaps = undefined;
  } else {
    report.completeness_gaps = report.completeness_gaps.filter(
      (g): g is (typeof ALLOWED_GAPS)[number] =>
        ALLOWED_GAPS.includes(g as (typeof ALLOWED_GAPS)[number]),
    );
  }

  if (typeof report.adjustment !== "number") {
    report.adjustment = undefined;
  } else if (report.adjustment > 5 || report.adjustment < -5) {
    console.warn(`[d0_holistic] adjustment ${report.adjustment} 超出 ±5, clamp`);
    report.adjustment = Math.min(5, Math.max(-5, report.adjustment));
  }

  if (typeof report.adjustment_reason !== "string") {
    report.adjustment_reason = undefined;
  }

  return report;
}

function normalizeThemes(themes: unknown[]): ReviewTheme[] {
  return themes
    .filter(isRecord)
    .filter((theme) => typeof theme.title === "string" && Array.isArray(theme.items))
    .map((theme) => ({
      ...theme,
      title: theme.title as string,
      items: (theme.items as unknown[])
        .filter(isRecord)
        .filter((item) => typeof item.title === "string")
        .map((item) => ({ ...item, title: item.title as string }) as ReviewItem),
    }))
    .filter((theme) => theme.items.length > 0);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object";
}
