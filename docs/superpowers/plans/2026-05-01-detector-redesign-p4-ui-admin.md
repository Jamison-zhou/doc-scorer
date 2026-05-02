# P4: 业务端 UI + 管理端 M0-M5 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在 P1+P2+P3（平台层、所有 detector、auth、API、queue、storage 全部就绪）之上，落地 spec §5 描述的全套用户可见界面——业务端"上传 → 阶段进度 → DetectionReport 报告 → 历史 → 误报反馈"四区域主页 + `/runs/[id]` 详情页 + `/history` 列表，以及管理端 M0-M5（用户 / 日志 / 字典 / LLM / 样本 / 健康度）六个模块和承载它们的 admin layout、聚合 API。
**Architecture:** Next.js 14 App Router 路由组（`app/(presales)/*` 业务端、`app/admin/*` 管理端）+ Server Component 拉数据 + Client Component 处理交互；轮询 `/api/detect/[id]` 用 SWR；高影响页（业务主页 / M1 详情 / M2 字典）显式调用 `superpowers-systems-design:frontend-design` skill 走一轮 visual companion 迭代，其余页面用基线 Tailwind；admin 路由统一走 P4 新增的平台层 helper `requireAdmin()` / `requireUser()`（扩展 P3 `lib/platform/auth.ts`），不再分散 inline 检查。
**Tech Stack:** Next.js 14 / Tailwind / Vitest + @testing-library/react / SWR for polling

**Spec:** docs/superpowers/specs/2026-05-01-detector-redesign-design.md (§5)
**Predecessors:** P1, P2, P3
**Successors:** P5

**Note:** v2.0 of P4 plan, rewritten after reviewer iter 1 found 11 implementer-blocking issues with field/type/API mismatches against P1+P3 actual exports. v1.0 archived in git history.

---

## Type & API contract reminders（每个 task 实施时反复对照）

**P1 业务类型**（`lib/domain/types.ts`，spec §4.1）：
- `Severity = "high" | "mid" | "low"`（**不是 "medium"**）
- `DetectorId = "D1_numeric_consistency" | "D2_term_drift" | "D3_closed_loop" | "D4_vague_word" | "D5_boundary_handling" | "D6_device_spec" | "D7_platform_consistency" | "D10_empty_reason"`（**完整 snake_case ID**）
- `Issue { id, detector, severity, scope, affected_seqs, evidence, message, suggestion?, status? }`（字段名 **`detector`，不是 `detector_id`**）
- `DetectionReport { project_name, ..., global_warnings, requirement_groups, meta }`（snake_case，**不是 camelCase**）
- `RequirementGroup { seq, name, issues, severity_counts: { high, mid, low } }`

**P3 平台层导出**（`lib/platform/`）：
- 存储：`getStorage(): Storage` 工厂函数（**不是 `storage` 直接导出**）；`Storage` 接口含 `save(userId, fileId, name, buf)` / `read(relPath)`
- 队列：`ensureQueue(): Queue` 工厂；`Queue.enqueue({runId, userId, fileId})`（**不是 `{runId, buffer, filename}`**）
- 认证：`auth()` 拿 session（NextAuth v5）；session shape `{ user: { id, email, name?, role: "presales"|"product"|"admin" } }`；P3 **不导出** `requireAdmin/requireUser` —— P4 Task 0 在 `lib/platform/auth.ts` 内补这两个 helper

**P3 DB 字段**（`prisma/schema.prisma`）：
- `DetectionRun`: `id, user_id, file_id, status, started_at?, completed_at?, total_issues?, high_count?, mid_count?, low_count?, llm_calls?, total_tokens_input?, total_tokens_output?, detection_report?, error_message?` —— **没有 `created_at`、`elapsed_ms`、`parent_run_id`、`filename`、`upload_path` 这些字段**；用 `started_at`/`completed_at` 排序、`include: { file: true }` 拿 `file.filename`/`file.storage_path`、`(completed_at - started_at).getTime()` 算耗时
- `DetectionStatus enum = queued | running | completed | failed`（仅 4 值；spec §5.2 提到的 `parsing/extracting/detecting` **不是 enum 值**）
- `Dictionary`: `@@unique([detector_id, name])` —— 查找用 `findFirst({where:{detector_id, name}})`
- `DictionaryHistory`: `dictionary_id` (FK), `version`, `content`, `diff` (required JSON), `changed_by`, `changed_at` —— **不是 `detector_id` / `edited_by`**
- `Dictionary.updated_by`（**不是 `edited_by`**）
- `IssueFeedback @@unique([run_id, issue_id, user_id])`；P3 已实现 `POST /api/detect/[id]/feedback` body `{issue_id, is_false_positive, note}`

**Prisma client 别名**：`import { prisma } from '@/lib/platform/db'`（**不是 `db`、不是 `db.lLMConfig`**）。

---

## File Structure

### 新建（按层组织）

```
app/
  (presales)/
    layout.tsx                                      # 业务端 shell：top nav + 账户下拉
    page.tsx                                        # 主页 4 区域（A/B/C/D）
    page.test.tsx
    runs/
      [id]/
        page.tsx                                    # 报告详情页（无 A 区）
        page.test.tsx
        RunDetailActions.tsx
    history/
      page.tsx                                      # 我的检测历史
      page.test.tsx
      HistoryDeleteButton.tsx
  admin/
    layout.tsx                                      # 管理端 top nav（M0-M8 + 退出）
    page.tsx                                        # admin 入口/概览
    users/
      page.tsx                                      # M0
    runlogs/
      page.tsx                                      # M1 列表（沿用 P3 /api/admin/runlogs）
      [id]/
        page.tsx                                    # M1 详情 + LLM trace + rerun + diff
    dictionaries/
      page.tsx                                      # M2 六个 tab（D1/D3 不暴露）
    llm/
      page.tsx                                      # M3
      quotas/
        page.tsx                                    # M3 子页：按用户配额
    samples/
      page.tsx                                      # M4
    detectors/
      page.tsx                                      # M5
      [id]/
        page.tsx                                    # M5 drill-down
  components/
    SeverityBadge.tsx
    SeverityBadge.test.tsx
    IssueCard.tsx
    IssueCard.test.tsx
    RequirementGroupCard.tsx
    RequirementGroupCard.test.tsx
    UploadDropzone.tsx
    UploadDropzone.test.tsx
    StageProgress.tsx
    StageProgress.test.tsx
    GlobalWarningPanel.tsx
    GlobalWarningPanel.test.tsx
    DetectionReportView.tsx                         # 复用：B + C + D 三区
    DetectionReportView.test.tsx
    AccountDropdown.tsx
    Breadcrumb.tsx
    admin/
      AdminTopNav.tsx
      DictionaryTabsEditor.tsx
      DictionaryTabsEditor.test.tsx
      UserTable.tsx
      LLMConfigForm.tsx
      LLMTraceList.tsx
      SampleRegressionTable.tsx
      DetectorHealthTable.tsx
  api/
    history/
      route.ts                                      # GET 当前用户历史
    admin/
      users/
        route.ts                                    # GET 列表 / POST 新建
        [id]/
          route.ts                                  # GET / PATCH / DELETE
          reset-password/
            route.ts
        import-csv/
          route.ts
      runlogs/
        stats/
          route.ts                                  # M1 折叠区聚合（30 天）
      dictionaries/
        route.ts                                    # GET 全部 6 个字典
        [detectorId]/
          route.ts                                  # GET 单 / PUT 整个字典对象
          reset/
            route.ts                                # POST 恢复代码默认值
      llm/
        route.ts                                    # GET / POST
        [id]/
          route.ts                                  # GET / PATCH / DELETE
          test/
            route.ts                                # POST 测试连接
          activate/
            route.ts                                # POST 激活（事务）
      samples/
        route.ts                                    # GET / POST
        [id]/
          route.ts
        run-regression/
          route.ts                                  # POST 触发后台 regression job
        regressions/
          [id]/
            route.ts                                # GET 单次回归结果
      detectors/
        health/
          route.ts                                  # M5 聚合统计
    runs/
      [id]/
        rerun/
          route.ts                                  # M1 详情：重新跑同文件
        diff/
          route.ts                                  # M1 详情：diff 上一次同文件结果
    detect/
      [id]/
        route.ts                                    # 修改 P3 已有：DELETE 改为软删除（设 deleted_by_user_at）

lib/
  platform/
    auth.ts                                         # 修改 P3：补 requireAdmin / requireUser helper
    swrFetcher.ts                                   # 通用 fetcher + 401 跳 /login
    swrFetcher.test.ts
    csvParser.ts                                    # M0 CSV 导入解析（仅平台无业务）
    csvParser.test.ts
  domain/
    samples/
      regressionRunner.ts                           # 跑全部样本 + 对比 expected_issues
      regressionRunner.test.ts
    detectors/
      health.ts                                     # M5 计算逻辑（hit-rate / fp-count / 字典版本）
      health.test.ts
    runs/
      diff.ts                                       # 同文件两次 run 对 issue 配对（按 id）
      diff.test.ts

scripts/
  runRegression.ts                                  # 命令行入口：跑 samples/ 下所有样本

tests/
  integration/
    p4_admin_users.test.ts
    p4_admin_dict.test.ts
    p4_admin_llm.test.ts
    p4_admin_samples.test.ts
    p4_admin_detectors.test.ts
    p4_runlog_detail.test.ts
    p4_business_e2e.test.ts
    p4_soft_delete.test.ts                          # 业务端删除 + admin 仍可见
```

### 修改

```
package.json                                        # +swr @testing-library/react @testing-library/jest-dom @testing-library/user-event jsdom papaparse @types/papaparse
vitest.config.ts                                    # 增 jsdom environment 配置（针对 *.test.tsx）
.env.local.example                                  # +SAMPLES_DIR（默认 ./samples）
README.md                                           # 增"业务端使用 / 管理端模块"一节

prisma/schema.prisma                                # Task 0：DetectionRun 新增 deleted_by_user_at（spec §5.4 软删除）
                                                    # Task 24：新增 RegressionRun 表
lib/platform/auth.ts                                # Task 0：追加 requireAdmin / requireUser helper（不替换 P3 NextAuth 配置）
app/api/detect/[id]/route.ts                        # Task 12：DELETE 改写为软删除（写 deleted_by_user_at）
app/api/admin/runlogs/route.ts                      # Task 17：仅当 query 含 include_user_deleted=true 时才包含已被用户删除的 run；默认包含
```

### 删除（P3 遗留）

```
（无：P3 已清理 components/ReviewWorkbench.tsx 等旧 UI）
```

### 不动（P5 处理）

```
app/admin/snapshots/**                              # M6
app/admin/usage/**                                  # M7
app/admin/maintenance/**                            # M8
docker-compose.prod.yml / Dockerfile / nginx/**     # P5
```

---

## Phase A: 共享基础设施（Task 0-4）

### Task 0: 平台层扩展——requireAdmin/requireUser helper + 软删除字段 + DTO 转换层

**Why this is Task 0**: 三个跨任务的基础改动一次落地，避免后续 14+ 个 admin 路由各自 inline 鉴权，避免业务端历史/详情页因软删除语义分裂。

**Files:**
- Modify: `lib/platform/auth.ts`（追加两个 helper）
- Modify: `prisma/schema.prisma`（DetectionRun 加 `deleted_by_user_at DateTime?`）
- Create: `prisma/migrations/{ts}_p4_soft_delete_run/migration.sql`
- Create: `lib/domain/reportDto.ts`(.test.ts)（DetectionReport → 前端 DTO 的薄层；保留 spec snake_case 字段名，顺带补 `meta` 计数兜底）
- Create: `tests/integration/p4_auth_helpers.test.ts`

**Why DTO is just a passthrough**: spec §4.1 已经把 `global_warnings`/`requirement_groups`/`Issue.detector` 直接定义为前端可消费形态，**前端必须直接用这些 snake_case 字段**。本 task 的 `reportDto.ts` 只做：(a) 类型 re-export 给 `app/components/*` 的 import 路径稳定（不引用 `@prisma/client`），(b) `Issue.suggestion` 缺失时填空字符串方便组件渲染。**不允许把 `requirement_groups` 改名为 `groups` 或 `Issue.detector` 改名为 `detector_id`** —— 一旦改名后所有组件/API 之间会重复出现转换层，永远偏离 spec。

- [ ] **Step 1: 写 auth helper 测试**

`tests/integration/p4_auth_helpers.test.ts`：

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextResponse } from 'next/server';

vi.mock('@/lib/platform/auth', async (importOriginal) => {
  const mod = await importOriginal<any>();
  return { ...mod, auth: vi.fn() };
});

import { auth, requireAdmin, requireUser } from '@/lib/platform/auth';

describe('requireAdmin / requireUser', () => {
  beforeEach(() => vi.mocked(auth).mockReset());

  it('requireUser returns session when logged in', async () => {
    vi.mocked(auth).mockResolvedValue({ user: { id: 'u1', email: 'a@b', role: 'presales' } } as any);
    const r = await requireUser();
    expect(r).toEqual({ ok: true, session: expect.objectContaining({ user: expect.objectContaining({ id: 'u1' }) }) });
  });

  it('requireUser returns 401 NextResponse when not logged in', async () => {
    vi.mocked(auth).mockResolvedValue(null as any);
    const r = await requireUser();
    expect(r.ok).toBe(false);
    expect((r as any).response.status).toBe(401);
  });

  it('requireAdmin returns 403 when role != admin', async () => {
    vi.mocked(auth).mockResolvedValue({ user: { id: 'u1', role: 'presales' } } as any);
    const r = await requireAdmin();
    expect(r.ok).toBe(false);
    expect((r as any).response.status).toBe(403);
  });

  it('requireAdmin returns session when role == admin', async () => {
    vi.mocked(auth).mockResolvedValue({ user: { id: 'a1', role: 'admin' } } as any);
    const r = await requireAdmin();
    expect(r.ok).toBe(true);
  });
});
```

```bash
npx vitest run tests/integration/p4_auth_helpers.test.ts
```
Expected: 失败（helper 不存在）。

- [ ] **Step 2: 在 P3 `lib/platform/auth.ts` 末尾追加 helper（保留 P3 已有 NextAuth 配置）**

```ts
import { NextResponse } from 'next/server';

/**
 * Discriminated-union return shape：
 * - { ok: true, session } —— 路由继续处理
 * - { ok: false, response } —— 路由立即 `return r.response`
 *
 * 这是 P4 平台层扩展（不替换 P3 已有 NextAuth 配置）。spec §5.6 / §5.10 / §5.11 等管理端路由统一使用此 helper，
 * 业务端鉴权用 requireUser；只有 user_id 归属判断（如 /api/detect/[id]）仍 inline 检查 owner_id 与 session.user.id 是否相等。
 */
export type AuthOk = { ok: true; session: NonNullable<Awaited<ReturnType<typeof auth>>> };
export type AuthFail = { ok: false; response: NextResponse };

export async function requireUser(): Promise<AuthOk | AuthFail> {
  const session = await auth();
  if (!session?.user) {
    return { ok: false, response: new NextResponse('Unauthorized', { status: 401 }) };
  }
  return { ok: true, session };
}

export async function requireAdmin(): Promise<AuthOk | AuthFail> {
  const session = await auth();
  if (!session?.user) {
    return { ok: false, response: new NextResponse('Unauthorized', { status: 401 }) };
  }
  if ((session.user as any).role !== 'admin') {
    return { ok: false, response: new NextResponse('Forbidden', { status: 403 }) };
  }
  return { ok: true, session };
}
```

调用约定（**所有 admin 路由强制使用此模式**）：

```ts
const a = await requireAdmin();
if (!a.ok) return a.response;
const session = a.session;  // 已校验存在 + role==admin
// ... 业务逻辑
```

- [ ] **Step 3: 写 schema migration（DetectionRun 新增 deleted_by_user_at）**

修改 `prisma/schema.prisma` 的 `DetectionRun` 模型（追加一行；保留所有 P3 字段不动）：

```prisma
model DetectionRun {
  // ... P3 已有字段（id / user_id / file_id / status / started_at / completed_at / total_issues / high_count / mid_count / low_count / llm_calls / total_tokens_input / total_tokens_output / detection_report / error_message + 关系）
  deleted_by_user_at   DateTime?       // P4 软删除：业务端删除标记，admin 仍可见
}
```

```bash
npx prisma migrate dev --name p4_soft_delete_run
npx prisma generate
```
Expected: 创建 `prisma/migrations/<ts>_p4_soft_delete_run/migration.sql`；prisma client 类型重新生成。

- [ ] **Step 4: reportDto.ts（薄层 + 单测）**

```ts
// lib/domain/reportDto.ts
import type { DetectionReport, Issue, RequirementGroup, Severity } from './types';

/**
 * 薄层：保留 spec §4.1 所有 snake_case 字段名。
 * - 唯一职责：保证 Issue.suggestion 始终为字符串（空字符串而非 undefined），简化组件 JSX 条件渲染
 * - 唯一职责：保证 meta.severity_counts 三键齐全（旧数据可能缺）
 * 不允许在此层重命名字段。
 */
export type IssueDto = Issue & { suggestion: string };
export interface DetectionReportDto extends Omit<DetectionReport, 'global_warnings' | 'requirement_groups'> {
  global_warnings: IssueDto[];
  requirement_groups: (Omit<RequirementGroup, 'issues'> & { issues: IssueDto[] })[];
}

export function toDto(r: DetectionReport): DetectionReportDto {
  const fix = (i: Issue): IssueDto => ({ ...i, suggestion: i.suggestion ?? '' });
  return {
    ...r,
    global_warnings: r.global_warnings.map(fix),
    requirement_groups: r.requirement_groups.map((g) => ({ ...g, issues: g.issues.map(fix) })),
    meta: {
      ...r.meta,
      severity_counts: { high: 0, mid: 0, low: 0, ...r.meta.severity_counts },
    },
  };
}
```

`lib/domain/reportDto.test.ts`：覆盖 (a) suggestion undefined → "" (b) 已存在 suggestion 不动 (c) global_warnings/requirement_groups 字段名保留。

- [ ] **Step 5: 跑测试 + commit**

```bash
npx vitest run tests/integration/p4_auth_helpers.test.ts lib/domain/reportDto.test.ts
git add lib/platform/auth.ts lib/domain/reportDto.ts lib/domain/reportDto.test.ts \
        prisma/schema.prisma "prisma/migrations/*_p4_soft_delete_run/" \
        tests/integration/p4_auth_helpers.test.ts
git commit -m "feat(p4-task0): requireAdmin/requireUser helpers + DetectionRun.deleted_by_user_at + reportDto thin layer"
```

---

### Task 1: 安装 UI 测试与轮询依赖

**Files:**
- Modify: `package.json`、`vitest.config.ts`、`.env.local.example`

- [ ] **Step 1: 工作区检查**

```bash
git status --short
git log --oneline -5
```
Expected: 工作区干净，HEAD 是 P4 Task 0 的 commit。

- [ ] **Step 2: 装运行时依赖**

```bash
npm install swr papaparse
npm install -D @testing-library/react @testing-library/jest-dom @testing-library/user-event jsdom @types/papaparse
```

- [ ] **Step 3: vitest.config.ts 增 jsdom 环境**

```ts
import { defineConfig } from "vitest/config";
import { resolve } from "path";

export default defineConfig({
  resolve: { alias: { "@": resolve(__dirname, ".") } },
  test: {
    include: ["lib/**/*.test.ts", "lib/**/*.test.tsx", "tests/**/*.test.ts", "app/**/*.test.tsx"],
    environmentMatchGlobs: [
      ["app/**/*.test.tsx", "jsdom"],
      ["lib/**/*.test.tsx", "jsdom"],
      ["**/*.test.ts", "node"],
    ],
    setupFiles: ["./tests/setup-dom.ts"],
  },
});
```

- [ ] **Step 4: 新建 `tests/setup-dom.ts`**

```ts
import "@testing-library/jest-dom/vitest";
```

- [ ] **Step 5: .env.local.example 追加**

```
# P4 增加
SAMPLES_DIR=./samples
```

- [ ] **Step 6: commit**

```bash
git add package.json package-lock.json vitest.config.ts tests/setup-dom.ts .env.local.example
git commit -m "chore(p4-task1): add UI testing + polling deps"
```

---

### Task 2: lib/platform/swrFetcher.ts — 通用 fetcher

**Files:**
- Create: `lib/platform/swrFetcher.ts`、`lib/platform/swrFetcher.test.ts`

- [ ] **Step 1: 写测试**

```ts
// lib/platform/swrFetcher.test.ts
import { describe, it, expect, vi, beforeEach } from "vitest";
import { swrFetcher } from "./swrFetcher";

describe("swrFetcher", () => {
  beforeEach(() => {
    global.fetch = vi.fn();
    vi.stubGlobal("location", { assign: vi.fn(), href: "" });
  });

  it("returns parsed json on 200", async () => {
    (global.fetch as any).mockResolvedValue({ ok: true, status: 200, json: async () => ({ a: 1 }) });
    expect(await swrFetcher("/x")).toEqual({ a: 1 });
  });

  it("redirects to /login on 401", async () => {
    (global.fetch as any).mockResolvedValue({ ok: false, status: 401, json: async () => ({}) });
    await expect(swrFetcher("/x")).rejects.toThrow("UNAUTHORIZED");
    expect(location.assign).toHaveBeenCalledWith("/login");
  });

  it("throws ApiError with body.message on 4xx/5xx", async () => {
    (global.fetch as any).mockResolvedValue({ ok: false, status: 500, json: async () => ({ message: "boom" }) });
    await expect(swrFetcher("/x")).rejects.toThrow("boom");
  });
});
```

- [ ] **Step 2: 实现**

```ts
// lib/platform/swrFetcher.ts
export async function swrFetcher<T = unknown>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { credentials: "include", ...init });
  if (res.status === 401) {
    if (typeof location !== "undefined") location.assign("/login");
    throw new Error("UNAUTHORIZED");
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(body.message || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}
```

- [ ] **Step 3: 跑测试 + commit**

```bash
npx vitest run lib/platform/swrFetcher.test.ts
git add lib/platform/swrFetcher.ts lib/platform/swrFetcher.test.ts
git commit -m "feat(p4-task2): swrFetcher with 401 redirect"
```

---

### Task 3: app/components/SeverityBadge.tsx + 测试

**Files:**
- Create: `app/components/SeverityBadge.tsx`、`app/components/SeverityBadge.test.tsx`

- [ ] **Step 1: 写测试**（注意：`Severity` 三个值是 `"high" | "mid" | "low"`，**不是 `"medium"`**）

```tsx
// app/components/SeverityBadge.test.tsx
import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { SeverityBadge } from "./SeverityBadge";

describe("SeverityBadge", () => {
  it("renders 高 with red class", () => {
    const { container } = render(<SeverityBadge severity="high" />);
    expect(screen.getByText("高")).toBeInTheDocument();
    expect(container.firstChild).toHaveClass("bg-red-100");
  });
  it("renders 中 with amber class", () => {
    const { container } = render(<SeverityBadge severity="mid" />);
    expect(screen.getByText("中")).toBeInTheDocument();
    expect(container.firstChild).toHaveClass("bg-amber-100");
  });
  it("renders 低 with slate class", () => {
    const { container } = render(<SeverityBadge severity="low" />);
    expect(screen.getByText("低")).toBeInTheDocument();
    expect(container.firstChild).toHaveClass("bg-slate-100");
  });
});
```

- [ ] **Step 2: 实现**

```tsx
// app/components/SeverityBadge.tsx
import type { Severity } from "@/lib/domain/types";

const STYLES: Record<Severity, { label: string; cls: string }> = {
  high: { label: "高", cls: "bg-red-100 text-red-800 border-red-200" },
  mid:  { label: "中", cls: "bg-amber-100 text-amber-800 border-amber-200" },
  low:  { label: "低", cls: "bg-slate-100 text-slate-700 border-slate-200" },
};

export function SeverityBadge({ severity }: { severity: Severity }) {
  const { label, cls } = STYLES[severity];
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border ${cls}`}>
      {label}
    </span>
  );
}
```

- [ ] **Step 3: 跑测试 + commit**

```bash
npx vitest run app/components/SeverityBadge.test.tsx
git add app/components/SeverityBadge.tsx app/components/SeverityBadge.test.tsx
git commit -m "feat(p4-task3): SeverityBadge component (high/mid/low)"
```

---

### Task 4: app/components/IssueCard.tsx + RequirementGroupCard.tsx + GlobalWarningPanel.tsx

**Files:**
- Create:
  - `app/components/IssueCard.tsx`、`IssueCard.test.tsx`
  - `app/components/RequirementGroupCard.tsx`、`RequirementGroupCard.test.tsx`
  - `app/components/GlobalWarningPanel.tsx`、`GlobalWarningPanel.test.tsx`

- [ ] **Step 1: 写 IssueCard 测试**（用 `Issue.detector`，**不是 `detector_id`**；`severity: "mid"`，**不是 `"medium"`**）

```tsx
// app/components/IssueCard.test.tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi } from "vitest";
import { IssueCard } from "./IssueCard";
import type { Issue } from "@/lib/domain/types";

const mkIssue = (over: Partial<Issue> = {}): Issue => ({
  id: "i1",
  detector: "D4_vague_word",
  severity: "mid",
  scope: "single",
  affected_seqs: [3],
  message: "出现模糊词「适当」",
  evidence: "...原文片段...",
  suggestion: "...替换建议...",
  ...over,
});

describe("IssueCard", () => {
  it("renders detector + message + severity badge", () => {
    render(<IssueCard issue={mkIssue()} onMarkFalsePositive={() => {}} />);
    expect(screen.getByText("D4_vague_word")).toBeInTheDocument();
    expect(screen.getByText(/适当/)).toBeInTheDocument();
    expect(screen.getByText("中")).toBeInTheDocument();
  });

  it("evidence is collapsed by default and expandable", async () => {
    const u = userEvent.setup();
    render(<IssueCard issue={mkIssue()} onMarkFalsePositive={() => {}} />);
    expect(screen.queryByText("...原文片段...")).toBeNull();
    await u.click(screen.getByRole("button", { name: /证据/ }));
    expect(screen.getByText("...原文片段...")).toBeInTheDocument();
  });

  it("clicking 这是误报 calls onMarkFalsePositive(issue.id)", async () => {
    const u = userEvent.setup();
    const cb = vi.fn();
    render(<IssueCard issue={mkIssue()} onMarkFalsePositive={cb} />);
    await u.click(screen.getByRole("button", { name: /误报/ }));
    expect(cb).toHaveBeenCalledWith("i1");
  });

  it("clicking 复制 writes message to clipboard", async () => {
    const u = userEvent.setup();
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
    render(<IssueCard issue={mkIssue()} onMarkFalsePositive={() => {}} />);
    await u.click(screen.getByRole("button", { name: /复制/ }));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(expect.stringContaining("适当"));
  });
});
```

- [ ] **Step 2: 实现 IssueCard**（用 `issue.detector`）

```tsx
// app/components/IssueCard.tsx
"use client";
import { useState } from "react";
import { SeverityBadge } from "./SeverityBadge";
import type { Issue } from "@/lib/domain/types";

export function IssueCard({
  issue, onMarkFalsePositive,
}: { issue: Issue; onMarkFalsePositive: (id: string) => void }) {
  const [showEvidence, setShowEvidence] = useState(false);
  const [showSuggestion, setShowSuggestion] = useState(false);

  return (
    <div className="border rounded-lg p-3 bg-white space-y-2">
      <div className="flex items-center gap-2">
        <SeverityBadge severity={issue.severity} />
        <span className="text-xs font-mono text-slate-500">{issue.detector}</span>
        <span className="flex-1 text-sm">{issue.message}</span>
        <button className="text-xs text-slate-500 hover:text-slate-700"
                onClick={() => navigator.clipboard.writeText(issue.message + "\n\n" + (issue.evidence || ""))}>复制</button>
        <button className="text-xs text-orange-600 hover:text-orange-800"
                onClick={() => onMarkFalsePositive(issue.id)}>这是误报</button>
      </div>
      {issue.evidence && (
        <div>
          <button className="text-xs text-blue-600" onClick={() => setShowEvidence(v => !v)}>
            {showEvidence ? "收起证据" : "查看证据"}
          </button>
          {showEvidence && <pre className="mt-1 text-xs bg-slate-50 p-2 rounded whitespace-pre-wrap">{issue.evidence}</pre>}
        </div>
      )}
      {issue.suggestion && (
        <div>
          <button className="text-xs text-blue-600" onClick={() => setShowSuggestion(v => !v)}>
            {showSuggestion ? "收起建议" : "查看建议"}
          </button>
          {showSuggestion && <pre className="mt-1 text-xs bg-blue-50 p-2 rounded whitespace-pre-wrap">{issue.suggestion}</pre>}
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 3: RequirementGroupCard 测试 + 实现**（ORDER 表用 `mid` 不用 `medium`；默认展开规则：含 high/mid 默认展开，全 low 默认折叠）

```tsx
// app/components/RequirementGroupCard.tsx
"use client";
import { useState } from "react";
import { IssueCard } from "./IssueCard";
import type { Issue, Severity } from "@/lib/domain/types";

const ORDER: Record<Severity, number> = { high: 0, mid: 1, low: 2 };

export function RequirementGroupCard({
  seq, name, issues, onMarkFalsePositive,
}: { seq: number; name: string; issues: Issue[]; onMarkFalsePositive: (id: string) => void }) {
  const counts = { high: 0, mid: 0, low: 0 };
  issues.forEach((i) => { counts[i.severity] += 1; });
  const hasNonLow = counts.high > 0 || counts.mid > 0;
  const [open, setOpen] = useState(hasNonLow);
  const sorted = [...issues].sort((a, b) => ORDER[a.severity] - ORDER[b.severity]);

  return (
    <section id={`req-${seq}`} className="border rounded-lg bg-white">
      <header onClick={() => setOpen((o) => !o)}
              className="flex items-center gap-3 p-3 cursor-pointer hover:bg-slate-50">
        <span className="text-xs text-slate-500">#{seq}</span>
        <h3 className="flex-1 font-medium">{name}</h3>
        {counts.high > 0 && <span className="text-xs text-red-700">高 {counts.high}</span>}
        {counts.mid > 0 && <span className="text-xs text-amber-700">中 {counts.mid}</span>}
        {counts.low > 0 && <span className="text-xs text-slate-500">低 {counts.low}</span>}
        <span className="text-slate-400">{open ? "−" : "+"}</span>
      </header>
      {open && (
        <div className="px-3 pb-3 space-y-2">
          {sorted.map((i) => <IssueCard key={i.id} issue={i} onMarkFalsePositive={onMarkFalsePositive} />)}
        </div>
      )}
    </section>
  );
}
```

```tsx
// app/components/RequirementGroupCard.test.tsx — 验证：(a) 仅 low 时默认折叠 (b) 含 mid/high 默认展开 (c) 排序按 high < mid < low
```

- [ ] **Step 4: GlobalWarningPanel 测试 + 实现**（`affected_seqs` 锚点跳到 `#req-{seq}`）

```tsx
// app/components/GlobalWarningPanel.tsx
"use client";
import { IssueCard } from "./IssueCard";
import type { Issue } from "@/lib/domain/types";

export function GlobalWarningPanel({
  warnings, onMarkFalsePositive,
}: { warnings: Issue[]; onMarkFalsePositive: (id: string) => void }) {
  if (warnings.length === 0) return null;
  return (
    <section className="border-2 border-red-200 rounded-lg p-3 bg-red-50">
      <h2 className="font-medium mb-2">全局问题（{warnings.length} 条）</h2>
      <div className="space-y-2">
        {warnings.map((w) => (
          <div key={w.id}>
            {w.affected_seqs.length > 0 && (
              <div className="text-xs text-slate-600 mb-1">
                影响需求：
                {w.affected_seqs.map((s) => (
                  <a key={s} href={`#req-${s}`} className="text-blue-600 underline mr-2">#{s}</a>
                ))}
              </div>
            )}
            <IssueCard issue={w} onMarkFalsePositive={onMarkFalsePositive} />
          </div>
        ))}
      </div>
    </section>
  );
}
```

- [ ] **Step 5: 跑全部组件测试 + commit**

```bash
npx vitest run app/components
git add app/components/IssueCard.tsx app/components/IssueCard.test.tsx \
        app/components/RequirementGroupCard.tsx app/components/RequirementGroupCard.test.tsx \
        app/components/GlobalWarningPanel.tsx app/components/GlobalWarningPanel.test.tsx
git commit -m "feat(p4-task4): IssueCard + RequirementGroupCard + GlobalWarningPanel"
```

---

## Phase B: 业务端 layout + 主页（Task 5-9）

### Task 5: app/(presales)/layout.tsx + AccountDropdown

**Files:**
- Create: `app/(presales)/layout.tsx`、`app/components/AccountDropdown.tsx`

- [ ] **Step 1: 实现 layout（Server Component）**

```tsx
// app/(presales)/layout.tsx
import { auth } from "@/lib/platform/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { AccountDropdown } from "../components/AccountDropdown";

export default async function PresalesLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user) redirect("/login");

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b bg-white sticky top-0 z-10">
        <nav className="max-w-6xl mx-auto px-4 h-12 flex items-center gap-4">
          <Link href="/" className="font-semibold">doc-scorer</Link>
          <div className="flex-1" />
          <AccountDropdown name={session.user.name ?? session.user.email!} />
        </nav>
      </header>
      <main className="flex-1 bg-slate-50">{children}</main>
    </div>
  );
}
```

- [ ] **Step 2: AccountDropdown（Client，含「历史」「退出」）**

```tsx
// app/components/AccountDropdown.tsx
"use client";
import { useState } from "react";
import Link from "next/link";
import { signOut } from "next-auth/react";

export function AccountDropdown({ name }: { name: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button className="text-sm" onClick={() => setOpen((o) => !o)}>{name} ▾</button>
      {open && (
        <div className="absolute right-0 mt-1 w-40 bg-white border rounded shadow-md text-sm">
          <Link href="/history" className="block px-3 py-2 hover:bg-slate-50">历史</Link>
          <button className="block w-full text-left px-3 py-2 hover:bg-slate-50"
                  onClick={() => signOut({ callbackUrl: "/login" })}>退出</button>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 3: commit**

```bash
git add app/\(presales\)/layout.tsx app/components/AccountDropdown.tsx
git commit -m "feat(p4-task5): presales layout + account dropdown"
```

---

### Task 6: UploadDropzone + StageProgress 组件

**Files:**
- Create: `app/components/UploadDropzone.tsx`(.test.tsx)、`app/components/StageProgress.tsx`(.test.tsx)

**重要决策**（Issue 11）：`DetectionStatus` enum 仅 `queued | running | completed | failed` 四值。spec §5.2 提到的 `parsing/extracting/detecting` **不是** enum 值，本 P4 不动 P3 worker，**采取方案 (b)**：`StageProgress` 只展示 3 个真实状态（queued / running / completed），`failed` 单独 UI 路径在主页处理（红色错误条）。Plan 文档化此决策；细粒度子阶段延迟到未来 P5+ 通过添加 `stage` 列实现。

- [ ] **Step 1: UploadDropzone 测试**

```tsx
// app/components/UploadDropzone.test.tsx — 覆盖 onFileSelected 回调 / 大小校验 / 类型校验
```

- [ ] **Step 2: 实现 UploadDropzone**

```tsx
// app/components/UploadDropzone.tsx
"use client";
import { useRef, useState } from "react";

const MAX = 10 * 1024 * 1024;
const ACCEPTED = [".docx", ".pdf", ".txt"];

export function UploadDropzone({ onFileSelected }: { onFileSelected: (f: File) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  function pick(file: File) {
    setError(null);
    const ext = "." + file.name.split(".").pop()?.toLowerCase();
    if (!ACCEPTED.includes(ext)) return setError("仅支持 .docx / .pdf / .txt");
    if (file.size > MAX) return setError("文件不能超过 10MB");
    onFileSelected(file);
  }

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
      onDragLeave={() => setDragActive(false)}
      onDrop={(e) => { e.preventDefault(); setDragActive(false); if (e.dataTransfer.files[0]) pick(e.dataTransfer.files[0]); }}
      onClick={() => inputRef.current?.click()}
      className={`border-2 border-dashed rounded-lg p-8 text-center cursor-pointer
                  ${dragActive ? "border-blue-500 bg-blue-50" : "border-slate-300 bg-white"}`}
    >
      <p className="text-sm text-slate-600">拖拽文件到此或点击选择</p>
      <p className="text-xs text-slate-400 mt-1">支持 .docx / .pdf / .txt，单文件 ≤ 10MB</p>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      <input ref={inputRef} type="file" accept=".docx,.pdf,.txt" className="hidden"
             onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])} />
    </div>
  );
}
```

- [ ] **Step 3: StageProgress 实现（仅 3 个 enum 状态）**

```tsx
// app/components/StageProgress.tsx
import type { DetectionStatus } from "@prisma/client";

// spec §5.2 提到的 parsing/extracting/detecting 不是 DetectionStatus 枚举值（仅 queued/running/completed/failed）。
// P4 v2 决策：仅展示 3 个真实状态；failed 由调用方单独 UI 处理。
// 未来引入 stage 子状态前，"running" 文案改为「检测中（解析 → 抽取 → 检测 → 改写）」让用户预期一个更长阶段。
const STAGES: { key: Exclude<DetectionStatus, "failed">; label: string; hint?: string }[] = [
  { key: "queued",    label: "排队中" },
  { key: "running",   label: "检测中", hint: "解析 → 抽取 → 检测 → 改写" },
  { key: "completed", label: "完成" },
];

export function StageProgress({ status }: { status: DetectionStatus }) {
  if (status === "failed") return null;  // 调用方 (page.tsx) 已渲染红色错误条
  const idx = STAGES.findIndex((s) => s.key === status);
  return (
    <ol className="flex items-center gap-2">
      {STAGES.map((s, i) => (
        <li key={s.key} className={`flex items-center gap-1 text-xs
          ${i < idx ? "text-green-600" : i === idx ? "text-blue-600 font-medium" : "text-slate-400"}`}>
          <span className={`w-2 h-2 rounded-full ${i <= idx ? "bg-current" : "bg-slate-300"}`} />
          {s.label}
          {i === idx && s.hint && <span className="ml-1 text-slate-400">（{s.hint}）</span>}
          {i < STAGES.length - 1 && <span className="mx-1 text-slate-300">→</span>}
        </li>
      ))}
    </ol>
  );
}
```

- [ ] **Step 4: 跑测试 + commit**

```bash
npx vitest run app/components/UploadDropzone.test.tsx app/components/StageProgress.test.tsx
git add app/components/UploadDropzone.tsx app/components/UploadDropzone.test.tsx \
        app/components/StageProgress.tsx app/components/StageProgress.test.tsx
git commit -m "feat(p4-task6): UploadDropzone + StageProgress (3 real statuses)"
```

---

### Task 7: app/components/DetectionReportView.tsx — B+C+D 三区复用组件

**Files:**
- Create: `app/components/DetectionReportView.tsx`(.test.tsx)

**关键**：使用 spec §4.1 的 snake_case 字段名 `report.global_warnings` 和 `report.requirement_groups`（**不是 `globalWarnings` / `groups`**）；组件接受顶层 props `{ filename, completedAt, elapsedMs }` 由调用方计算（P3 `DetectionRun` 没有 `created_at`、`elapsed_ms` 直接列）。

- [ ] **Step 1: 测试**（覆盖：B 区计数 / C 区仅在有 global_warnings 时渲染 / D 区按 seq 排序）

- [ ] **Step 2: 实现**

```tsx
// app/components/DetectionReportView.tsx
"use client";
import { GlobalWarningPanel } from "./GlobalWarningPanel";
import { RequirementGroupCard } from "./RequirementGroupCard";
import type { DetectionReport } from "@/lib/domain/types";

export function DetectionReportView({
  report, filename, completedAt, elapsedMs, onDownload, onReupload, onMarkFalsePositive,
}: {
  report: DetectionReport;
  filename: string;
  completedAt: Date | string;
  elapsedMs: number;
  onDownload?: () => void;
  onReupload?: () => void;
  onMarkFalsePositive: (id: string) => void;
}) {
  // spec §4.1: report.meta.severity_counts 已是权威；但本组件再次累加用作冗余校验显示
  const total = { high: 0, mid: 0, low: 0 };
  [...report.global_warnings, ...report.requirement_groups.flatMap((g) => g.issues)].forEach((i) => {
    total[i.severity] += 1;
  });

  return (
    <div className="space-y-4">
      {/* Region B：摘要 */}
      <section className="border rounded-lg p-3 bg-white flex items-center gap-4">
        <div className="flex-1">
          <h2 className="font-medium">{filename}</h2>
          <p className="text-xs text-slate-500">
            {new Date(completedAt).toLocaleString()} · 耗时 {(elapsedMs / 1000).toFixed(1)}s
          </p>
        </div>
        <span className="text-sm">高 <b className="text-red-700">{total.high}</b></span>
        <span className="text-sm">中 <b className="text-amber-700">{total.mid}</b></span>
        <span className="text-sm">低 <b className="text-slate-600">{total.low}</b></span>
        {onDownload && <button onClick={onDownload} className="text-sm border rounded px-2 py-1">下载 JSON</button>}
        {onReupload && <button onClick={onReupload} className="text-sm border rounded px-2 py-1">重新上传</button>}
      </section>

      {/* Region C：全局警告 */}
      <GlobalWarningPanel warnings={report.global_warnings} onMarkFalsePositive={onMarkFalsePositive} />

      {/* Region D：按 seq 排序的需求组 */}
      <div className="space-y-3">
        {[...report.requirement_groups].sort((a, b) => a.seq - b.seq).map((g) => (
          <RequirementGroupCard key={g.seq} seq={g.seq} name={g.name} issues={g.issues}
                                onMarkFalsePositive={onMarkFalsePositive} />
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 3: commit**

```bash
git add app/components/DetectionReportView.tsx app/components/DetectionReportView.test.tsx
git commit -m "feat(p4-task7): DetectionReportView (B+C+D regions, snake_case)"
```

---

### Task 8: 业务端主页 — 4 区域 + 状态机 + 轮询

> **Issue 3 fix**: 删除 v1.0 的「Task 8: app/api/feedback/route.ts」——P3 已实现 `POST /api/detect/[id]/feedback` body `{issue_id, is_false_positive, note}`；本任务直接复用，不再新建 `/api/feedback`。后续任务编号顺移（旧 Task 9 主页内容并入本任务）。

**Files:**
- Create: `app/(presales)/page.tsx`(.test.tsx)

- [ ] **Step 1: 状态机定义（仅 4 个 status enum + 客户端 idle/uploading）**

```ts
type ApiStatus = "queued" | "running" | "completed" | "failed";
type UiState =
  | { kind: "idle" }
  | { kind: "uploading"; file: File }
  | { kind: "polling"; runId: string; filename: string }
  | { kind: "done"; runId: string; report: DetectionReport; filename: string; elapsedMs: number; completedAt: string }
  | { kind: "failed"; runId: string; filename: string; error: string };
```

- [ ] **Step 2: 实现**（轮询用 `/api/detect/[id]`，P3 已返回 `{status, filename, started_at, completed_at, elapsed_ms, severity, report, error_message}`；误报 callback 调 P3 的 `/api/detect/${runId}/feedback` body `{issue_id, is_false_positive: true}`）

```tsx
// app/(presales)/page.tsx
"use client";
import { useState } from "react";
import useSWR from "swr";
import { swrFetcher } from "@/lib/platform/swrFetcher";
import { UploadDropzone } from "@/app/components/UploadDropzone";
import { StageProgress } from "@/app/components/StageProgress";
import { DetectionReportView } from "@/app/components/DetectionReportView";
import type { DetectionStatus } from "@prisma/client";

interface DetectGetResponse {
  status: DetectionStatus;
  filename: string;
  started_at: string | null;
  completed_at: string | null;
  severity: { high: number | null; mid: number | null; low: number | null };
  report: any | null;
  error_message: string | null;
}

export default function HomePage() {
  const [runId, setRunId] = useState<string | null>(null);
  const [filename, setFilename] = useState<string>("");
  const { data, error } = useSWR<DetectGetResponse>(
    runId ? `/api/detect/${runId}` : null,
    swrFetcher,
    { refreshInterval: (d) => (d?.status === "completed" || d?.status === "failed" ? 0 : 2500) },
  );
  const status: DetectionStatus | undefined = data?.status;

  async function handleFile(file: File) {
    setFilename(file.name);
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/detect", { method: "POST", body: fd, credentials: "include" });
    if (!res.ok) {
      const b = await res.json().catch(() => ({}));
      alert(b.message || b.error || "上传失败");
      return;
    }
    const { runId: id } = (await res.json()) as { runId: string };
    setRunId(id);
  }

  // P3 已实现：POST /api/detect/[id]/feedback body { issue_id, is_false_positive, note }
  async function markFalsePositive(issue_id: string) {
    if (!runId) return;
    await fetch(`/api/detect/${runId}/feedback`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ issue_id, is_false_positive: true }),
      credentials: "include",
    });
  }

  function elapsedMs(d: DetectGetResponse): number {
    if (!d.started_at || !d.completed_at) return 0;
    return new Date(d.completed_at).getTime() - new Date(d.started_at).getTime();
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-4">
      {!runId && <UploadDropzone onFileSelected={handleFile} />}

      {runId && status && status !== "completed" && status !== "failed" && (
        <div className="border rounded-lg p-4 bg-white space-y-2">
          <h2 className="text-sm font-medium">{filename}</h2>
          <StageProgress status={status} />
        </div>
      )}

      {status === "failed" && (
        <div className="border border-red-200 bg-red-50 rounded-lg p-4 text-red-800">
          检测失败：{data?.error_message || "unknown"}
          <button className="ml-3 text-sm underline" onClick={() => setRunId(null)}>重新上传</button>
        </div>
      )}

      {status === "completed" && data?.report && (
        <DetectionReportView
          report={data.report}
          filename={filename}
          completedAt={data.completed_at!}
          elapsedMs={elapsedMs(data)}
          onDownload={() => location.assign(`/api/detect/${runId}/download`)}
          onReupload={() => setRunId(null)}
          onMarkFalsePositive={markFalsePositive}
        />
      )}

      {error && <p className="text-sm text-red-600">{error.message}</p>}
    </div>
  );
}
```

- [ ] **Step 3: 主页测试占位（详尽 e2e 在 Task 26 跑）+ commit**

```bash
git add app/\(presales\)/page.tsx app/\(presales\)/page.test.tsx
git commit -m "feat(p4-task8): presales home (4 regions + polling state machine + P3 feedback API)"
```

---

### Task 9: 主页视觉迭代（frontend-design skill）

**Files:**
- Modify: `app/(presales)/page.tsx`、`app/(presales)/layout.tsx`、`app/components/*`（仅样式）

- [ ] **Step 1: 调用 `superpowers-systems-design:frontend-design` skill with visual companion for page `/`. Iterate until user approval. Commit final visual design.**

  - 提供给 skill 的输入：当前 `app/(presales)/page.tsx` + `app/components/DetectionReportView.tsx` + spec §5.2
  - skill 流程：mood board → 风格选 → wireframe → 高保真 → 用户 OK
  - 实施时**只改样式与结构布局**，不动业务逻辑（state machine / fetcher 不变）

- [ ] **Step 2: 测试不能挂**

```bash
npx vitest run app/components app/\(presales\)
```

- [ ] **Step 3: commit（最终视觉）**

```bash
git add app/\(presales\) app/components
git commit -m "style(p4-task9): finalize presales home visual via frontend-design skill"
```

---

## Phase C: 业务端详情页 + 历史页（Task 10-12）

### Task 10: app/(presales)/runs/[id]/page.tsx + 面包屑

**Files:**
- Create: `app/(presales)/runs/[id]/page.tsx`、`app/(presales)/runs/[id]/RunDetailActions.tsx`、`app/components/Breadcrumb.tsx`

**字段对照**（修复 Issue 4）：
- `run.elapsed_ms` 不存在 → 调用 `(run.completed_at - run.started_at).getTime()`
- `run.report` 真名 `run.detection_report`
- `run.filename` / `run.upload_path` → `run.file.filename` / `run.file.storage_path`，必须 `include: { file: true }`
- 业务端不应看到已被自己软删除的 run 详情，但 admin 可看（`session.user.role === 'admin'` bypass）

- [ ] **Step 1: 实现 Breadcrumb**

```tsx
// app/components/Breadcrumb.tsx
import Link from "next/link";
export function Breadcrumb({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav className="text-sm text-slate-600 flex items-center gap-1">
      {items.map((it, i) => (
        <span key={i}>
          {it.href ? <Link href={it.href} className="hover:text-slate-900">{it.label}</Link> : <span>{it.label}</span>}
          {i < items.length - 1 && <span className="mx-1 text-slate-400">/</span>}
        </span>
      ))}
    </nav>
  );
}
```

- [ ] **Step 2: 实现详情页（Server Component；用真实字段名）**

```tsx
// app/(presales)/runs/[id]/page.tsx
import { auth } from "@/lib/platform/auth";
import { prisma } from "@/lib/platform/db";
import { notFound, redirect } from "next/navigation";
import { Breadcrumb } from "@/app/components/Breadcrumb";
import { DetectionReportView } from "@/app/components/DetectionReportView";
import { RunDetailActions } from "./RunDetailActions";

export default async function RunDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const { id } = await params;

  const run = await prisma.detectionRun.findUnique({
    where: { id },
    include: { file: true },
  });
  if (!run) notFound();

  const isAdmin = (session.user as any).role === "admin";
  const isOwner = run.user_id === session.user.id;
  if (!isOwner && !isAdmin) notFound();
  // 业务端持有者删除后不可看自己的；admin 可看
  if (isOwner && !isAdmin && run.deleted_by_user_at) notFound();

  if (run.status !== "completed" || !run.detection_report) {
    return <p className="p-6 text-sm">报告未完成（状态：{run.status}）</p>;
  }

  const elapsedMs =
    run.completed_at && run.started_at
      ? run.completed_at.getTime() - run.started_at.getTime()
      : 0;

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-4">
      <Breadcrumb
        items={[
          { label: "首页", href: "/" },
          { label: "历史", href: "/history" },
          { label: run.file.filename },
        ]}
      />
      <RunDetailActions runId={run.id} />
      <DetectionReportView
        report={run.detection_report as any}
        filename={run.file.filename}
        completedAt={run.completed_at ?? new Date()}
        elapsedMs={elapsedMs}
        onMarkFalsePositive={() => { /* 详情页只读，误报反馈占位（client subcomponent 可后续接入） */ }}
      />
    </div>
  );
}
```

```tsx
// app/(presales)/runs/[id]/RunDetailActions.tsx
"use client";
export function RunDetailActions({ runId }: { runId: string }) {
  return (
    <div className="flex gap-2">
      <a href={`/api/detect/${runId}/download`} className="text-sm border rounded px-2 py-1">下载 JSON</a>
    </div>
  );
}
```

- [ ] **Step 3: commit**

```bash
git add app/\(presales\)/runs app/components/Breadcrumb.tsx
git commit -m "feat(p4-task10): /runs/[id] persistent detail (uses include:file, computes elapsedMs)"
```

---

### Task 11: app/(presales)/history/page.tsx — 我的历史

**Files:**
- Create: `app/(presales)/history/page.tsx`、`app/(presales)/history/HistoryDeleteButton.tsx`、`app/api/history/route.ts`

**字段对照**（修复 Issue 4）：
- 排序字段：用 `started_at` desc（`created_at` 不存在；`completed_at` 对未完成 run 为 null）
- 严重度计数列：`high_count` / `mid_count` / `low_count`（**不是 `counts_high/medium/low`**）
- 文件名：`include: { file: true }` 后取 `r.file.filename`
- where 子句加 `deleted_by_user_at: null`（仅业务端列表过滤）

- [ ] **Step 1: 历史 API（GET 当前用户 DetectionRun 列表）**

```ts
// app/api/history/route.ts
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/platform/auth";
import { prisma } from "@/lib/platform/db";

export async function GET() {
  const a = await requireUser();
  if (!a.ok) return a.response;
  const userId = a.session.user.id;

  const runs = await prisma.detectionRun.findMany({
    where: { user_id: userId, deleted_by_user_at: null },
    orderBy: { started_at: "desc" },
    include: { file: true },
    take: 200,
  });
  return NextResponse.json({
    runs: runs.map((r) => ({
      id: r.id,
      filename: r.file.filename,
      started_at: r.started_at,
      completed_at: r.completed_at,
      status: r.status,
      high_count: r.high_count,
      mid_count: r.mid_count,
      low_count: r.low_count,
    })),
  });
}
```

- [ ] **Step 2: 历史页（Server Component）**

```tsx
// app/(presales)/history/page.tsx
import { auth } from "@/lib/platform/auth";
import { prisma } from "@/lib/platform/db";
import Link from "next/link";
import { redirect } from "next/navigation";
import { HistoryDeleteButton } from "./HistoryDeleteButton";

export default async function HistoryPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const runs = await prisma.detectionRun.findMany({
    where: { user_id: session.user.id, deleted_by_user_at: null },
    orderBy: { started_at: "desc" },
    include: { file: true },
    take: 200,
  });
  return (
    <div className="max-w-5xl mx-auto px-4 py-6">
      <h1 className="text-lg font-medium mb-3">我的检测历史</h1>
      <table className="w-full text-sm">
        <thead className="text-left text-slate-500 border-b">
          <tr><th className="py-2">时间</th><th>文件名</th><th>计数</th><th>状态</th><th>操作</th></tr>
        </thead>
        <tbody>
          {runs.map((r) => (
            <tr key={r.id} className="border-b">
              <td className="py-2">{(r.started_at ?? r.file.uploaded_at).toLocaleString()}</td>
              <td>{r.file.filename}</td>
              <td>高{r.high_count ?? 0} / 中{r.mid_count ?? 0} / 低{r.low_count ?? 0}</td>
              <td>{r.status}</td>
              <td>
                {r.status === "completed" && <Link href={`/runs/${r.id}`} className="text-blue-600 mr-2">查看</Link>}
                <HistoryDeleteButton runId={r.id} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
```

- [ ] **Step 3: HistoryDeleteButton (Client) — 调 DELETE /api/detect/[id]，由 Task 12 实现的软删除路由处理**

```tsx
// app/(presales)/history/HistoryDeleteButton.tsx
"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function HistoryDeleteButton({ runId }: { runId: string }) {
  const r = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      disabled={busy}
      className="text-red-600 text-sm hover:text-red-800"
      onClick={async () => {
        if (!confirm("删除这条检测记录？admin 仍可见。")) return;
        setBusy(true);
        const res = await fetch(`/api/detect/${runId}`, { method: "DELETE", credentials: "include" });
        setBusy(false);
        if (res.ok) r.refresh();
        else alert("删除失败");
      }}
    >删除</button>
  );
}
```

- [ ] **Step 4: commit**

```bash
git add app/\(presales\)/history app/api/history
git commit -m "feat(p4-task11): /history (started_at order, high/mid/low counts, file.filename)"
```

---

### Task 12: 软删除路由 + p4_soft_delete 集成测试

> **Issue 12 fix（方案 a）**: spec §5.4 明确"业务端删除保留 admin 视图"。Task 0 已加 `DetectionRun.deleted_by_user_at` 列；本任务把 P3 已有 `DELETE /api/detect/[id]` 从硬删除改写为软删除。admin 路由默认仍包含已软删除的 run（M1 列表 / 详情）。

**Files:**
- Modify: `app/api/detect/[id]/route.ts`（DELETE 方法）
- Create: `tests/integration/p4_soft_delete.test.ts`

- [ ] **Step 1: 改写 DELETE**

```ts
// app/api/detect/[id]/route.ts （仅 DELETE 部分；P3 已实现 GET，保留）
import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/platform/auth";
import { prisma } from "@/lib/platform/db";

export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const a = await requireUser();
  if (!a.ok) return a.response;
  const { id } = await ctx.params;
  const run = await prisma.detectionRun.findUnique({ where: { id } });
  if (!run) return NextResponse.json({ error: "not found" }, { status: 404 });
  // 仅本人可软删；admin 走管理端路由（如需硬删后续 M8 再加）
  if (run.user_id !== a.session.user.id) return new NextResponse("Forbidden", { status: 403 });
  await prisma.detectionRun.update({
    where: { id },
    data: { deleted_by_user_at: new Date() },
  });
  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 2: 集成测试**

```ts
// tests/integration/p4_soft_delete.test.ts
//   1. user 创 run → DELETE → /api/history 不再可见 → /api/admin/runlogs 仍可见 → admin GET /api/admin/runlogs/[id] 仍 200
//   2. /runs/[id]: owner 软删后 notFound；admin 可看
//   3. 同 run 二次 DELETE 幂等（再次返回 ok）
```

- [ ] **Step 3: commit**

```bash
git add app/api/detect/\[id\]/route.ts tests/integration/p4_soft_delete.test.ts
git commit -m "feat(p4-task12): DELETE /api/detect/[id] becomes soft delete (deleted_by_user_at)"
```

---

## Phase D: 管理端 layout + 入口（Task 13）

### Task 13: app/admin/layout.tsx + AdminTopNav + app/admin/page.tsx

**Files:**
- Create: `app/admin/layout.tsx`、`app/components/admin/AdminTopNav.tsx`、`app/admin/page.tsx`

- [ ] **Step 1: layout（Server Component；middleware 已保证 admin only，再做防御性 helper 调用）**

```tsx
// app/admin/layout.tsx
import { requireAdmin } from "@/lib/platform/auth";
import { redirect } from "next/navigation";
import { AdminTopNav } from "../components/admin/AdminTopNav";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const a = await requireAdmin();
  if (!a.ok) {
    if (a.response.status === 401) redirect("/login");
    redirect("/");
  }
  const session = a.session;
  return (
    <div className="min-h-screen flex flex-col">
      <AdminTopNav userName={session.user.name ?? session.user.email!} />
      <main className="flex-1 bg-slate-50">{children}</main>
    </div>
  );
}
```

- [ ] **Step 2: AdminTopNav（M0-M8 + 退出）**

```tsx
// app/components/admin/AdminTopNav.tsx
"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";

const ITEMS = [
  { href: "/admin",              label: "首页" },
  { href: "/admin/users",        label: "用户" },
  { href: "/admin/runlogs",      label: "日志" },
  { href: "/admin/dictionaries", label: "字典" },
  { href: "/admin/llm",          label: "LLM" },
  { href: "/admin/samples",      label: "样本" },
  { href: "/admin/detectors",    label: "健康度" },
  { href: "/admin/snapshots",    label: "快照（P5）" },
  { href: "/admin/usage",        label: "用量（P5）" },
  { href: "/admin/maintenance",  label: "维护（P5）" },
];

export function AdminTopNav({ userName }: { userName: string }) {
  const pathname = usePathname();
  return (
    <header className="border-b bg-white sticky top-0 z-10">
      <nav className="max-w-7xl mx-auto px-4 h-12 flex items-center gap-1 overflow-x-auto">
        <span className="font-semibold mr-3">doc-scorer · admin</span>
        {ITEMS.map((it) => (
          <Link key={it.href} href={it.href}
                className={`text-sm px-2 py-1 rounded
                  ${pathname === it.href || pathname.startsWith(it.href + "/")
                    ? "bg-slate-100 font-medium" : "text-slate-600 hover:bg-slate-50"}`}>
            {it.label}
          </Link>
        ))}
        <span className="flex-1" />
        <span className="text-xs text-slate-500">{userName}</span>
        <button onClick={() => signOut({ callbackUrl: "/login" })}
                className="text-sm text-slate-600 hover:text-red-600 ml-2">退出</button>
      </nav>
    </header>
  );
}
```

- [ ] **Step 3: app/admin/page.tsx — 概览**

```tsx
// app/admin/page.tsx — 最近 30 天检测次数 / 用户数 / LLM 调用数 / Top 3 hit detectors
import { prisma } from "@/lib/platform/db";

export default async function AdminHome() {
  const since = new Date(Date.now() - 30 * 86400_000);
  const [runs30d, users, llmCalls30d] = await Promise.all([
    prisma.detectionRun.count({ where: { started_at: { gte: since } } }),
    prisma.user.count({ where: { is_active: true } }),
    prisma.lLMCallTrace.count({ where: { called_at: { gte: since } } }),
  ]);
  return (
    <div className="max-w-5xl mx-auto p-6">
      <h1 className="text-lg font-medium mb-4">管理端概览（最近 30 天）</h1>
      <ul className="space-y-2 text-sm">
        <li>检测次数：<b>{runs30d}</b></li>
        <li>活跃用户：<b>{users}</b></li>
        <li>LLM 调用：<b>{llmCalls30d}</b></li>
      </ul>
    </div>
  );
}
```

- [ ] **Step 4: commit**

```bash
git add app/admin app/components/admin/AdminTopNav.tsx
git commit -m "feat(p4-task13): admin layout + top nav + home overview"
```

---

## Phase E: M0 用户管理（Task 14-16）

### Task 14: app/api/admin/users/* — CRUD + reset-password + import-csv

**Files:**
- Create:
  - `app/api/admin/users/route.ts`（GET 列表 + POST 新建）
  - `app/api/admin/users/[id]/route.ts`（GET / PATCH / DELETE）
  - `app/api/admin/users/[id]/reset-password/route.ts`
  - `app/api/admin/users/import-csv/route.ts`
  - `lib/platform/csvParser.ts`(.test.ts)
  - `tests/integration/p4_admin_users.test.ts`

> **Issue 5 fix**: 全部用 Task 0 落地的 `requireAdmin()` helper（不 inline，不假设 P3 导出 helper）。

- [ ] **Step 1: csvParser 平台模块（papaparse；输入 string，输出 `{email, name, role}[]` + 行级错误数组）**

```ts
// lib/platform/csvParser.ts
import Papa from "papaparse";

export interface CsvUserRow { email: string; name: string; role: "presales" | "product" | "admin" }
export interface CsvParseResult { rows: CsvUserRow[]; errors: { line: number; message: string }[] }

export function parseUserCsv(text: string): CsvParseResult {
  const out = Papa.parse<CsvUserRow>(text, { header: true, skipEmptyLines: true });
  const errors: CsvParseResult["errors"] = out.errors.map((e) => ({ line: e.row ?? -1, message: e.message }));
  const rows: CsvUserRow[] = [];
  out.data.forEach((r, i) => {
    if (!r.email || !r.email.includes("@")) errors.push({ line: i + 2, message: "invalid email" });
    else if (!["presales", "product", "admin"].includes(r.role)) errors.push({ line: i + 2, message: "invalid role" });
    else rows.push(r);
  });
  return { rows, errors };
}
```

- [ ] **Step 2: GET 列表 + POST 新建**

```ts
// app/api/admin/users/route.ts
import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/platform/auth";
import { prisma } from "@/lib/platform/db";
import bcrypt from "bcryptjs";

export async function GET() {
  const a = await requireAdmin();
  if (!a.ok) return a.response;
  const users = await prisma.user.findMany({
    select: {
      id: true, email: true, name: true, role: true, is_active: true,
      daily_quota: true, last_login_at: true, created_at: true,
    },
    orderBy: { created_at: "desc" },
  });
  return NextResponse.json({ users });
}

export async function POST(req: NextRequest) {
  const a = await requireAdmin();
  if (!a.ok) return a.response;
  const { email, name, role = "presales", daily_quota = 100, password } = await req.json();
  if (!email) return NextResponse.json({ message: "email required" }, { status: 400 });
  const initial = password || Math.random().toString(36).slice(2, 10);
  const hash = await bcrypt.hash(initial, 10);
  const u = await prisma.user.create({
    data: { email, name, role, daily_quota, password_hash: hash, is_active: true },
  });
  return NextResponse.json({ id: u.id, email: u.email, initial_password: password ? undefined : initial });
}
```

- [ ] **Step 3: PATCH /[id] / DELETE /[id]**

```ts
// app/api/admin/users/[id]/route.ts —— 类似上述，使用 requireAdmin；DELETE 默认软删（is_active=false），?hard=1 走 prisma.user.delete
```

- [ ] **Step 4: reset-password**

```ts
// app/api/admin/users/[id]/reset-password/route.ts —— 生成新随机密码 + bcrypt + 写 password_hash + 返回明文给 admin
```

- [ ] **Step 5: import-csv**

```ts
// app/api/admin/users/import-csv/route.ts —— multipart 接收文件 → parseUserCsv → 逐行 upsert by email → 返回 { created, updated, skipped, errors[] }
```

- [ ] **Step 6: 集成测试**

```ts
// tests/integration/p4_admin_users.test.ts
//   - 非 admin 401/403
//   - admin 创建用户 → 改角色 → 重置密码 → 软删
//   - 导入 CSV 成功 + 含错误行不中断
```

- [ ] **Step 7: commit**

```bash
git add app/api/admin/users lib/platform/csvParser.ts lib/platform/csvParser.test.ts \
        tests/integration/p4_admin_users.test.ts
git commit -m "feat(p4-task14): admin users CRUD + reset password + CSV import (uses requireAdmin)"
```

---

### Task 15: app/admin/users/page.tsx + UserTable

**Files:**
- Create: `app/admin/users/page.tsx`、`app/components/admin/UserTable.tsx`

- [ ] **Step 1: page (Server) 拉初始数据 + 渲染 `<UserTable initial={users} />`**

- [ ] **Step 2: UserTable (Client) — SWR + 操作按钮（改角色、改配额、启用/停用、重置密码、添加用户、批量导入 CSV）**

- [ ] **Step 3: commit**

```bash
git add app/admin/users app/components/admin/UserTable.tsx
git commit -m "feat(p4-task15): /admin/users page (M0)"
```

---

### Task 16: M0 验收

- [ ] 跑 `tests/integration/p4_admin_users.test.ts` 全通过
- [ ] 手测：admin 浏览器创建一个 user → 用 /login 登录成功 → admin 收回该 user (软删) → 该 user 下次访问被 401（is_active=false）

---

## Phase F: M1 日志列表 + 详情 + LLM trace + rerun + diff（Task 17-19）

### Task 17: app/admin/runlogs/page.tsx — 列表 + 筛选 + 折叠区统计

**Files:**
- Create: `app/admin/runlogs/page.tsx`、`app/api/admin/runlogs/stats/route.ts`
- 沿用：P3 已有 `app/api/admin/runlogs/route.ts`、`app/api/admin/runlogs/[id]/route.ts`

- [ ] **Step 1: stats API（30 天检测总数 / 按 provider 分组 token / 按 detector 命中数 / P50 + P95 耗时）**

```ts
// app/api/admin/runlogs/stats/route.ts
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/platform/auth";
import { prisma } from "@/lib/platform/db";

export async function GET() {
  const a = await requireAdmin();
  if (!a.ok) return a.response;

  const since = new Date(Date.now() - 30 * 86400_000);
  const completed = await prisma.detectionRun.findMany({
    where: { status: "completed", started_at: { gte: since }, completed_at: { not: null } },
    select: {
      started_at: true, completed_at: true,
      total_tokens_input: true, total_tokens_output: true,
      detection_report: true,
    },
  });

  const elapsed = completed.map((r) => r.completed_at!.getTime() - r.started_at!.getTime()).sort((a, b) => a - b);
  const p50 = elapsed[Math.floor(elapsed.length * 0.5)] ?? 0;
  const p95 = elapsed[Math.floor(elapsed.length * 0.95)] ?? 0;

  // detector 命中分布：从 detection_report.requirement_groups + global_warnings 统计每个 detector 出现次数
  const hitByDetector: Record<string, number> = {};
  for (const r of completed) {
    const rep = r.detection_report as any;
    if (!rep) continue;
    const all = [
      ...(rep.global_warnings ?? []),
      ...((rep.requirement_groups ?? []).flatMap((g: any) => g.issues ?? [])),
    ];
    for (const i of all) hitByDetector[i.detector] = (hitByDetector[i.detector] ?? 0) + 1;
  }

  return NextResponse.json({
    total_runs_30d: completed.length,
    p50_ms: p50, p95_ms: p95,
    tokens_input_30d: completed.reduce((s, r) => s + (r.total_tokens_input ?? 0), 0),
    tokens_output_30d: completed.reduce((s, r) => s + (r.total_tokens_output ?? 0), 0),
    hit_by_detector: hitByDetector,
  });
}
```

- [ ] **Step 2: page**

  - Region A 筛选条（filename / 日期范围 / user_id）→ 把 querystring 传给 P3 GET /api/admin/runlogs
  - Region B 列表表格：时间 / 用户 / 文件名（来自 `r.file.filename`）/ 高/中/低（`r.high_count`/`r.mid_count`/`r.low_count`）/ 耗时（`r.completed_at - r.started_at`）/ LLM 调用次数（`r.llm_calls`）/ 总 token / 「查看详情」
  - Region C 折叠 stats（来自 stats API）

- [ ] **Step 3: 「导出 CSV」按钮（前端把当前列表序列化为 CSV blob 下载，无需后端）**

- [ ] **Step 4: commit**

```bash
git add app/admin/runlogs/page.tsx app/api/admin/runlogs/stats
git commit -m "feat(p4-task17): /admin/runlogs list + filters + stats (snake_case fields)"
```

---

### Task 18: app/admin/runlogs/[id]/page.tsx — 详情 + LLM trace + rerun + diff

**Files:**
- Create:
  - `app/admin/runlogs/[id]/page.tsx`
  - `app/components/admin/LLMTraceList.tsx`
  - `app/api/runs/[id]/rerun/route.ts`
  - `app/api/runs/[id]/diff/route.ts`
  - `lib/domain/runs/diff.ts`(.test.ts)

> **Issue 6 fix**: rerun 不使用 `{storage}` 直接 import，不使用 `detectionQueue`。重写为：用 P3 的 `getStorage()` / `ensureQueue()` 工厂；**不读 buffer 重传**，而是复用原 `file_id`，新建 `DetectionRun` 后 enqueue `{runId, userId, fileId}`。
> **Issue 4 fix**: rerun 不写 `parent_run_id`（DetectionRun schema 无此列）；本任务**砍掉 v1.0 的 "rerun records parent" 特性**，diff 改为基于「同 user_id + 同 file_id」配对最近一次 completed run（已天然形成 rerun 链路）。

- [ ] **Step 1: lib/domain/runs/diff.ts —— 同 file 两次 run 按 `issue.id` 配对**

```ts
// lib/domain/runs/diff.ts
import type { DetectionReport, Issue } from "@/lib/domain/types";

export interface ReportDiff {
  added: Issue[];
  removed: Issue[];
  unchanged: Issue[];
  changed: { from: Issue; to: Issue }[];
}

function flatten(r: DetectionReport): Issue[] {
  return [...r.global_warnings, ...r.requirement_groups.flatMap((g) => g.issues)];
}

export function diffReports(prev: DetectionReport, next: DetectionReport): ReportDiff {
  const prevMap = new Map(flatten(prev).map((i) => [i.id, i]));
  const nextMap = new Map(flatten(next).map((i) => [i.id, i]));
  const added: Issue[] = [], removed: Issue[] = [], unchanged: Issue[] = [];
  const changed: ReportDiff["changed"] = [];
  for (const [id, n] of nextMap) {
    const p = prevMap.get(id);
    if (!p) added.push(n);
    else if (p.message !== n.message || p.severity !== n.severity) changed.push({ from: p, to: n });
    else unchanged.push(n);
  }
  for (const [id, p] of prevMap) if (!nextMap.has(id)) removed.push(p);
  return { added, removed, unchanged, changed };
}
```

`lib/domain/runs/diff.test.ts`：覆盖 (a) 全新 next → all added (b) message 变 → changed (c) severity 变 → changed (d) 完全相同 → unchanged。

- [ ] **Step 2: rerun API（修复 Issue 6）**

```ts
// app/api/runs/[id]/rerun/route.ts
import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/platform/auth";
import { prisma } from "@/lib/platform/db";
import { ensureQueue } from "@/lib/platform/queueBootstrap";

export async function POST(_: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const a = await requireAdmin();
  if (!a.ok) return a.response;
  const { id } = await ctx.params;

  const orig = await prisma.detectionRun.findUnique({
    where: { id },
    include: { file: true },
  });
  if (!orig) return NextResponse.json({ message: "not found" }, { status: 404 });

  // 复用原 file_id（无需读 buffer 重传，文件还在 storage 里）
  const newRun = await prisma.detectionRun.create({
    data: {
      user_id: orig.user_id,
      file_id: orig.file_id,
      status: "queued",
    },
  });
  const queue = ensureQueue();
  await queue.enqueue({ runId: newRun.id, userId: orig.user_id, fileId: orig.file_id });

  return NextResponse.json({ runId: newRun.id });
}
```

- [ ] **Step 3: diff API（GET /api/runs/[id]/diff?against=<prevRunId>，默认 against = 同 user_id + 同 file_id 的上一次 completed run）**

```ts
// app/api/runs/[id]/diff/route.ts
import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/platform/auth";
import { prisma } from "@/lib/platform/db";
import { diffReports } from "@/lib/domain/runs/diff";

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const a = await requireAdmin();
  if (!a.ok) return a.response;
  const { id } = await ctx.params;
  const sp = req.nextUrl.searchParams;

  const cur = await prisma.detectionRun.findUnique({ where: { id } });
  if (!cur) return NextResponse.json({ message: "not found" }, { status: 404 });

  let prev = null;
  const againstId = sp.get("against");
  if (againstId) {
    prev = await prisma.detectionRun.findUnique({ where: { id: againstId } });
  } else {
    prev = await prisma.detectionRun.findFirst({
      where: {
        user_id: cur.user_id,
        file_id: cur.file_id,
        status: "completed",
        completed_at: { not: null, lt: cur.completed_at ?? new Date() },
      },
      orderBy: { completed_at: "desc" },
    });
  }
  if (!prev || !prev.detection_report || !cur.detection_report) {
    return NextResponse.json({ diff: null, against: null });
  }
  const diff = diffReports(prev.detection_report as any, cur.detection_report as any);
  return NextResponse.json({ diff, against: { id: prev.id, completed_at: prev.completed_at } });
}
```

- [ ] **Step 4: 详情页**（用真实字段名：`run.file.filename`、`run.detection_report`、`run.llm_traces`；耗时 `(completed_at - started_at).getTime()`）

```tsx
// app/admin/runlogs/[id]/page.tsx
import { requireAdmin } from "@/lib/platform/auth";
import { prisma } from "@/lib/platform/db";
import { redirect, notFound } from "next/navigation";
import { DetectionReportView } from "@/app/components/DetectionReportView";
import { LLMTraceList } from "@/app/components/admin/LLMTraceList";

export default async function AdminRunlogDetail({ params }: { params: Promise<{ id: string }> }) {
  const a = await requireAdmin();
  if (!a.ok) {
    if (a.response.status === 401) redirect("/login");
    redirect("/");
  }
  const { id } = await params;
  const run = await prisma.detectionRun.findUnique({
    where: { id },
    include: {
      file: true,
      user: { select: { email: true, name: true, role: true } },
      llm_traces: { orderBy: { called_at: "asc" } },
      feedbacks: true,
    },
  });
  if (!run) notFound();
  const elapsedMs =
    run.completed_at && run.started_at
      ? run.completed_at.getTime() - run.started_at.getTime()
      : 0;

  return (
    <div className="max-w-6xl mx-auto p-6 space-y-4">
      <header className="flex items-center gap-3">
        <h1 className="text-lg font-medium">{run.file.filename}</h1>
        <span className="text-xs text-slate-500">{run.user.email}</span>
        <span className="ml-auto text-xs text-slate-500">{run.status}</span>
      </header>

      {/* rerun + diff 工具栏（client component 调 /api/runs/[id]/rerun + /api/runs/[id]/diff） */}
      {/* ... */}

      {run.status === "completed" && run.detection_report && (
        <DetectionReportView
          report={run.detection_report as any}
          filename={run.file.filename}
          completedAt={run.completed_at!}
          elapsedMs={elapsedMs}
          onMarkFalsePositive={() => { /* admin 视图：不做误报反馈 */ }}
        />
      )}

      {run.status === "failed" && (
        <p className="text-red-700 text-sm">失败：{run.error_message}</p>
      )}

      <LLMTraceList traces={run.llm_traces} />
    </div>
  );
}
```

- [ ] **Step 5: 调用 frontend-design skill**：Invoke `superpowers-systems-design:frontend-design` skill with visual companion for page `/admin/runlogs/[id]`. Iterate until user approval. Commit final visual design.

  - skill 输入：信息密度高的详情页 mockup（B/C/D 三区 + LLMTraceList + rerun/diff 工具栏）
  - 关注点：四象限信息层级 / 长 prompt 折叠 / token 成本可视化

- [ ] **Step 6: commit**

```bash
git add app/admin/runlogs/\[id\] app/components/admin/LLMTraceList.tsx \
        app/api/runs/\[id\]/rerun/route.ts app/api/runs/\[id\]/diff/route.ts \
        lib/domain/runs/diff.ts lib/domain/runs/diff.test.ts
git commit -m "feat(p4-task18): runlog detail with LLM trace + rerun (file_id reuse) + diff"
git commit -m "style(p4-task18): finalize runlog detail visual via frontend-design skill" --allow-empty
```

---

### Task 19: M1 集成测试

**Files:**
- Create: `tests/integration/p4_runlog_detail.test.ts`

- [ ] **Step 1: 测：**
  - admin 看到他人 run 详情
  - rerun 创建新 DetectionRun + 入队（mock queue 收到 `{runId, userId, fileId}` 三参数）
  - rerun 不写 parent_run_id（无此列）
  - diff 基于同 user_id + 同 file_id 的上一次 completed → added/removed/unchanged 分类正确
  - 非 admin 调 rerun → 403

```bash
git add tests/integration/p4_runlog_detail.test.ts
git commit -m "test(p4-task19): runlog detail rerun + diff integration"
```

---

## Phase G: M2 字典维护（Task 20-21）

### Task 20: app/api/admin/dictionaries/* — CRUD + invalidate

**Files:**
- Create:
  - `app/api/admin/dictionaries/route.ts`（GET 全部 6 个 detector 字典）
  - `app/api/admin/dictionaries/[detectorId]/route.ts`（GET 单 / PUT 整个字典对象）
  - `app/api/admin/dictionaries/[detectorId]/reset/route.ts`（POST 恢复代码默认值）
  - `tests/integration/p4_admin_dict.test.ts`

> **Issue 7 fix**:
> - `ALLOWED` 必须用 spec §4.1 的完整 detector ID（snake_case）：`D2_term_drift` / `D4_vague_word` / `D5_boundary_handling` / `D6_device_spec` / `D7_platform_consistency` / `D10_empty_reason`
> - 查找用 `findFirst({where:{detector_id, name}})`，对应 `Dictionary.@@unique([detector_id, name])`
> - `DictionaryHistory.create` 用真实列名 `dictionary_id` / `version` / `content` / `diff` (required) / `changed_by` / `changed_at`
> - `Dictionary.upsert` 用真实列名 `updated_by`（**不是 `edited_by`**）

- [ ] **Step 1: GET 全部字典（6 个 detector）**

```ts
// app/api/admin/dictionaries/route.ts
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/platform/auth";
import { prisma } from "@/lib/platform/db";

const ALLOWED_DETECTOR_IDS = [
  "D2_term_drift",
  "D4_vague_word",
  "D5_boundary_handling",
  "D6_device_spec",
  "D7_platform_consistency",
  "D10_empty_reason",
] as const;

export async function GET() {
  const a = await requireAdmin();
  if (!a.ok) return a.response;
  const rows = await prisma.dictionary.findMany({
    where: { detector_id: { in: ALLOWED_DETECTOR_IDS as any } },
    orderBy: [{ detector_id: "asc" }, { name: "asc" }],
  });
  return NextResponse.json({ dictionaries: rows });
}
```

- [ ] **Step 2: PUT [detectorId]（事务内：写 history + upsert + invalidate）**

```ts
// app/api/admin/dictionaries/[detectorId]/route.ts
import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/platform/auth";
import { prisma } from "@/lib/platform/db";
import { configStore } from "@/lib/platform/configStore";

const ALLOWED = new Set([
  "D2_term_drift",
  "D4_vague_word",
  "D5_boundary_handling",
  "D6_device_spec",
  "D7_platform_consistency",
  "D10_empty_reason",
]);

/**
 * Body schema:
 * {
 *   name: string;        // 字典名（同一 detector 可有多个 name，参见 D5 三套关键词）
 *   content: any;        // 字典内容（数组 / 对象，detector-specific）
 * }
 */
export async function PUT(req: NextRequest, ctx: { params: Promise<{ detectorId: string }> }) {
  const a = await requireAdmin();
  if (!a.ok) return a.response;
  const { detectorId } = await ctx.params;
  if (!ALLOWED.has(detectorId)) {
    return NextResponse.json({ message: "detector not editable in M2 (D1/D3 excluded by spec §4.2.1)" }, { status: 400 });
  }

  const { name, content } = (await req.json()) as { name: string; content: unknown };
  if (!name || content === undefined) {
    return NextResponse.json({ message: "name + content required" }, { status: 400 });
  }

  await prisma.$transaction(async (tx) => {
    // 复合唯一 [detector_id, name]
    const cur = await tx.dictionary.findFirst({ where: { detector_id: detectorId, name } });
    const nextVersion = (cur?.version ?? 0) + 1;
    const prevContent = cur?.content ?? {};

    // 计算 diff（朴素 JSON shallow diff，足够审计用途；高级 diff 可后续替换）
    const diffPayload = computeShallowDiff(prevContent, content);

    if (cur) {
      await tx.dictionaryHistory.create({
        data: {
          dictionary_id: cur.id,
          version: cur.version,        // 历史记录的是即将被覆盖的旧版本号
          content: cur.content as any,
          diff: diffPayload as any,
          changed_by: a.session.user.id,
        },
      });
      await tx.dictionary.update({
        where: { id: cur.id },
        data: { content: content as any, version: nextVersion, updated_by: a.session.user.id },
      });
    } else {
      // 首次创建：history 也写一行（diff 标 "initial"），便于审计
      const created = await tx.dictionary.create({
        data: {
          detector_id: detectorId,
          name,
          content: content as any,
          version: 1,
          updated_by: a.session.user.id,
        },
      });
      await tx.dictionaryHistory.create({
        data: {
          dictionary_id: created.id,
          version: 0,
          content: {},
          diff: { kind: "initial", added: content } as any,
          changed_by: a.session.user.id,
        },
      });
    }
  });

  configStore.invalidate(detectorId);
  return NextResponse.json({ ok: true });
}

function computeShallowDiff(prev: unknown, next: unknown): { added?: unknown; removed?: unknown; replaced?: unknown } {
  // 数组 diff：返回 added / removed
  if (Array.isArray(prev) && Array.isArray(next)) {
    const prevSet = new Set(prev.map((x) => JSON.stringify(x)));
    const nextSet = new Set(next.map((x) => JSON.stringify(x)));
    const added = next.filter((x) => !prevSet.has(JSON.stringify(x)));
    const removed = prev.filter((x) => !nextSet.has(JSON.stringify(x)));
    return { added, removed };
  }
  // 对象 / 标量：直接 replaced
  return { replaced: { from: prev, to: next } };
}
```

- [ ] **Step 3: GET 单 detector + reset 路由**

```ts
// app/api/admin/dictionaries/[detectorId]/route.ts —— GET 返回该 detector 的所有 (name, content) 行
// app/api/admin/dictionaries/[detectorId]/reset/route.ts —— POST：从 configStore.getDefaults(detectorId) 拿代码默认值，
//   走与 PUT 相同的事务逻辑写入（保证 history 留痕），返回 ok
```

- [ ] **Step 4: 集成测试**

```ts
// tests/integration/p4_admin_dict.test.ts
//   - PUT D4_vague_word 写入 → configStore.get("D4_vague_word") 立即返回新值
//   - PUT D1_numeric_consistency → 400（不可编辑）
//   - PUT D3_closed_loop → 400（同上）
//   - 写入失败时事务回滚（mock prisma.dictionary.update throw → 历史也回滚）
//   - 跨请求验证：先 PUT D4 含新词「合理优化」 → 业务端 detect 接口跑预设文本 → issues 中能命中该新词
//   - DictionaryHistory.dictionary_id / changed_by / diff 三列被正确写入
```

- [ ] **Step 5: commit**

```bash
git add app/api/admin/dictionaries tests/integration/p4_admin_dict.test.ts
git commit -m "feat(p4-task20): admin dictionaries API (full snake_case detector_ids, real schema columns)"
```

---

### Task 21: app/admin/dictionaries/page.tsx + DictionaryTabsEditor

**Files:**
- Create: `app/admin/dictionaries/page.tsx`、`app/components/admin/DictionaryTabsEditor.tsx`(.test.tsx)

- [ ] **Step 1: DictionaryTabsEditor — 6 个 tab**（**不含 D1 / D3**，spec §4.2.1 例外条款）
  - **D4_vague_word**：单列字符串数组
  - **D5_boundary_handling**：三个子列表（`empty_data_keywords` / `failure_keywords` / `concurrency_keywords`）+ 三个动词列表（`read_verbs` / `write_verbs` / `multiuser_indicators`）
  - **D6_device_spec**：`device_keywords` + `model_patterns`（保存前 try `new RegExp()` 校验）
  - **D7_platform_consistency**：二级表（关键词 → expected_platform 枚举）
  - **D10_empty_reason**：`blacklist_phrases` + `min_reason_length` + `min_residual_length`
  - **D2_term_drift**：二级表（`synonym_pairs[]` + `noise_blacklist[]`）

- [ ] **Step 2: 通用操作**
  - 「重置为代码默认值」（POST `/api/admin/dictionaries/[detectorId]/reset`）
  - 保存按钮：PUT 整个字典 → 成功 toast「下次检测立即生效」

- [ ] **Step 3: header 提示**：`<p className="text-xs">D1 与 D3 不在 M2 暴露（详见 spec §4.2.1 例外）</p>`

- [ ] **Step 4: 调用 frontend-design skill**：Invoke `superpowers-systems-design:frontend-design` skill with visual companion for page `/admin/dictionaries`. Iterate until user approval. Commit final visual design.

  - 重点 UX：tab 切换 / 二级表的增删改 inline 编辑模式 / 重置按钮的二次确认 / 「未保存改动」徽章

- [ ] **Step 5: commit**

```bash
git add app/admin/dictionaries app/components/admin/DictionaryTabsEditor.tsx app/components/admin/DictionaryTabsEditor.test.tsx
git commit -m "feat(p4-task21): /admin/dictionaries 6-tab editor (D1/D3 excluded)"
git commit -m "style(p4-task21): finalize dictionaries visual via frontend-design skill" --allow-empty
```

---

## Phase H: M3 LLM 配置（Task 22-23）

### Task 22: app/api/admin/llm/* — 含 active 切换事务

**Files:**
- Create:
  - `app/api/admin/llm/route.ts`（GET 列表 / POST 新建）
  - `app/api/admin/llm/[id]/route.ts`（GET / PATCH / DELETE）
  - `app/api/admin/llm/[id]/test/route.ts`（POST 测试连接）
  - `app/api/admin/llm/[id]/activate/route.ts`（POST 激活，事务）
  - `tests/integration/p4_admin_llm.test.ts`

> **Issue 8 fix**: 全部用 P3 别名 `prisma`，模型访问写 `prisma.lLMConfig`（Prisma 自动按 PascalCase → camelCase 生成；P3 已经在用 `prisma.lLMConfig` 不存在则用 `prisma.lLMConfig`，本任务**不引入第二个别名 `db`**，沿用 P3 一致的 `prisma`）。

- [ ] **Step 1: activate POST — 事务内把其他全部 is_active=false 后激活当前 id**

```ts
// app/api/admin/llm/[id]/activate/route.ts
import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/platform/auth";
import { prisma } from "@/lib/platform/db";

export async function POST(_: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const a = await requireAdmin();
  if (!a.ok) return a.response;
  const { id } = await ctx.params;

  await prisma.$transaction([
    prisma.lLMConfig.updateMany({ where: { is_active: true }, data: { is_active: false } }),
    prisma.lLMConfig.update({ where: { id }, data: { is_active: true, updated_by: a.session.user.id } }),
  ]);
  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 2: 其他路由（POST 新建 / PATCH 改字段 / DELETE / test 连接）**

  - 测试连接：用 P3 `lib/platform/llm.ts` 的 `createLLMFromActiveConfig` 模式，构造临时 LLMClient 发一次极短 ping prompt（max_tokens=10）

- [ ] **Step 3: 集成测试**

```ts
// tests/integration/p4_admin_llm.test.ts
//   - 并发 Promise.all([activate(a), activate(b)]) 后唯一 is_active=true
//   - 非 admin 403
//   - 测试连接失败（mock LLM throw）→ 返回 502
```

```bash
git add app/api/admin/llm tests/integration/p4_admin_llm.test.ts
git commit -m "feat(p4-task22): admin LLM API with active toggle in transaction (uses prisma alias)"
```

---

### Task 23: app/admin/llm/page.tsx + 配额子页 + LLMConfigForm

**Files:**
- Create: `app/admin/llm/page.tsx`、`app/components/admin/LLMConfigForm.tsx`、`app/admin/llm/quotas/page.tsx`

- [ ] **Step 1: LLMConfigForm（Provider 下拉 + API Key 密文 + Base URL + Model + 温度 + 超时 + 重试 + 测试连接 + 保存 + 激活）**

- [ ] **Step 2: 配额管理子页（按用户列表，每行显示 daily_quota，inline 编辑 → PATCH /api/admin/users/[id]）**

- [ ] **Step 3: commit**

```bash
git add app/admin/llm app/components/admin/LLMConfigForm.tsx
git commit -m "feat(p4-task23): /admin/llm + per-user quota subpage"
```

---

## Phase I: M4 样本库 + 回归（Task 24-26）

### Task 24: prisma/schema.prisma 增 RegressionRun + lib/domain/samples/regressionRunner.ts

**Files:**
- Modify: `prisma/schema.prisma`（追加 RegressionRun）
- Create:
  - `prisma/migrations/{ts}_p4_regression_run/migration.sql`（**显式生成步骤**）
  - `lib/domain/samples/regressionRunner.ts`(.test.ts)

> **Issue 9 fix**: 显式 `npx prisma migrate dev --name p4_regression_run` + `npx prisma generate`。
> **Issue 10 fix**: `expected_issues` 用 spec §9.4 的真实 schema：`min_issues_must_hit[].detector` + `[].evidence_substring` + 可选 `[].affected_seq`（**不是 `detector_id` / `pattern`**）。

- [ ] **Step 1: schema 增 RegressionRun**

```prisma
model RegressionRun {
  id             String   @id @default(cuid())
  started_by     String
  started_at     DateTime @default(now())
  finished_at    DateTime?
  results        Json     // RegressionResult[] 数组（结构见 regressionRunner.ts）
  dict_versions  Json     // 当时各 detector 字典版本号 { D2_term_drift: 3, D4_vague_word: 7, ... }
  llm_config_id  String?  // 当时 active LLMConfig.id（可空，便于历史追溯）
}
```

- [ ] **Step 2: 跑 migration（必须显式两步）**

```bash
npx prisma migrate dev --name p4_regression_run
npx prisma generate
```
Expected: 创建 `prisma/migrations/<ts>_p4_regression_run/migration.sql`，prisma client 类型重新生成（`prisma.regressionRun.*` 可用）。

- [ ] **Step 3: regressionRunner（按 spec §9.4 真实格式）**

```ts
// lib/domain/samples/regressionRunner.ts
import type { Issue, DetectorId } from "@/lib/domain/types";

export interface ExpectedSpec {
  sample: string;
  version: string;
  established_at: string;
  established_by: string;
  min_issues_must_hit?: { detector: DetectorId; affected_seq?: number; evidence_substring?: string }[];
  must_not_hit?: { detector: DetectorId; affected_seq?: number; evidence_substring?: string; reason?: string }[];
  tolerable_total_range?: [number, number];
}

export interface SampleSpec {
  id: string;
  filename: string;
  buffer: Buffer;
  expected: ExpectedSpec;
}

export interface RegressionResult {
  sample_id: string;
  expected_must_hit_count: number;
  actual_total_count: number;
  matched: number;
  missed: { detector: string; affected_seq?: number; evidence_substring?: string }[];
  false_positive: { detector: string; affected_seq?: number; evidence_substring?: string }[];
  status: "pass" | "warn_missed" | "warn_fp" | "fail";
  total_in_tolerable_range: boolean | null;
}

export async function runRegression(
  samples: SampleSpec[],
  detect: (buf: Buffer, filename: string) => Promise<Issue[]>,
): Promise<RegressionResult[]> {
  const results: RegressionResult[] = [];
  for (const s of samples) {
    const issues = await detect(s.buffer, s.filename);
    const must = s.expected.min_issues_must_hit ?? [];
    const not = s.expected.must_not_hit ?? [];

    const matchOne = (
      target: { detector: string; affected_seq?: number; evidence_substring?: string },
    ): boolean =>
      issues.some(
        (i) =>
          i.detector === target.detector &&
          (target.affected_seq === undefined || i.affected_seqs.includes(target.affected_seq)) &&
          (!target.evidence_substring || i.evidence.includes(target.evidence_substring)),
      );

    const missed = must.filter((m) => !matchOne(m));
    const fp = not.filter((n) => matchOne(n));
    const matched = must.length - missed.length;

    let total_in_tolerable_range: boolean | null = null;
    if (s.expected.tolerable_total_range) {
      const [lo, hi] = s.expected.tolerable_total_range;
      total_in_tolerable_range = issues.length >= lo && issues.length <= hi;
    }

    let status: RegressionResult["status"] = "pass";
    if (missed.length > 0 && fp.length > 0) status = "fail";
    else if (missed.length > 0) status = "warn_missed";
    else if (fp.length > 0) status = "warn_fp";

    results.push({
      sample_id: s.id,
      expected_must_hit_count: must.length,
      actual_total_count: issues.length,
      matched,
      missed,
      false_positive: fp,
      status,
      total_in_tolerable_range,
    });
  }
  return results;
}
```

- [ ] **Step 4: 单测**（覆盖 `evidence_substring` 命中 / `affected_seq` 命中 / `must_not_hit` 命中触发 fp / `tolerable_total_range` 校验）+ commit

```bash
git add prisma/schema.prisma "prisma/migrations/*_p4_regression_run/" \
        lib/domain/samples/regressionRunner.ts lib/domain/samples/regressionRunner.test.ts
git commit -m "feat(p4-task24): RegressionRun schema (with migration) + regressionRunner (spec §9.4 format)"
```

---

### Task 25: scripts/runRegression.ts + app/api/admin/samples/run-regression/route.ts

**Files:**
- Create:
  - `scripts/runRegression.ts`（命令行入口）
  - `app/api/admin/samples/route.ts`（GET 列表 / POST 新增样本 + expected_issues）
  - `app/api/admin/samples/[id]/route.ts`（GET / PATCH / DELETE）
  - `app/api/admin/samples/run-regression/route.ts`（POST 触发后台 job）
  - `app/api/admin/samples/regressions/[id]/route.ts`（GET 单次回归结果）

> **Issue 10 fix（继续）**: 「将当前结果设为基线」时写回的 expected_issues 也用 spec §9.4 schema (`{detector, affected_seq?, evidence_substring?}`)，**不是 v1.0 的 `{detector_id, pattern}`**。

- [ ] **Step 1: scripts/runRegression.ts —— 读 SAMPLES_DIR 下所有样本 + `*.expected.json`（按 spec §9.4 schema）+ 跑 detect → 写 RegressionRun**

```ts
// scripts/runRegression.ts
// 用法：tsx scripts/runRegression.ts
// 读 process.env.SAMPLES_DIR / 默认 ./samples
// 对每个 sample 读 ../expected/<basename>.expected.json
// 调 runRegression() → 写 prisma.regressionRun.create({ results, dict_versions, llm_config_id })
// 进程退出码：所有 status=pass → 0；任意 fail → 1；只有 warn → 2
```

- [ ] **Step 2: API run-regression —— `child_process.spawn` 异步起子进程，返回 RegressionRun.id；前端轮询 `/api/admin/samples/regressions/[id]` 直到 finished_at 非空**

- [ ] **Step 3: 「将当前结果设为基线」** —— 把 `results[].matched` + `results[].actual_total_count` 信息回写至 sample.expected_issues：
  - 取本次 run 实际命中的 (detector, affected_seq, evidence_substring) 列表 → 写入 `min_issues_must_hit`
  - `tolerable_total_range` 写为 `[actual - 2, actual + 2]`

- [ ] **Step 4: commit**

```bash
git add scripts/runRegression.ts app/api/admin/samples
git commit -m "feat(p4-task25): samples API + run-regression background job + baseline writeback (spec §9.4)"
```

---

### Task 26: app/admin/samples/page.tsx + SampleRegressionTable

**Files:**
- Create: `app/admin/samples/page.tsx`、`app/components/admin/SampleRegressionTable.tsx`

- [ ] **Step 1: page —— 列出样本 + 上传（multipart）+ 编辑 expected_issues 弹窗（按 spec §9.4 schema 校验）+ 「跑全部」按钮**

- [ ] **Step 2: SampleRegressionTable —— 列：样本 / 期望 / 实际 / 匹配 / 漏报 / 误报 / 状态（含 emoji）**

- [ ] **Step 3: 「diff 上次回归运行」** —— 对比当前 vs `prisma.regressionRun.findMany({ orderBy: { started_at: "desc" }, take: 2 })` 倒数第二条

- [ ] **Step 4: commit**

```bash
git add app/admin/samples app/components/admin/SampleRegressionTable.tsx
git commit -m "feat(p4-task26): /admin/samples + run-regression UI"
```

---

## Phase J: M5 健康度（Task 27-28）

### Task 27: lib/domain/detectors/health.ts + app/api/admin/detectors/health/route.ts

**Files:**
- Create:
  - `lib/domain/detectors/health.ts`(.test.ts)
  - `app/api/admin/detectors/health/route.ts`

- [ ] **Step 1: health.ts 计算函数（纯函数）**

```ts
// lib/domain/detectors/health.ts
import type { DetectionRun, IssueFeedback, RegressionRun, Dictionary } from "@prisma/client";
import type { DetectorId } from "@/lib/domain/types";

export interface DetectorHealthRow {
  detector_id: DetectorId;
  total_runs: number;
  total_issues: number;
  avg_issues_per_run: number;
  real_hit_rate: number;
  regression_hit_rate: number | null;
  fp_count: number;
  dict_version: number | null;
}

export function computeHealth(input: {
  runs30d: Pick<DetectionRun, "id" | "detection_report">[];
  feedback: Pick<IssueFeedback, "issue_id" | "is_false_positive">[];
  latestRegression: RegressionRun | null;
  dictionaries: Pick<Dictionary, "detector_id" | "version">[];
  detectorIds: DetectorId[];
}): DetectorHealthRow[] {
  // 实施时：
  // - 遍历 runs30d 中每个 run 的 detection_report.global_warnings + requirement_groups[].issues 统计每个 detector 的 issue 数
  // - real_hit_rate = (含至少 1 条该 detector issue 的 run 数) / runs30d.length
  // - regression_hit_rate = latestRegression.results 中按 detector 聚合的 matched / expected_must_hit_count
  // - fp_count = feedback 中 is_false_positive=true 的 issue.id 解析出 detector 后聚合（issue.id 形如 "D4_vague_word_3_1"）
  // - dict_version = dictionaries 中按 detector_id 取最大 version
  return [/* ... */] as DetectorHealthRow[];
}
```

- [ ] **Step 2: API 聚合 — 拉数据丢给 computeHealth**

```ts
// app/api/admin/detectors/health/route.ts
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/platform/auth";
import { prisma } from "@/lib/platform/db";
import { computeHealth } from "@/lib/domain/detectors/health";

const ALL_DETECTORS = [
  "D1_numeric_consistency", "D2_term_drift", "D3_closed_loop",
  "D4_vague_word", "D5_boundary_handling", "D6_device_spec",
  "D7_platform_consistency", "D10_empty_reason",
] as const;

export async function GET() {
  const a = await requireAdmin();
  if (!a.ok) return a.response;
  const since = new Date(Date.now() - 30 * 86400_000);
  const [runs30d, feedback, latestRegression, dictionaries] = await Promise.all([
    prisma.detectionRun.findMany({
      where: { status: "completed", started_at: { gte: since } },
      select: { id: true, detection_report: true },
    }),
    prisma.issueFeedback.findMany({ select: { issue_id: true, is_false_positive: true } }),
    prisma.regressionRun.findFirst({ orderBy: { started_at: "desc" } }),
    prisma.dictionary.findMany({ select: { detector_id: true, version: true } }),
  ]);
  return NextResponse.json({
    rows: computeHealth({
      runs30d, feedback, latestRegression, dictionaries,
      detectorIds: ALL_DETECTORS as any,
    }),
  });
}
```

- [ ] **Step 3: 单测 + 集成测试 + commit**

```bash
git add lib/domain/detectors/health.ts lib/domain/detectors/health.test.ts \
        app/api/admin/detectors/health
git commit -m "feat(p4-task27): detector health aggregation API (M5)"
```

---

### Task 28: app/admin/detectors/page.tsx + DetectorHealthTable + drill-down + 角色聚合

**Files:**
- Create:
  - `app/admin/detectors/page.tsx`
  - `app/admin/detectors/[id]/page.tsx`（drill-down）
  - `app/components/admin/DetectorHealthTable.tsx`

- [ ] **Step 1: 主表格（8 行 detector × 7 列指标 + 字典版本号）**

- [ ] **Step 2: drill-down `[id]` —— 历史命中分布柱图（用 SVG 自绘）+ 该 detector 上反复被标误报的 issue 列表（按 fp_count desc）**

- [ ] **Step 3: 「按角色聚合」开关 —— 重新拉 health API + role=presales|product|admin 过滤 runs**

- [ ] **Step 4: commit**

```bash
git add app/admin/detectors app/components/admin/DetectorHealthTable.tsx
git commit -m "feat(p4-task28): /admin/detectors health table + drill-down + role view"
```

---

## Phase K: 端到端验收（Task 29-30）

### Task 29: tests/integration/p4_business_e2e.test.ts — 业务端完整链路

**Files:**
- Create: `tests/integration/p4_business_e2e.test.ts`

- [ ] **Step 1: 用 supertest + Next 测试 server 跑：**
  1. POST /api/auth/callback/credentials 登录普通 user
  2. POST /api/detect 上传国电南瑞样本
  3. 轮询 /api/detect/[id] 直到 status=completed
  4. GET /api/detect/[id]/download 拿到 JSON（验证 `global_warnings` / `requirement_groups` 字段名）
  5. POST /api/detect/[id]/feedback body `{issue_id, is_false_positive: true}`（**P3 已实现的路径**）
  6. GET /api/history 看到该 run（`high_count`/`mid_count`/`low_count` 字段非 null）
  7. DELETE /api/detect/[id]（软删——`deleted_by_user_at` 被写入）
  8. GET /api/history 不再看到（已软删）
  9. admin 登录 → GET /api/admin/runlogs 仍然能看到该 run（spec §5.4）

- [ ] **Step 2: 跑通 + commit**

```bash
npx vitest run tests/integration/p4_business_e2e.test.ts
git add tests/integration/p4_business_e2e.test.ts
git commit -m "test(p4-task29): business end-to-end (P3 feedback API + soft delete + admin still sees)"
```

---

### Task 30: P4 最终回归 + tag

**Files:**
- Modify: `README.md`

- [ ] **Step 1: README 增"业务端使用 / 管理端模块"一节**

- [ ] **Step 2: 跑全部测试 + ESLint + tsc + Next build**

```bash
npx vitest run
npx eslint app lib --ext .ts,.tsx
npx tsc --noEmit
npm run build
```
Expected: 全绿。

- [ ] **Step 3: 手测验收清单**

  - [ ] presales 用户：上传 docx → 看到阶段进度依次推进 → 看到 DetectionReport（B+C+D 三区） → 排序正确（high → mid → low）→ 点「这是误报」成功（admin 在 M5 看到 fp_count++）
  - [ ] presales 用户：刷新主页 → /history 看到刚才的检测 → 点「查看」→ /runs/[id] 显示同样报告（持久 URL）
  - [ ] presales 用户：/history 删除一条 → 自己看不到 → 但 admin /admin/runlogs 仍可见（spec §5.4）
  - [ ] admin：M0 创建一个 user → 该 user 能登录
  - [ ] admin：M1 列表筛选 + 全局统计折叠区可见 + P95 数值合理 + 详情页 LLM trace 展示完整
  - [ ] admin：M1 详情「重新跑一次」 → 创建新 DetectionRun（复用 file_id）+ 入队 → 完成后「diff 上一次」分类正确（added/removed/unchanged）
  - [ ] admin：M2 字典编辑 D4_vague_word 加一条 → 保存 → 立即用 /api/detect 跑预设文本 → 命中新字典词
  - [ ] admin：M2 仅 6 个 tab（D1_numeric_consistency / D3_closed_loop 不在）
  - [ ] admin：M3 添加新 LLM config + 激活 → 全表唯一 is_active=true
  - [ ] admin：M4 「跑全部样本」 → RegressionRun 写入 → status=pass 或 warn_missed → 「设为基线」生效
  - [ ] admin：M5 8 个 detector 的 hit_rate 数字与 M1 列表 detector 命中数排行一致
  - [ ] 视觉：主页 / M1 详情 / M2 字典三页通过 frontend-design skill 走完一轮且 commit 上有 `style(p4-task*)`
  - [ ] 非 admin 访问 /admin/* → 重定向到 /

- [ ] **Step 4: 打 tag**

```bash
git tag -a p4-complete -m "P4: business UI + admin M0-M5 complete (v2 plan)"
git log --oneline | head -40
```

- [ ] **Step 5: commit README**

```bash
git add README.md
git commit -m "docs(p4-task30): update README with business + admin usage"
```

---

## Acceptance Criteria（汇总）

- [x] Task 0：requireAdmin/requireUser helpers + DetectionRun.deleted_by_user_at 软删除列 + reportDto 薄层
- [x] 业务端 4 区域主页 + /runs/[id] + /history 全部跑通（snake_case 字段名 + 真实 elapsed 计算）
- [x] /api/detect/[id] DELETE 软删 → admin 仍可见（spec §5.4）
- [x] M0 用户 CRUD + CSV 导入（统一用 requireAdmin）
- [x] M1 列表 + 详情 + LLM trace + rerun（reuse file_id + ensureQueue）+ diff（基于 user_id+file_id 配对）
- [x] M2 六个字典 tab（D1/D3 排除，spec §4.2.1）+ 完整 detector_id（snake_case）+ Dictionary 真实列名（updated_by / changed_by / dictionary_id / diff）+ 保存触发 invalidate
- [x] M3 LLMConfig CRUD + 激活事务（统一 prisma 别名）
- [x] M4 RegressionRun 表（含显式 migration）+ 跑全部回归 + 设基线 + diff 上次（spec §9.4 真实 schema：detector + evidence_substring + affected_seq）
- [x] M5 detector health 看板 + drill-down + 角色聚合
- [x] 业务端误报反馈走 P3 已实现的 POST /api/detect/[id]/feedback（不再新建 /api/feedback）
- [x] StageProgress 仅 3 个真实状态（queued/running/completed），sub-stage 子阶段延迟到未来（spec §5.2 文档化）
- [x] 主页 + M1 详情 + M2 字典三页通过 frontend-design skill 单独迭代
- [x] tests/integration/p4_*.test.ts 全部绿
- [x] ESLint + tsc + Next build 绿

## Risks & Mitigations

| 风险 | 缓解 |
|---|---|
| frontend-design skill 迭代不可控时长 | 每个视觉 task 单列 commit，迭代未完成可先 land 业务逻辑 |
| M2 字典保存 → invalidate → detector 立即生效的并发竞态 | 集成测试 Task 20 显式覆盖：先 PUT，再 detect，断言新词命中 |
| M4 跑全部回归耗时长，HTTP 30s 超时 | run-regression 走 spawn 异步 + RegressionRun 表持久化 + 前端 SWR 轮询 |
| LLM 激活事务在 PostgreSQL 默认隔离下并发激活两份 | Task 22 集成测试用 `Promise.all([activate(a), activate(b)])` 验证最终唯一 |
| jsdom 测试的 IntersectionObserver / ResizeObserver 缺失 | tests/setup-dom.ts 里 stub 这两个全局 API |
| Next 14 RSC + SWR 在 layout 拉数据 hydrate mismatch | 严格区分 Server vs Client component，SWR 仅在 client 子组件 |
| StageProgress 仅 3 状态可能 UX 差（"running" 阶段过长） | 文案改为「检测中（解析 → 抽取 → 检测 → 改写）」，让用户预期；未来 P5+ 加 stage 列细化 |
| Issue.id 编码 detector 信息（如 `D4_vague_word_3_1`）若 P1 实际编码方式不同 → M5 health 计算误差 | Task 27 加单测覆盖具体 issue.id 解析；若 P1 实际格式不同则改 health.ts 解析逻辑 |
| 软删除字段引入后 P3 既有 admin runlogs 列表语义不变（默认包含已删） | Task 17 stats + 列表 SQL 已说明默认含 deleted_by_user_at != null 的 run；用集成测试验证 |
