import type { ChangeMagnitude } from "@/lib/domain/changeDetector";

export type PreflightRecommendation = "verification" | "baseline";

export type PreflightOk = {
  ok: true;
  changeMagnitude: ChangeMagnitude;
  recommended: PreflightRecommendation;
};

export type PreflightError = {
  ok: false;
  error: string;
  message?: string;
};

export interface PreflightBlocker {
  status: 400;
  body: PreflightError;
}

export interface PreviousRunRef {
  user_id: string;
  status: string;
}

export function buildPreflightError(error: string, message?: string): PreflightError {
  return message ? { ok: false, error, message } : { ok: false, error };
}

export function buildPreflightSuccess(
  changeMagnitude: ChangeMagnitude,
  recommended: PreflightRecommendation,
): PreflightOk {
  return { ok: true, changeMagnitude, recommended };
}

export function getPreflightFormBlocker(file: FormDataEntryValue | null, prevRunId: FormDataEntryValue | null): PreflightBlocker | null {
  if (!(file instanceof File)) {
    return { status: 400, body: buildPreflightError("MISSING_FILE") };
  }

  if (typeof prevRunId !== "string" || prevRunId.length === 0) {
    return { status: 400, body: buildPreflightError("MISSING_PREV_RUN_ID") };
  }

  return null;
}

export function getPreviousRunBlocker(prevRun: PreviousRunRef | null, userId: string): PreflightBlocker | null {
  if (!prevRun || prevRun.user_id !== userId || prevRun.status !== "completed") {
    return { status: 400, body: buildPreflightError("PREV_RUN_NOT_FOUND_OR_NOT_COMPLETED") };
  }

  return null;
}

export function buildNoComparableTextPreflightResponse(): PreflightOk {
  return buildPreflightSuccess(
    {
      sizeDelta: 0,
      sectionDelta: 0,
      isLarge: true,
      reason: "上版无可比对文本（原文档可能解析失败或检测未完成）",
    },
    "baseline",
  );
}

export function getPreflightRecommendation(changeMagnitude: ChangeMagnitude): PreflightRecommendation {
  return changeMagnitude.isLarge ? "baseline" : "verification";
}
