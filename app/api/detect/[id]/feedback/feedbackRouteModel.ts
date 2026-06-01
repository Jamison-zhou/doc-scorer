import { z } from "zod";

export const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

const FeedbackBody = z.object({
  issue_id: z.string().min(1, "issue_id 不能为空"),
  is_false_positive: z.boolean(),
  note: z.string().max(500, "note 最长 500 字").optional(),
});

export type FeedbackBodyData = z.infer<typeof FeedbackBody>;

export interface FeedbackRunRef {
  user_id: string;
  status: string;
}

export interface FeedbackRunBlocker {
  status: 403 | 409;
  body: {
    error: "FORBIDDEN" | "REPORT_NOT_READY";
    message: string;
    status?: string;
  };
}

export function parseFeedbackBody(raw: unknown):
  | { success: true; data: FeedbackBodyData }
  | {
      success: false;
      body: {
        error: "INVALID_BODY";
        message: string;
        details: ReturnType<z.ZodError<FeedbackBodyData>["flatten"]>;
      };
    } {
  const parsed = FeedbackBody.safeParse(raw);
  if (parsed.success) {
    return { success: true, data: parsed.data };
  }

  return {
    success: false,
    body: {
      error: "INVALID_BODY",
      message: "请求体校验失败",
      details: parsed.error.flatten(),
    },
  };
}

export function issueExistsInReport(report: unknown, issueId: string): boolean {
  if (!report || typeof report !== "object") return false;
  const r = report as {
    global_warnings?: Array<{ id?: unknown }>;
    requirement_groups?: Array<{ issues?: Array<{ id?: unknown }> }>;
  };

  if (Array.isArray(r.global_warnings)) {
    for (const issue of r.global_warnings) {
      if (issue && typeof issue === "object" && issue.id === issueId) return true;
    }
  }

  if (Array.isArray(r.requirement_groups)) {
    for (const group of r.requirement_groups) {
      if (group && Array.isArray(group.issues)) {
        for (const issue of group.issues) {
          if (issue && typeof issue === "object" && issue.id === issueId) return true;
        }
      }
    }
  }

  return false;
}

export function getFeedbackRunBlocker({
  run,
  userId,
  role,
}: {
  run: FeedbackRunRef;
  userId: string;
  role?: string | null;
}): FeedbackRunBlocker | null {
  const isOwner = run.user_id === userId;
  const isAdmin = role === "admin";
  if (!isOwner && !isAdmin) {
    return {
      status: 403,
      body: { error: "FORBIDDEN", message: "无权访问该记录" },
    };
  }

  if (run.status !== "completed") {
    return {
      status: 409,
      body: {
        error: "REPORT_NOT_READY",
        message: "报告尚未生成完成,无法标记反馈",
        status: run.status,
      },
    };
  }

  return null;
}

export function buildIssueFeedbackUpsertArgs({
  runId,
  issueId,
  userId,
  isFalsePositive,
  note,
}: {
  runId: string;
  issueId: string;
  userId: string;
  isFalsePositive: boolean;
  note?: string;
}) {
  return {
    where: {
      run_id_issue_id_user_id: {
        run_id: runId,
        issue_id: issueId,
        user_id: userId,
      },
    },
    update: {
      is_false_positive: isFalsePositive,
      note: note ?? null,
    },
    create: {
      run_id: runId,
      issue_id: issueId,
      user_id: userId,
      is_false_positive: isFalsePositive,
      note: note ?? null,
    },
  };
}

export function buildFeedbackSuccessBody(feedback: {
  id: string;
  is_false_positive: boolean;
  created_at: Date;
}) {
  return {
    feedbackId: feedback.id,
    isFalsePositive: feedback.is_false_positive,
    createdAt: feedback.created_at.toISOString(),
  };
}
