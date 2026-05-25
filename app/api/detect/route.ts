/**
 * app/api/detect/route.ts — POST /api/detect (P3 Task 12, plan §Task 14)
 * ======================================================================
 *
 * 角色定位
 * --------
 * P3 第一个业务 API:用户登录后上传 docx,API 验证 + 存盘 + 创建 DetectionRun + 入队。
 * 取代 P2 同步跑 pipeline 的旧实现。
 *
 * 主流程
 * ------
 *   1. session 校验(middleware 已拦,handler 兜底 401)
 *   2. 用户日配额检查(checkUserDailyQuota,超限 429 + QuotaCheckResult)
 *   3. multipart 解析(Web FormData API)+ 业务校验
 *      - mime / 扩展名:docx whitelist(spec §1.1 当前阶段 docx-only)
 *      - size ≤ MAX_UPLOAD_BYTES(env,默认 10 MB)
 *   4. 生成 fileId(crypto.randomUUID 去 dash)→ storage.save(用户隔离子目录)
 *   5. 顺序写 DB:UploadedFile.create → DetectionRun.create(status="queued")
 *      - 不用 prisma transaction:storage 不在 DB 事务里,单独的 transaction 反而
 *        制造"DB 提交了但 storage 失败"的反向问题。改为"先 storage 后 DB,先 file 后
 *        run",任一失败已写的部分由后台 GC(P5)清理。
 *   6. queue.enqueue:走 ensureQueue() 单例(instrumentation.ts 启动时已 bootstrap)
 *   7. 返回 201 Created + { runId, status, uploadedAt }
 *
 * 错误响应 schema
 * ---------------
 * 统一 `{ error: "<CODE>", message?: "<human>", ...extra }`,Task 13/14/15 follow:
 *   400 INVALID_FILE_TYPE / MISSING_FILE
 *   401 UNAUTHORIZED
 *   413 FILE_TOO_LARGE + maxBytes
 *   429 QUOTA_EXCEEDED + used / limit / resetAt
 *   500 INTERNAL_ERROR
 *
 * 设计要点
 * --------
 * - **不**做 prisma.$transaction:storage IO 与 DB IO 跨越事务边界。改为顺序最小回滚——
 *   storage 失败前 DB 一行不写;UploadedFile 写入后 DetectionRun 失败,留下"无 run
 *   的 file"是合法状态(用户 retry 可复用)。
 * - 入队前如果 DB 写成功但 enqueue 失败:状态仍是 queued,instrumentation bootstrap
 *   下次进程启动会扫到并补入队(spec §1.3 重启恢复)。所以 enqueue 失败也不回滚 DB,
 *   返 500 INTERNAL_ERROR 让客户端 retry 即可。
 * - 中文文件名:不做 ASCII 化,storage.save 内部按 ext 白名单提取扩展名;原始 filename
 *   存 DB 给前端展示,不影响存储路径(路径只用 fileId.ext)。
 *
 * 测试
 * ----
 * 见 tests/integration/p3_detect_post.test.ts:vi.mock 全套 platform 依赖,
 * 直接 import POST handler 调,Web Fetch API Request/Response 构造请求。
 */

import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { auth } from "@/lib/platform/auth";
import { db } from "@/lib/platform/db";
import { getStorage, FileTooLargeError } from "@/lib/platform/storage";
import { ensureQueue } from "@/lib/platform/queueBootstrap";
import { checkUserDailyQuota, assertDailyQuotaInTx } from "@/lib/platform/rateLimit";
import { isDocxPkZip } from "@/lib/platform/docxValidation";
import { notifyAdmin } from "@/lib/platform/notifier";

/** docx-only 白名单(spec §1.1)。后续若放开 pdf/txt 在此增。 */
const DOCX_MIME =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

function readMaxUploadBytes(): number {
  const raw = process.env.MAX_UPLOAD_BYTES;
  if (!raw) return 10 * 1024 * 1024;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 10 * 1024 * 1024;
}

/** 生成 storage 安全的 fileId:32 位 hex(满足 SAFE_ID = /^[A-Za-z0-9_-]+$/)。 */
function makeFileId(): string {
  return randomUUID().replace(/-/g, "");
}

export async function POST(req: Request): Promise<Response> {
  // 1. session 兜底校验(middleware 已拦,但直接 import handler 单测 / 误配置 matcher
  //    场景下仍要保护)
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(
      { error: "UNAUTHORIZED", message: "未登录" },
      { status: 401 },
    );
  }
  const userId = session.user.id;

  // 2. 用户日配额
  const quota = await checkUserDailyQuota(userId);
  if (!quota.allowed) {
    return NextResponse.json(
      {
        error: "QUOTA_EXCEEDED",
        message: "今日检测次数已达上限",
        used: quota.used,
        limit: quota.limit,
        resetAt: quota.resetAt.toISOString(),
      },
      { status: 429 },
    );
  }

  // 3. multipart 解析
  let form: FormData;
  try {
    form = await req.formData();
  } catch (e) {
    console.error("[/api/detect] formData parse failed:", e);
    return NextResponse.json(
      {
        error: "INVALID_MULTIPART",
        message: "请求体不是合法的 multipart/form-data",
      },
      { status: 400 },
    );
  }
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "MISSING_FILE", message: "缺少 file 字段或字段不是文件" },
      { status: 400 },
    );
  }

  // 可选: force_full_review — 来自前端"重新评审"按钮（大变更 Modal 选择后传入）
  // 写入 run.force_full_review=true，worker 读到后走 baseline 全文评审而非 verification
  const rawForceFullReview = form.get("force_full_review");
  const forceFullReview = rawForceFullReview === "true";

  // 可选: 显式传入的 prev_run_id (来自报告页"提交新版本"链路, 不再依赖 filename 匹配)
  // 校验:
  //   - 必须是当前用户自己的 run (跨用户拒绝)
  //   - 必须 status=completed (未完成的 run 没意义做对比基准)
  //   - 不存在/不属于当前用户 → 静默丢弃 (不阻断主流程, fallback 到 worker 内 filename 匹配)
  let explicitPrevRunId: string | null = null;
  const rawPrev = form.get("prev_run_id");
  if (typeof rawPrev === "string" && rawPrev.length > 0) {
    const prev = await db.detectionRun.findUnique({
      where: { id: rawPrev },
      select: { id: true, user_id: true, status: true },
    });
    if (prev && prev.user_id === userId && prev.status === "completed") {
      explicitPrevRunId = prev.id;
    }
  }

  // 4. 类型校验:mime 优先,fallback 看扩展名(浏览器有时候 mime 留空)
  const isDocxByMime = file.type === DOCX_MIME;
  const isDocxByName = /\.docx$/i.test(file.name);
  if (!isDocxByMime && !isDocxByName) {
    return NextResponse.json(
      {
        error: "INVALID_FILE_TYPE",
        message: "仅支持 .docx 文件",
        receivedType: file.type || "(empty)",
        receivedName: file.name,
      },
      { status: 400 },
    );
  }

  // 5. 大小校验(先按 file.size 提前判,storage.save 内部还会再保一道险)
  const maxBytes = readMaxUploadBytes();
  if (file.size > maxBytes) {
    return NextResponse.json(
      {
        error: "FILE_TOO_LARGE",
        message: "文件超过大小限制",
        size: file.size,
        maxBytes,
      },
      { status: 413 },
    );
  }

  // 6. 读 buffer + magic bytes 校验 + 写 storage
  const buf = Buffer.from(await file.arrayBuffer());

  // 防御深度:校验 PK zip 魔术头(docx 是 zip 容器),防客户端伪造 mime
  if (!isDocxPkZip(buf)) {
    return NextResponse.json(
      {
        error: "INVALID_FILE",
        message: "文件格式不是 docx (PK 头校验失败)",
      },
      { status: 400 },
    );
  }

  const fileId = makeFileId();
  const storage = getStorage();
  let storagePath: string;
  try {
    storagePath = await storage.save(userId, fileId, file.name, buf);
  } catch (e) {
    if (e instanceof FileTooLargeError) {
      return NextResponse.json(
        {
          error: "FILE_TOO_LARGE",
          message: "文件超过大小限制",
          size: e.size,
          maxBytes: e.maxBytes,
        },
        { status: 413 },
      );
    }
    await notifyAdmin("error", "storage.save failed in /api/detect", {
      userId,
      fileId,
      filename: file.name,
      error: e instanceof Error ? e.message : String(e),
    });
    return NextResponse.json(
      {
        error: "INTERNAL_ERROR",
        message: "文件存储失败,请重试",
      },
      { status: 500 },
    );
  }

  // 7. 配额 + DB 写入同一 advisory lock 事务 (防 TOCTOU)
  let uploaded;
  let run;
  try {
    const created = await db.$transaction(async (tx) => {
      const quotaBlock = await assertDailyQuotaInTx(tx, userId);
      if (quotaBlock) {
        return { quotaBlock };
      }
      const fileRow = await tx.uploadedFile.create({
        data: {
          id: fileId,
          user_id: userId,
          filename: file.name,
          size: file.size,
          mime_type: file.type || DOCX_MIME,
          storage_path: storagePath,
        },
      });
      const runRow = await tx.detectionRun.create({
        data: {
          user_id: userId,
          file_id: fileRow.id,
          status: "queued",
          ...(explicitPrevRunId ? { prev_run_id: explicitPrevRunId } : {}),
          ...(forceFullReview ? { force_full_review: true } : {}),
        },
      });
      return { fileRow, runRow };
    });

    if ("quotaBlock" in created && created.quotaBlock) {
      try {
        await storage.delete(storagePath);
      } catch {
        // 配额拒绝后尽力删已写 storage
      }
      const q = created.quotaBlock;
      return NextResponse.json(
        {
          error: "QUOTA_EXCEEDED",
          message: "今日检测次数已达上限",
          used: q.used,
          limit: q.limit,
          resetAt: q.resetAt.toISOString(),
        },
        { status: 429 },
      );
    }

    uploaded = created.fileRow!;
    run = created.runRow!;
  } catch (e) {
    await notifyAdmin("error", "db create failed in /api/detect", {
      userId,
      fileId,
      error: e instanceof Error ? e.message : String(e),
    });
    return NextResponse.json(
      {
        error: "INTERNAL_ERROR",
        message: "记录创建失败,请重试",
      },
      { status: 500 },
    );
  }

  // 8. 入队(失败不回滚 DB:status="queued" 已落库,bootstrap 重启会扫回来)
  try {
    const queue = ensureQueue();
    await queue.enqueue({
      runId: run.id,
      userId,
      fileId: uploaded.id,
    });
  } catch (e) {
    await notifyAdmin("error", "queue.enqueue failed in /api/detect", {
      runId: run.id,
      userId,
      error: e instanceof Error ? e.message : String(e),
    });
    return NextResponse.json(
      {
        error: "INTERNAL_ERROR",
        message: "入队失败,系统将自动重试",
        runId: run.id,
      },
      { status: 500 },
    );
  }

  return NextResponse.json(
    {
      runId: run.id,
      status: run.status,
      uploadedAt: uploaded.uploaded_at.toISOString(),
    },
    { status: 201 },
  );
}

/* ====================================================================== *
 * GET /api/detect — 列出当前用户最近 N 条 DetectionRun(P4 W3 顺手补)
 *
 * P3 plan 漏掉的小 endpoint:首页历史检测列表需要它,W4 报告页也可能需要
 * (报告页之间切换历史)。Admin 看所有用户走 /api/admin/runlogs(P4 W5 实现)。
 *
 * 参数: ?limit=10(默认 10,上限 50)
 * 响应: { runs: [{ runId, projectName, status, uploadedAt, completedAt?,
 *                   severity?: { high, mid, low }, totalIssues? }] }
 *   - completed 才有 severity / totalIssues
 *   - projectName 从 detection_report.project_name 提取(为 null 时 fallback 文件名)
 * 排序: uploaded_at DESC(file 关联,因为 DetectionRun 没 created_at)
 * ====================================================================== */

export async function GET(req: Request): Promise<Response> {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }
  const userId = session.user.id;

  const url = new URL(req.url);
  const rawLimit = Number.parseInt(url.searchParams.get("limit") ?? "10", 10);
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(50, rawLimit)) : 10;

  const runs = await db.detectionRun.findMany({
    where: { user_id: userId, file: { deleted_at: null } },
    orderBy: { file: { uploaded_at: "desc" } },
    take: limit,
    select: {
      id: true,
      status: true,
      detection_report: true,
      high_count: true,
      mid_count: true,
      low_count: true,
      total_issues: true,
      file: {
        select: { filename: true, uploaded_at: true },
      },
    },
  });

  const items = runs.map((r) => {
    const reportProjectName =
      r.detection_report && typeof r.detection_report === "object" && !Array.isArray(r.detection_report)
        ? (r.detection_report as Record<string, unknown>).project_name
        : null;
    const item: Record<string, unknown> = {
      runId: r.id,
      projectName: typeof reportProjectName === "string" ? reportProjectName : r.file.filename,
      status: r.status,
      uploadedAt: r.file.uploaded_at.toISOString(),
    };
    if (r.status === "completed") {
      item.severity = { high: r.high_count, mid: r.mid_count, low: r.low_count };
      item.totalIssues = r.total_issues;
    }
    return item;
  });

  return NextResponse.json(
    { runs: items },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
