/**
 * app/api/detect/preflight/route.ts — POST /api/detect/preflight
 * =============================================================
 *
 * 上传前大变更检测预检。纯只读（不写 DB、不入队、不计配额）。
 *
 * 请求: multipart/form-data
 *   - file:        新版 .docx 文件
 *   - prev_run_id: 上一版 DetectionRun 的 id
 *
 * 响应:
 *   200 { ok: true, changeMagnitude: ChangeMagnitude, recommended: "verification" | "baseline" }
 *   400 / 401 { ok: false, error: "..." }
 *
 * 主流程:
 *   1. session 鉴权
 *   2. 校验 prev_run_id（owner + completed）
 *   3. 拉 prev run 的 extracted_text
 *   4. parseDocument 解析新 file 的纯文本
 *   5. detectChangeMagnitude
 *   6. 返回 changeMagnitude + recommended
 */

import { NextResponse } from "next/server";
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { parseDocument } from "@/lib/platform/docParser";
import { detectChangeMagnitude } from "@/lib/domain/changeDetector";
import type { ChangeMagnitude } from "@/lib/domain/changeDetector";

type PreflightOk = {
  ok: true;
  changeMagnitude: ChangeMagnitude;
  recommended: "verification" | "baseline";
};

type PreflightError = {
  ok: false;
  error: string;
  message?: string;
};

export async function POST(req: Request): Promise<Response> {
  // 1. 鉴权
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json<PreflightError>(
      { ok: false, error: "UNAUTHORIZED" },
      { status: 401 },
    );
  }
  const userId = session.user.id;

  // 2. 解析 multipart
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json<PreflightError>(
      { ok: false, error: "INVALID_MULTIPART" },
      { status: 400 },
    );
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json<PreflightError>(
      { ok: false, error: "MISSING_FILE" },
      { status: 400 },
    );
  }

  const rawPrevId = form.get("prev_run_id");
  if (typeof rawPrevId !== "string" || rawPrevId.length === 0) {
    return NextResponse.json<PreflightError>(
      { ok: false, error: "MISSING_PREV_RUN_ID" },
      { status: 400 },
    );
  }

  // 3. 校验 prev run（owner + completed）
  const prevRun = await db.detectionRun.findUnique({
    where: { id: rawPrevId },
    select: {
      id: true,
      user_id: true,
      status: true,
      extracted_text: true,
    },
  });

  if (!prevRun || prevRun.user_id !== userId || prevRun.status !== "completed") {
    return NextResponse.json<PreflightError>(
      { ok: false, error: "PREV_RUN_NOT_FOUND_OR_NOT_COMPLETED" },
      { status: 400 },
    );
  }

  // 4. 解析新文件文本
  let newText: string;
  try {
    const buf = Buffer.from(await file.arrayBuffer());
    const parsed = await parseDocument(buf, file.name);
    newText = parsed.text;
  } catch (e) {
    console.error('[preflight] parseDocument failed:', e);
    return NextResponse.json<PreflightError>(
      { ok: false, error: "PARSE_FAILED", message: "文件解析失败,请确认是有效的 .docx 文件" },
      { status: 400 },
    );
  }

  // 5. 比对变更幅度
  const oldText = prevRun.extracted_text ?? "";

  // 🟡 #6 空文本兜底:
  //   旧版 extracted_text 可能为 null (历史数据 / D0 失败) 或极短 (解析失败).
  //   detectChangeMagnitude 用 Math.max(oldLen, 1) 防 0 除, 但 oldLen=0/极小时 sizeDelta = newLen
  //   几乎必然 > 0.30 → isLarge=true → 强推 baseline. 用户体验是"明明没改多少却被劝重审".
  //   显式判定 < 50 字符 = 无可比对, 直接 recommended baseline + reason 说清楚.
  if (oldText.trim().length < 50) {
    return NextResponse.json<PreflightOk>({
      ok: true,
      changeMagnitude: {
        sizeDelta: 0,
        sectionDelta: 0,
        isLarge: true,
        reason: "上版无可比对文本（原文档可能解析失败或检测未完成）",
      },
      recommended: "baseline",
    });
  }

  const changeMagnitude = detectChangeMagnitude(oldText, newText);

  // 6. 推荐模式
  const recommended: "verification" | "baseline" = changeMagnitude.isLarge
    ? "baseline"
    : "verification";

  return NextResponse.json<PreflightOk>({
    ok: true,
    changeMagnitude,
    recommended,
  });
}
